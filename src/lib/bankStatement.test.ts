import { describe, expect, it } from 'vitest';
import {
  applyCategoryRules,
  buildSheetRows,
  checkFinalBalance,
  counterpartBalanceProblems,
  findCounterpartDuplicates,
  guessTransferAccount,
  looksLikeTransfer,
  resolveTransfer,
  rulesForRow,
  suggestForRows,
  TRANSFER_CATEGORY_ID,
  type TransferAccount,
  detectDocumentReference,
  findDuplicates,
  linkChargeToRow,
  matchPendingCharges,
  overlappingImports,
  normalizeDescription,
  reconcileStatement,
  resolveStatementDate,
  rowErrors,
  rowRules,
  runningBalanceMismatches,
  sortIncomeFirst,
  dateOptions,
  documentDateRange,
  fixSwappedDates,
  isHiddenDuplicate,
  keepRowsInRange,
  normalizePeriod,
  reconcileReading,
  rowInDates,
  savedPeriod,
  type CategoryLite,
  type PendingCharge,
  type SheetRow,
} from './bankStatement';

const row = (over: Partial<SheetRow>): SheetRow => ({
  id: 'r1', include: true, date: '2026-12-05', type: 'expense', amount: '100', description: '',
  bankReference: '', reference: '', categoryId: '', partyId: '', printedBalance: null, page: 1, manual: false,
  suggestedCategory: false, suggestedParty: false, chargeInstanceId: '', ...over,
});

describe('fechas del extracto', () => {
  it('"05/DIC" y "05 DIC" toman el año del periodo', () => {
    expect(resolveStatementDate('05/DIC', '2026-12-01', '2026-12-31')).toBe('2026-12-05');
    expect(resolveStatementDate('05 DIC', '2026-12-01', '2026-12-31')).toBe('2026-12-05');
  });

  it('en un extracto que cruza de diciembre a enero cada mes toma su año', () => {
    expect(resolveStatementDate('28/DIC', '2026-12-15', '2027-01-14')).toBe('2026-12-28');
    expect(resolveStatementDate('03/ENE', '2026-12-15', '2027-01-14')).toBe('2027-01-03');
  });

  it('corrige el año cuando la fecha leída cae fuera del periodo', () => {
    expect(resolveStatementDate('2026-01-03', '2026-12-15', '2027-01-14')).toBe('2027-01-03');
  });

  it('conserva una fecha completa dentro del periodo y rechaza una imposible', () => {
    expect(resolveStatementDate('2026-12-10', '2026-12-01', '2026-12-31')).toBe('2026-12-10');
    expect(resolveStatementDate('31/02', '2026-02-01', '2026-02-28')).toBeNull();
    expect(resolveStatementDate('ilegible', '2026-12-01', '2026-12-31')).toBeNull();
  });
});

describe('normalización de descripciones', () => {
  it('quita acentos, folios y fechas, y deja mayúsculas', () => {
    expect(normalizeDescription('Comisión por transferencia SPEI 0098123 05/DIC')).toBe(
      'COMISION POR TRANSFERENCIA SPEI',
    );
    expect(normalizeDescription('  Depósito   en efectivo suc. Torreón 12/12/2026 ')).toBe(
      'DEPOSITO EN EFECTIVO SUC TORREON',
    );
  });
});

describe('posibles duplicados', () => {
  const existing = [
    { id: 'm1', movement_date: '2026-12-05', type: 'expense', amount: 6025.89, description: 'Arrendamiento - X', reference: 'CMA 1' },
  ];

  it('marca la fila con misma fecha, tipo y monto', () => {
    const dup = findDuplicates([row({ amount: '6025.89', reference: 'CMA 1' })], existing);
    expect(dup.get('r1')).toContain('misma referencia');
  });

  it('no marca si cambia la fecha, el tipo o el monto', () => {
    expect(findDuplicates([row({ amount: '6025.90' })], existing).size).toBe(0);
    expect(findDuplicates([row({ amount: '6025.89', date: '2026-12-09' })], existing).size).toBe(0);
    expect(findDuplicates([row({ amount: '6025.89', type: 'income' })], existing).size).toBe(0);
  });

  it('un movimiento existente respalda una sola fila', () => {
    const dup = findDuplicates(
      [row({ id: 'a', amount: '6025.89' }), row({ id: 'b', amount: '6025.89' })],
      existing,
    );
    expect([...dup.keys()]).toEqual(['a']);
  });

  it('marca el mismo monto con hasta 3 días de desfase y dice cuántos', () => {
    const dup = findDuplicates([row({ amount: '6025.89', date: '2026-12-08' })], existing);
    expect(dup.get('r1')).toContain('05/12/2026');
    expect(dup.get('r1')).toContain('3 días de diferencia');
    expect(findDuplicates([row({ amount: '6025.89', date: '2026-12-02' })], existing).size).toBe(1);
  });

  it('con 4 días de desfase ya no es duplicado', () => {
    expect(findDuplicates([row({ amount: '6025.89', date: '2026-12-09' })], existing).size).toBe(0);
    expect(findDuplicates([row({ amount: '6025.89', date: '2026-12-01' })], existing).size).toBe(0);
  });

  it('la fecha exacta gana sobre la cercana aunque la fila venga después', () => {
    const dup = findDuplicates(
      [row({ id: 'cerca', amount: '6025.89', date: '2026-12-04' }), row({ id: 'exacta', amount: '6025.89' })],
      existing,
    );
    expect([...dup.keys()]).toEqual(['exacta']);
  });
});

describe('cargas anteriores que se cruzan', () => {
  const imports = [
    { id: 'a', period_start: '2026-12-01', period_end: '2026-12-15' },
    { id: 'b', period_start: '2026-11-01', period_end: '2026-11-30' },
    { id: 'c', period_start: null, period_end: null },
  ];

  it('avisa cuando el periodo comparte al menos un día con una carga anterior', () => {
    expect(overlappingImports(imports, '2026-12-10', '2026-12-31').map((i) => i.id)).toEqual(['a']);
    expect(overlappingImports(imports, '2026-12-15', '2026-12-31').map((i) => i.id)).toEqual(['a']);
    expect(overlappingImports(imports, '2026-11-30', '2026-12-01').map((i) => i.id)).toEqual(['a', 'b']);
  });

  it('no avisa si los periodos son consecutivos o falta el periodo', () => {
    expect(overlappingImports(imports, '2026-12-16', '2026-12-31')).toEqual([]);
    expect(overlappingImports(imports, '', '2026-12-31')).toEqual([]);
  });
});

describe('cargos recurrentes pendientes', () => {
  const charge = (over: Partial<PendingCharge>): PendingCharge => ({
    instanceId: 'i1', dueDate: '2026-12-05', expectedAmount: 1500, description: 'Renta oficina',
    contactId: 's1', contactName: 'Arrendadora', categoryId: 'c1', ...over,
  });

  it('liga el egreso del mismo monto a no más de 7 días del vencimiento', () => {
    expect(matchPendingCharges([row({ amount: '1500', date: '2026-12-12' })], [charge({})]).get('r1')).toBe('i1');
    expect(matchPendingCharges([row({ amount: '1500', date: '2026-12-13' })], [charge({})]).size).toBe(0);
  });

  it('no liga ingresos ni montos distintos', () => {
    expect(matchPendingCharges([row({ amount: '1500', type: 'income' })], [charge({})]).size).toBe(0);
    expect(matchPendingCharges([row({ amount: '1500.01' })], [charge({})]).size).toBe(0);
  });

  it('cada pago programado se liga a una sola fila y prefiere el vencimiento más cercano', () => {
    const rows = [row({ id: 'a', amount: '1500', date: '2026-12-06' }), row({ id: 'b', amount: '1500', date: '2026-12-06' })];
    const charges = [charge({ instanceId: 'lejos', dueDate: '2026-12-01' }), charge({ instanceId: 'cerca', dueDate: '2026-12-05' })];
    const links = matchPendingCharges(rows, charges);
    expect(links.get('a')).toBe('cerca');
    expect(links.get('b')).toBe('lejos');
    expect(matchPendingCharges(rows, [charge({})]).size).toBe(1);
  });

  it('al ligar toma categoría, proveedor y detalle del cargo sin pisar lo que eligió el usuario', () => {
    const usable = { category: true, supplier: true };
    expect(linkChargeToRow(row({}), charge({}), usable)).toMatchObject({
      chargeInstanceId: 'i1', categoryId: 'c1', partyId: 's1', reference: 'Renta oficina',
    });
    expect(
      linkChargeToRow(row({ categoryId: 'mia', partyId: 'mio', reference: 'FAC 9' }), charge({}), usable),
    ).toMatchObject({ chargeInstanceId: 'i1', categoryId: 'mia', partyId: 'mio', reference: 'FAC 9' });
    expect(linkChargeToRow(row({}), charge({}), { category: false, supplier: false })).toMatchObject({
      categoryId: '', partyId: '',
    });
  });
});

describe('cuadre de saldos', () => {
  const rows = [
    row({ id: 'a', type: 'income', amount: '50000' }),
    row({ id: 'b', type: 'expense', amount: '9.28' }),
    row({ id: 'c', type: 'expense', amount: '1000', include: false }),
  ];

  it('saldo inicial + abonos − cargos = saldo final, solo con filas incluidas', () => {
    const result = reconcileStatement(100000, 149990.72, rows);
    expect(result.ok).toBe(true);
    expect(result.difference).toBe(0);
  });

  it('reporta la diferencia cuando no cuadra', () => {
    const result = reconcileStatement(100000, 148990.72, rows);
    expect(result.ok).toBe(false);
    expect(result.difference).toBe(1000);
  });

  it('tolera un centavo y no decide sin saldos', () => {
    expect(reconcileStatement(100000, 149990.73, rows).ok).toBe(true);
    expect(reconcileStatement(null, 149990.72, rows).ok).toBeNull();
  });

  it('señala solo la fila donde el saldo corrido deja de cuadrar', () => {
    const list = [
      row({ id: 'a', type: 'income', amount: '500', printedBalance: 1500 }),
      row({ id: 'b', type: 'expense', amount: '100', printedBalance: 1300 }),
      row({ id: 'c', type: 'expense', amount: '50', printedBalance: 1250 }),
    ];
    expect([...runningBalanceMismatches(1000, list)]).toEqual(['b']);
  });
});

describe('saldo final de la cuenta al guardar un extracto', () => {
  it('cuenta normal: no puede quedar en negativo', () => {
    expect(
      checkFinalBalance({ currentBalance: 1000, totalIncome: 0, totalExpense: 1500, accountType: 'checking' }),
    ).toEqual({ ok: false, reason: 'negative_balance', finalBalance: -500 });
  });

  it('cuenta normal: se permite si el saldo final es positivo aunque un intermedio no lo sea', () => {
    expect(
      checkFinalBalance({ currentBalance: 1000, totalIncome: 5000, totalExpense: 4000, accountType: 'checking' }),
    ).toEqual({ ok: true, finalBalance: 2000 });
  });

  it('una carga que mejora el saldo también se rechaza si el final sigue fuera de la regla', () => {
    expect(
      checkFinalBalance({ currentBalance: -12000, totalIncome: 500, totalExpense: 0, accountType: 'credit', creditLimit: 10000 }),
    ).toEqual({ ok: false, reason: 'credit_limit', finalBalance: -11500 });
  });

  it('cuenta de crédito: negativo hasta su límite', () => {
    expect(
      checkFinalBalance({ currentBalance: 0, totalIncome: 0, totalExpense: 8000, accountType: 'credit', creditLimit: 10000 }),
    ).toEqual({ ok: true, finalBalance: -8000 });
    expect(
      checkFinalBalance({ currentBalance: 0, totalIncome: 0, totalExpense: 12000, accountType: 'credit', creditLimit: 10000 }),
    ).toEqual({ ok: false, reason: 'credit_limit', finalBalance: -12000 });
  });
});

describe('hoja de revisión: orden y referencia', () => {
  it('lista siempre los ingresos antes que los egresos, sin alterar el orden dentro de cada grupo', () => {
    const sorted = sortIncomeFirst([
      row({ id: 'e1', type: 'expense' }),
      row({ id: 'i1', type: 'income' }),
      row({ id: 'e2', type: 'expense' }),
      row({ id: 'i2', type: 'income' }),
    ]);
    expect(sorted.map((r) => r.id)).toEqual(['i1', 'i2', 'e1', 'e2']);
  });

  it('toma como referencia una factura, OC o cotización escrita en el texto del banco', () => {
    expect(detectDocumentReference('Pago Interbancario PAGO FAC 2716')).toBe('FAC 2716');
    expect(detectDocumentReference('SPEI ENVIADO PAGO FACTURA A-4292 ACME')).toBe('FAC A-4292');
    expect(detectDocumentReference('Abono Interbancario OC 55120')).toBe('OC 55120');
    expect(detectDocumentReference('PAGO COTIZACIÓN No. 889')).toBe('COT 889');
  });

  it('no toma como referencia el número de autorización ni otros folios del banco', () => {
    expect(detectDocumentReference('Pago a terceros POWER TECH 883088')).toBe('');
    expect(detectDocumentReference('Cargo global NOMINA 15 DIC')).toBe('');
    expect(detectDocumentReference('PAGO FACIL 883088')).toBe('');
    expect(detectDocumentReference('COTO 4410 OCASO 5521')).toBe('');
    expect(detectDocumentReference('PAGO FAC2716')).toBe('FAC 2716');
    const [built] = buildSheetRows({
      bank_name: null, account_last4: null, currency: 'MXN', period_start: '2026-12-01', period_end: '2026-12-31',
      opening_balance: null, closing_balance: null, total_debits: null, total_credits: null,
      movements: [{ row_index: 0, date: '2026-12-15', description: 'Pago a terceros POWER TECH', reference: '883088', debit: 4222.4, credit: null, printed_balance: null, page: 1 }],
    });
    expect(built.reference).toBe('');
    expect(built.bankReference).toBe('883088');
  });
});

describe('qué es obligatorio según la categoría', () => {
  const cat = (name: string, type: string, input_mode: string): CategoryLite => ({ id: name, name, type, is_active: true, input_mode });
  const categories = [
    cat('Pago de Cliente', 'income', 'reference'),
    cat('Pago no identificado', 'income', 'description'),
    cat('Pago de Viáticos', 'expense', 'description'),
    cat('Caja Chica', 'expense', 'reference'),
    cat('Otro Gasto', 'expense', 'description'),
    cat('Comisiones Bancarias', 'expense', 'description'),
  ];
  const ctx = { periodStart: null, periodEnd: null, categoriesById: new Map(categories.map((c) => [c.id, c])) };
  const errors = (over: Partial<SheetRow>) => rowErrors(row(over), ctx);

  it('pago identificado: exige cliente/proveedor y referencia', () => {
    expect(errors({ type: 'income', categoryId: 'Pago de Cliente' })).toEqual([
      'Falta el cliente',
      'Falta la referencia: factura / oc / cotización',
    ]);
    expect(errors({ type: 'income', categoryId: 'Pago de Cliente', partyId: 'c1', reference: 'FAC 10' })).toEqual([]);
  });

  it('categoría de impuestos: solo acepta proveedores marcados para impuestos', () => {
    const taxes = { id: 'tax', name: 'Pago de Impuestos', type: 'expense', is_active: true, input_mode: 'description', tax_suppliers_only: true };
    const byId = new Map([[taxes.id, taxes]]);
    const taxCtx = { periodStart: null, periodEnd: null, categoriesById: byId, taxSupplierIds: new Set(['sat']) };
    const taxRow = (partyId: string) => row({ type: 'expense', categoryId: 'tax', partyId, reference: 'ISR enero' });
    expect(rowErrors(taxRow('acme'), taxCtx)).toContain('El proveedor no está marcado para pago de impuestos');
    expect(rowErrors(taxRow('sat'), taxCtx)).toEqual([]);
    expect(rowErrors(taxRow(''), taxCtx)).toEqual([]);
    expect(applyCategoryRules(taxRow('acme'), byId, taxCtx.taxSupplierIds).partyId).toBe('');
    expect(applyCategoryRules(taxRow('sat'), byId, taxCtx.taxSupplierIds).partyId).toBe('sat');
  });

  it('pago no identificado: no exige cliente ni referencia', () => {
    expect(errors({ type: 'income', categoryId: 'Pago no identificado' })).toEqual([]);
    expect(rowRules(categories[1]).party).toBe('none');
  });

  it('viáticos y caja chica: sin proveedor, la referencia es a quién se depositó', () => {
    expect(errors({ categoryId: 'Pago de Viáticos' })).toEqual(['Falta la referencia: a quién se depositó']);
    expect(errors({ categoryId: 'Caja Chica' })).toEqual(['Falta la referencia: a quién se depositó']);
    expect(errors({ categoryId: 'Caja Chica', reference: 'Juan Pérez' })).toEqual([]);
  });

  it('otro gasto: proveedor opcional y detalle obligatorio; comisiones no exigen nada', () => {
    expect(errors({ categoryId: 'Otro Gasto' })).toEqual(['Falta la referencia: detalle']);
    expect(errors({ categoryId: 'Otro Gasto', reference: 'Toner' })).toEqual([]);
    expect(errors({ categoryId: 'Comisiones Bancarias' })).toEqual([]);
  });
});

describe('traspasos entre cuentas propias', () => {
  const own = { id: 'banregio', alias: 'Ban Regio 0019', currency: 'MXN' };
  const accounts: TransferAccount[] = [
    { id: 'bbva-mxn', alias: 'BBVA 8964', currency: 'MXN', bankName: 'BBVA', accountNumber: '0123458964', accountType: 'checking', currentBalance: 500 },
    { id: 'bbva-usd', alias: 'BBVA 7280', currency: 'USD', bankName: 'BBVA', accountNumber: '0199887280', accountType: 'checking', currentBalance: 100 },
    { id: 'ptm', alias: 'BBVA PTM 4578', currency: 'MXN', bankName: 'PTM BBVA', accountNumber: '0155554578', accountType: 'checking', currentBalance: 0 },
    { id: 'credit', alias: 'Banamex 3996', currency: 'MXN', bankName: 'Banamex', accountNumber: '70003996', accountType: 'credit', currentBalance: 0, creditLimit: 1000 },
  ];
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const transfer = (over: Partial<SheetRow>) => row({ categoryId: TRANSFER_CATEGORY_ID, ...over });
  const ctx = { periodStart: null, periodEnd: null, categoriesById: new Map<string, CategoryLite>(), account: own, transferAccounts: byId };

  it('un egreso sale de la cuenta del extracto y un ingreso llega de la otra', () => {
    const out = resolveTransfer(transfer({ type: 'expense', amount: '1500', transferAccountId: 'bbva-mxn' }), own, byId);
    expect(out).toMatchObject({ ok: true, counterAmount: 1500, rate: null, description: 'TRASPASO DE BAN REGIO 0019 A BBVA 8964' });
    const inn = resolveTransfer(transfer({ type: 'income', amount: '1500', transferAccountId: 'bbva-mxn' }), own, byId);
    expect(inn).toMatchObject({ ok: true, description: 'TRASPASO DE BBVA 8964 A BAN REGIO 0019' });
  });

  it('exige elegir la otra cuenta', () => {
    expect(rowErrors(transfer({ type: 'expense' }), ctx)).toEqual(['Falta la cuenta destino del traspaso']);
    expect(rowErrors(transfer({ type: 'income' }), ctx)).toEqual(['Falta la cuenta de origen del traspaso']);
    expect(rowErrors(transfer({ transferAccountId: 'bbva-mxn' }), ctx)).toEqual([]);
  });

  it('entre monedas exige el tipo de cambio y que corresponda a los montos', () => {
    const base = { type: 'expense' as const, amount: '180000', transferAccountId: 'bbva-usd' };
    expect(rowErrors(transfer(base), ctx)).toEqual(['Falta el tipo de cambio del traspaso']);
    expect(rowErrors(transfer({ ...base, transferRate: '17', transferCounterAmount: '10000' }), ctx))
      .toEqual(['El tipo de cambio no corresponde a los montos del traspaso']);
    const ok = resolveTransfer(transfer({ ...base, transferRate: '18', transferCounterAmount: '10000' }), own, byId);
    expect(ok).toMatchObject({
      ok: true, kind: 'buy_currency', counterAmount: 10000, rate: 18,
      description: 'COMPRA DE DIVISA - USD 10,000.00 @ T.C. 18.0000 - DE BAN REGIO 0019 A BBVA 7280',
    });
  });

  it('un ingreso en pesos que viene de una cuenta en dólares es venta de divisas', () => {
    const sale = resolveTransfer(
      transfer({ type: 'income', amount: '91728.5', transferAccountId: 'bbva-usd', transferRate: '18.3457', transferCounterAmount: '5000' }),
      own, byId,
    );
    expect(sale).toMatchObject({
      ok: true, kind: 'sell_currency',
      description: 'VENTA DE DIVISA - USD 5,000.00 @ T.C. 18.3457 - DE BBVA 7280 A BAN REGIO 0019',
    });
  });

  it('un traspaso no lleva cliente, proveedor, referencia ni cargo recurrente', () => {
    const cleaned = applyCategoryRules(
      transfer({ partyId: 'p1', suggestedParty: true, reference: 'FAC 1', chargeInstanceId: 'i1', transferAccountId: 'bbva-mxn' }),
      new Map(),
    );
    expect(cleaned).toMatchObject({ partyId: '', reference: '', chargeInstanceId: '', transferAccountId: 'bbva-mxn' });
    expect(rulesForRow(cleaned, new Map())).toMatchObject({ party: 'none', referenceRequired: false });
  });

  it('al cambiar a una categoría normal se quitan los datos del traspaso', () => {
    const back = applyCategoryRules(
      row({ categoryId: 'c1', transferAccountId: 'bbva-usd', transferRate: '18', transferCounterAmount: '10' }),
      new Map(),
    );
    expect(back).toMatchObject({ transferAccountId: '', transferRate: '', transferCounterAmount: '' });
  });

  it('un traspaso no se liga a un cargo recurrente pendiente', () => {
    const charge: PendingCharge = {
      instanceId: 'i1', dueDate: '2026-12-05', expectedAmount: 100, description: 'Renta', contactId: null, contactName: '', categoryId: null,
    };
    expect(matchPendingCharges([transfer({ transferAccountId: 'bbva-mxn' })], [charge]).size).toBe(0);
  });

  it('reconoce la cuenta por el banco y la moneda que nombra el texto', () => {
    expect(guessTransferAccount('Pago Interbancario TRASPASO AL BANCOMER MN', accounts, own)?.id).toBe('bbva-mxn');
    expect(guessTransferAccount('TRASPASO A BBVA DLS', accounts, own)?.id).toBe('bbva-usd');
    expect(guessTransferAccount('TRASPASO A CUENTA 4578', accounts, own)?.id).toBe('ptm');
    expect(guessTransferAccount('TRASPASO A SANTANDER', accounts, own)).toBeNull();
  });

  it('propone el traspaso solo si no es a terceros', () => {
    expect(looksLikeTransfer('TRASPASO AL BANCOMER MN')).toBe(true);
    expect(looksLikeTransfer('TRASPASO A TERCEROS BANCOMER')).toBe(false);
    expect(looksLikeTransfer('PAGO DE NOMINA')).toBe(false);
    const [suggested, third] = suggestForRows(
      [row({ id: 'a', description: 'TRASPASO AL BANCOMER MN' }), row({ id: 'b', description: 'TRASPASO A TERCEROS BANCOMER' })],
      { history: [], categories: [], allowedCategoryIds: null, clients: [], suppliers: [], account: own, transferAccounts: accounts },
    );
    expect(suggested).toMatchObject({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: 'bbva-mxn', suggestedCategory: true });
    expect(third.categoryId).toBe('');
  });

  it('avisa si la otra cuenta ya tiene ese movimiento, con hasta 3 días de desfase', () => {
    const rows = [transfer({ id: 'a', type: 'expense', amount: '1500', date: '2026-12-05', transferAccountId: 'bbva-mxn' })];
    const existing = (date: string, type = 'income') =>
      new Map([['bbva-mxn', [{ id: 'm1', movement_date: date, type, amount: 1500, description: null, reference: null }]]]);
    expect(findCounterpartDuplicates(rows, own, byId, existing('2026-12-07')).get('a')).toContain('BBVA 8964 ya tiene un ingreso por ese monto el 07/12/2026');
    expect(findCounterpartDuplicates(rows, own, byId, existing('2026-12-09')).size).toBe(0);
    // Un egreso del mismo monto en la otra cuenta no es el espejo de este egreso.
    expect(findCounterpartDuplicates(rows, own, byId, existing('2026-12-05', 'expense')).size).toBe(0);
  });

  it('la otra cuenta tampoco puede quedar en negativo ni pasar su límite de crédito', () => {
    const incoming = (id: string, amount: string) => transfer({ type: 'income', amount, transferAccountId: id });
    expect(counterpartBalanceProblems([incoming('bbva-mxn', '500')], own, byId)).toEqual([]);
    expect(counterpartBalanceProblems([incoming('bbva-mxn', '500.01')], own, byId)[0]).toContain('BBVA 8964 quedaría en negativo');
    expect(counterpartBalanceProblems([incoming('credit', '1000')], own, byId)).toEqual([]);
    expect(counterpartBalanceProblems([incoming('credit', '1000.01')], own, byId)[0]).toContain('límite de crédito de la cuenta Banamex 3996');
    // Lo que entra a la otra cuenta en el mismo extracto compensa lo que sale.
    expect(counterpartBalanceProblems(
      [incoming('bbva-mxn', '900'), transfer({ type: 'expense', amount: '400', transferAccountId: 'bbva-mxn' })], own, byId,
    )).toEqual([]);
  });
});

const movement = (date: string, credit: number | null = null, debit: number | null = 100) => ({
  row_index: 1, date, description: 'X', reference: null, debit, credit, printed_balance: null, page: 1,
});
const statementOf = (over: object, dates: string[]) => ({
  bank_name: 'BBVA', account_last4: null, currency: 'MXN' as const, period_start: null, period_end: null,
  opening_balance: null, closing_balance: null, total_debits: null, total_credits: null,
  movements: dates.map((d) => movement(d)), ...over,
});

describe('día primero: "01-12" es 1 de diciembre', () => {
  it('una fecha impresa "01-12" sin año es 1 de diciembre del año de emisión', () => {
    const rows = buildSheetRows(statementOf({ issue_date: '2026-12-16' }, ['04-12', '02-12', '01-12']), '2026-12-17');
    expect(rows.map((r) => r.date)).toEqual(['2026-12-04', '2026-12-02', '2026-12-01']);
  });

  it('sin periodo ni emisión toma el año de hoy y nunca una fecha futura', () => {
    expect(buildSheetRows(statementOf({}, ['01-12']), '2026-12-17')[0].date).toBe('2026-12-01');
    expect(buildSheetRows(statementOf({}, ['28-12']), '2027-01-05')[0].date).toBe('2026-12-28');
  });

  it('una fecha ya convertida al revés se corrige contra el periodo', () => {
    expect(resolveStatementDate('2026-01-12', '2026-12-01', '2026-12-16')).toBe('2026-12-01');
    expect(resolveStatementDate('2026-02-12', '2026-12-01', '2026-12-16')).toBe('2026-12-02');
    expect(resolveStatementDate('2026-12-05', '2026-12-01', '2026-12-16')).toBe('2026-12-05');
  });

  it('una fecha ya convertida al revés se corrige contra la fecha de emisión', () => {
    const rows = buildSheetRows(statementOf({ issue_date: '2026-12-16' }, ['2026-01-12', '2026-02-12', '2026-12-15']), '2026-12-17');
    expect(rows.map((r) => r.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-15']);
  });

  it('sin periodo ni emisión, los días mayores a 12 dicen el mes', () => {
    const rows = buildSheetRows(statementOf({}, ['2026-12-16', '2026-12-15', '2026-02-12', '2026-01-12']), '2026-12-17');
    expect(rows.map((r) => r.date)).toEqual(['2026-12-16', '2026-12-15', '2026-12-02', '2026-12-01']);
  });

  it('sin referencia alguna solo intercambia si todo queda en un mes y venía en tres o más', () => {
    expect(fixSwappedDates(['2026-01-12', '2026-02-12', '2026-03-12'])).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(fixSwappedDates(['2026-11-05', '2026-12-05'])).toEqual(['2026-11-05', '2026-12-05']);
    expect(fixSwappedDates(['2026-12-01', '2026-12-02'])).toEqual(['2026-12-01', '2026-12-02']);
  });

  it('un periodo leído al revés se corrige; uno normal no se toca', () => {
    expect(normalizePeriod('2026-01-12', '2026-12-16')).toEqual({ start: '2026-12-01', end: '2026-12-16' });
    expect(normalizePeriod('2026-12-01', '2026-12-31')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(normalizePeriod('2026-12-15', '2027-01-14')).toEqual({ start: '2026-12-15', end: '2027-01-14' });
  });

  it('el rango del documento se obtiene de su primera y última fecha impresas', () => {
    const st = statementOf({ issue_date: '2026-12-16', document_first_date: '15-12', document_last_date: '01-12' }, []);
    expect(documentDateRange(st, '2026-12-17')).toEqual({ first: '2026-12-01', last: '2026-12-15' });
  });
});

describe('filtro por día y duplicados ocultos', () => {
  const list = [
    row({ id: 'a', date: '2026-12-16' }),
    row({ id: 'b', date: '2026-12-16', include: false }),
    row({ id: 'c', date: '2026-12-15' }),
    row({ id: 'd', date: '' }),
  ];

  it('lista las fechas de la más reciente a la más antigua con lo que falta por registrar', () => {
    expect(dateOptions(list, (id) => id === 'b')).toEqual([
      { date: '2026-12-16', count: 1 },
      { date: '2026-12-15', count: 1 },
    ]);
  });

  it('al elegir un día solo quedan sus filas; sin elegir, todas', () => {
    const day = new Set(['2026-12-16']);
    expect(list.filter((r) => rowInDates(r, day)).map((r) => r.id)).toEqual(['a', 'b', 'd']);
    expect(list.filter((r) => rowInDates(r, new Set())).length).toBe(4);
  });

  it('la lectura por rango descarta filas de otros días', () => {
    expect(keepRowsInRange(list, '2026-12-15', '2026-12-15').map((r) => r.id)).toEqual(['c', 'd']);
  });

  it('un posible duplicado desmarcado se oculta hasta pedir verlo; marcado, se ve', () => {
    expect(isHiddenDuplicate({ include: false }, true, false)).toBe(true);
    expect(isHiddenDuplicate({ include: false }, true, true)).toBe(false);
    expect(isHiddenDuplicate({ include: true }, true, false)).toBe(false);
    expect(isHiddenDuplicate({ include: false }, false, false)).toBe(false);
  });

  it('el periodo guardado es el de los días elegidos, luego el rango leído, luego el del extracto', () => {
    const period = { start: '2026-12-01', end: '2026-12-16' };
    expect(savedPeriod(period, new Set(['2026-12-16']), null)).toEqual({ start: '2026-12-16', end: '2026-12-16' });
    expect(savedPeriod(period, new Set(['2026-12-16', '2026-12-14']), null)).toEqual({ start: '2026-12-14', end: '2026-12-16' });
    expect(savedPeriod(period, new Set(), { from: '2026-12-15', to: '2026-12-15' })).toEqual({ start: '2026-12-15', end: '2026-12-15' });
    expect(savedPeriod(period, new Set(), null)).toEqual(period);
  });

  it('el cuadre de la lectura cuenta también las filas desmarcadas', () => {
    const rows = [row({ type: 'income', amount: '500' }), row({ id: 'x', amount: '200', include: false })];
    expect(reconcileReading(1000, 1300, rows).ok).toBe(true);
    expect(reconcileStatement(1000, 1300, rows).ok).toBe(false);
  });

  it('un extracto que lista primero lo más reciente no marca saldos descuadrados', () => {
    const rows = [
      row({ id: 'n', date: '2026-12-02', type: 'expense', amount: '100', printedBalance: 1400 }),
      row({ id: 'o', date: '2026-12-01', type: 'income', amount: '500', printedBalance: 1500 }),
    ];
    expect([...runningBalanceMismatches(1000, rows)]).toEqual([]);
  });
});
