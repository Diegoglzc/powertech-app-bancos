import { describe, expect, it } from 'vitest';
import {
  checkFinalBalance,
  findDuplicates,
  normalizeDescription,
  reconcileStatement,
  resolveStatementDate,
  runningBalanceMismatches,
  type SheetRow,
} from './bankStatement';

const row = (over: Partial<SheetRow>): SheetRow => ({
  id: 'r1', include: true, date: '2026-12-05', type: 'expense', amount: '100', description: '',
  reference: '', categoryId: '', partyId: '', printedBalance: null, page: 1, manual: false,
  suggestedCategory: false, suggestedParty: false, ...over,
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
    expect(findDuplicates([row({ amount: '6025.89', date: '2026-12-06' })], existing).size).toBe(0);
    expect(findDuplicates([row({ amount: '6025.89', type: 'income' })], existing).size).toBe(0);
  });

  it('un movimiento existente respalda una sola fila', () => {
    const dup = findDuplicates(
      [row({ id: 'a', amount: '6025.89' }), row({ id: 'b', amount: '6025.89' })],
      existing,
    );
    expect([...dup.keys()]).toEqual(['a']);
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
