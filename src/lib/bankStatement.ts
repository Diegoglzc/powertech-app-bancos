// Reglas de la carga de extractos bancarios: fechas, duplicados, cuadre,
// validación de filas, sugerencias y regla de saldo final.

import { categoryRequiresReference } from './movementDescription';
import { buildTransferDescription, exchangeConsistent, transferKind, type TransferKind } from './transfer';

export type RowType = 'income' | 'expense';

export interface ExtractedMovement {
  row_index: number;
  date: string | null;
  description: string | null;
  reference: string | null;
  debit: number | null;
  credit: number | null;
  printed_balance: number | null;
  page: number | null;
}

export interface ExtractedStatement {
  bank_name: string | null;
  account_last4: string | null;
  currency: 'MXN' | 'USD' | 'EUR' | null;
  period_start: string | null;
  period_end: string | null;
  opening_balance: number | null;
  closing_balance: number | null;
  total_debits: number | null;
  total_credits: number | null;
  movements: ExtractedMovement[];
  page_count?: number;
  /** Fecha de emisión o consulta impresa en el extracto (YYYY-MM-DD). */
  issue_date?: string | null;
  /** Primera y última fecha de los movimientos impresos, aunque no se hayan leído todos. */
  document_first_date?: string | null;
  document_last_date?: string | null;
}

export interface SheetRow {
  id: string;
  include: boolean;
  date: string;
  type: RowType;
  amount: string;
  /** Texto del banco: solo consulta, no se edita ni se guarda en la descripción final. */
  description: string;
  /** Folio o número de autorización del banco: solo consulta. */
  bankReference: string;
  /** Factura / OC / cotización, a quién se depositó o el detalle, según la categoría. */
  reference: string;
  categoryId: string;
  /** Cliente si es ingreso, proveedor si es egreso. */
  partyId: string;
  printedBalance: number | null;
  page: number | null;
  manual: boolean;
  suggestedCategory: boolean;
  suggestedParty: boolean;
  /** Pago programado de un cargo recurrente que esta fila liquida; vacío si ninguno. */
  chargeInstanceId: string;
  /** Traspaso: la otra cuenta propia (destino si la fila es egreso, origen si es ingreso). */
  transferAccountId?: string;
  /** Traspaso entre monedas: tipo de cambio MXN por USD. */
  transferRate?: string;
  /** Traspaso entre monedas: monto en la moneda de la otra cuenta. */
  transferCounterAmount?: string;
}

export interface CategoryLite {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
  input_mode?: string | null;
  /** Solo admite proveedores marcados para pago de impuestos. */
  tax_suppliers_only?: boolean | null;
}

export interface ExistingMovement {
  id: string;
  movement_date: string;
  type: string;
  amount: number;
  description: string | null;
  reference: string | null;
  bank_description?: string | null;
}

export interface HistoryMovement {
  type: string;
  description: string | null;
  bank_description?: string | null;
  category_id: string | null;
  client_id: string | null;
  contact_id: string | null;
  category_name?: string | null;
}

export const round2 = (value: number) => Math.round(value * 100) / 100;
const cents = (value: number) => Math.round(value * 100);

// ---------- Texto ----------

const MONTH_WORDS = 'ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|SET|OCT|NOV|DIC';

/** Mayúsculas, sin acentos, sin fechas ni folios numéricos, espacios simples. */
export function normalizeDescription(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(new RegExp(`\\b\\d{1,2}[\\/\\-\\s](?:${MONTH_WORDS})[A-Z]*(?:[\\/\\-\\s]\\d{2,4})?\\b`, 'g'), ' ')
    .replace(/\b\d{1,4}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?\b/g, ' ')
    .replace(/\b[A-Z]*\d[A-Z0-9]*\b/g, ' ')
    .replace(/[^A-Z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function descriptionsSimilar(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  const wordsA = new Set(a.split(' ').filter((w) => w.length > 2));
  const wordsB = b.split(' ').filter((w) => w.length > 2);
  if (wordsA.size === 0 || wordsB.length === 0) return false;
  const shared = wordsB.filter((w) => wordsA.has(w)).length;
  return shared / Math.min(wordsA.size, wordsB.length) >= 0.6;
}

// ---------- Fechas ----------

const MONTHS: Record<string, number> = {
  ENE: 1, JAN: 1, FEB: 2, MAR: 3, ABR: 4, APR: 4, MAY: 5, JUN: 6, JUL: 7,
  AGO: 8, AUG: 8, SEP: 9, SET: 9, OCT: 10, NOV: 11, DIC: 12, DEC: 12,
};

const pad = (n: number) => String(n).padStart(2, '0');

export function isValidIsoDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const epochDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};
const daysApart = (a: string, b: string) => Math.abs(epochDay(a) - epochDay(b));
const shiftDays = (iso: string, days: number) => new Date((epochDay(iso) + days) * 86400000).toISOString().slice(0, 10);

const toIso = (y: number, m: number, d: number) => {
  const iso = `${y}-${pad(m)}-${pad(d)}`;
  return isValidIsoDate(iso) ? iso : null;
};

/**
 * Convierte la fecha de una fila a YYYY-MM-DD. Las fechas sin año ("05/DIC",
 * "05 DIC", "05/12") toman el año del periodo; si el extracto cruza de
 * diciembre a enero, diciembre queda en el año inicial y enero en el siguiente.
 * Una fecha con año que cae fuera del periodo se corrige si con el año del
 * periodo sí cae dentro, o si cae dentro al intercambiar día y mes (los bancos
 * mexicanos escriben el día primero: "01-12" es 1 de diciembre, no 12 de enero).
 * Sin periodo, una fecha sin año toma el de `issueDate` (emisión del extracto u
 * hoy) y nunca queda después de esa fecha.
 */
export function resolveStatementDate(
  raw: string | null | undefined,
  periodStart: string | null | undefined,
  periodEnd: string | null | undefined,
  issueDate?: string | null,
): string | null {
  if (!raw) return null;
  const text = raw.trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const start = isValidIsoDate(periodStart) ? periodStart : null;
  const end = isValidIsoDate(periodEnd) ? periodEnd : null;

  let day: number | null = null;
  let month: number | null = null;
  let year: number | null = null;

  let m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    year = Number(m[1]); month = Number(m[2]); day = Number(m[3]);
  } else if ((m = text.match(/^(\d{1,2})[\/\-\s.]+([A-Z]{3})[A-Z]*\.?(?:[\/\-\s.]+(\d{2,4}))?$/))) {
    day = Number(m[1]); month = MONTHS[m[2]] ?? null;
    if (m[3]) year = Number(m[3]);
  } else if ((m = text.match(/^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$/))) {
    day = Number(m[1]); month = Number(m[2]);
    if (m[3]) year = Number(m[3]);
  }
  if (!day || !month) return null;
  if (year !== null && year < 100) year += 2000;

  const candidates: number[] = [];
  if (start) candidates.push(Number(start.slice(0, 4)));
  if (end) candidates.push(Number(end.slice(0, 4)));
  const inPeriod = (iso: string | null) => !!iso && (!start || iso >= start) && (!end || iso <= end);

  if (year !== null) {
    const direct = toIso(year, month, day);
    if (inPeriod(direct) || candidates.length === 0) return direct;
    for (const y of candidates) {
      const fixed = toIso(y, month, day);
      if (inPeriod(fixed)) return fixed;
    }
    for (const y of [year, ...candidates]) {
      const swapped = toIso(y, day, month);
      if (inPeriod(swapped)) return swapped;
    }
    return direct;
  }

  if (candidates.length === 0) {
    if (!isValidIsoDate(issueDate)) return null;
    const issueYear = Number(issueDate.slice(0, 4));
    const iso = toIso(issueYear, month, day);
    return iso && iso > issueDate ? toIso(issueYear - 1, month, day) : iso;
  }
  for (const y of candidates) {
    const iso = toIso(y, month, day);
    if (inPeriod(iso)) return iso;
  }
  // Fuera del periodo: el año del mes que coincide con el inicio o el fin.
  if (start && end && month === Number(end.slice(5, 7))) return toIso(Number(end.slice(0, 4)), month, day);
  return toIso(candidates[0], month, day);
}

const swapDayMonth = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return d <= 12 && d !== m ? toIso(y, d, m) : null;
};

const MAX_PERIOD_DAYS = 45;
/** Sin periodo impreso, los movimientos se esperan en los días previos a la emisión del extracto. */
const ISSUE_WINDOW_DAYS = 62;

/**
 * Periodo del extracto. Si el que se leyó es imposible (termina antes de
 * empezar) o dura más de 45 días, y con día y mes intercambiados queda un
 * periodo normal, se toma el intercambiado.
 */
export function normalizePeriod(
  start: string | null | undefined,
  end: string | null | undefined,
): { start: string | null; end: string | null } {
  const s = isValidIsoDate(start) ? start : null;
  const e = isValidIsoDate(end) ? end : null;
  if (!s || !e) return { start: s, end: e };
  const plausible = (a: string, b: string) => a <= b && daysApart(a, b) <= MAX_PERIOD_DAYS;
  if (plausible(s, e)) return { start: s, end: e };
  const options: [string | null, string | null][] = [
    [swapDayMonth(s), e],
    [s, swapDayMonth(e)],
    [swapDayMonth(s), swapDayMonth(e)],
  ];
  for (const [a, b] of options) if (a && b && plausible(a, b)) return { start: a, end: b };
  return { start: s, end: e };
}

/**
 * Corrige fechas con día y mes al revés cuando no hay periodo contra el cual
 * compararlas. Los días mayores a 12 no admiten confusión y dicen de qué meses
 * es el extracto: una fecha fuera de esos meses que al intercambiarse cae en uno
 * de ellos se intercambia. Sin esos días, se intercambian todas solo si así
 * quedan en un único mes y tal como llegaron ocupaban tres o más.
 * `canFix` limita la corrección a las fechas que no se leyeron tal como estaban impresas.
 */
export function fixSwappedDates(dates: string[], canFix?: boolean[]): string[] {
  const month = (iso: string) => iso.slice(0, 7);
  const swapped = dates.map((d, i) => (isValidIsoDate(d) && (!canFix || canFix[i]) ? swapDayMonth(d) : null));
  const anchors = new Set(dates.filter((d) => isValidIsoDate(d) && Number(d.slice(8)) > 12).map(month));
  if (anchors.size > 0) {
    return dates.map((d, i) => {
      const other = swapped[i];
      return other && !anchors.has(month(d)) && anchors.has(month(other)) ? other : d;
    });
  }
  const all = dates.map((d, i) => swapped[i] ?? d);
  const months = (list: string[]) => new Set(list.filter(isValidIsoDate).map(month)).size;
  return months(dates) >= 3 && months(all) === 1 ? all : dates;
}

const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** Periodo corregido del extracto y la forma de convertir sus fechas impresas. */
function statementDates(statement: ExtractedStatement, today: string) {
  const period = normalizePeriod(statement.period_start, statement.period_end);
  const issued = isValidIsoDate(statement.issue_date) ? statement.issue_date : null;
  const hasPeriod = !!(period.start || period.end);
  const from = hasPeriod ? period.start : issued ? shiftDays(issued, -ISSUE_WINDOW_DAYS) : null;
  const to = hasPeriod ? period.end : issued;
  return {
    period,
    /** Hay un periodo o una fecha de emisión contra los cuales validar cada fecha. */
    anchored: !!(from || to),
    resolve: (raw: string | null | undefined) => resolveStatementDate(raw, from, to, issued ?? today),
  };
}

/** Periodo impreso en el extracto, ya corregido si día y mes venían al revés. */
export const statementPeriod = (statement: ExtractedStatement) =>
  normalizePeriod(statement.period_start, statement.period_end);

/** Primera y última fecha de los movimientos impresos en el documento, si se pudieron leer. */
export function documentDateRange(
  statement: ExtractedStatement,
  today: string = todayIso(),
): { first: string; last: string } | null {
  const { resolve } = statementDates(statement, today);
  const dates = [resolve(statement.document_first_date), resolve(statement.document_last_date)]
    .filter(isValidIsoDate)
    .sort();
  return dates.length > 0 ? { first: dates[0], last: dates[dates.length - 1] } : null;
}

// ---------- Filas ----------

export const parseAmount = (value: string | number | null | undefined): number => {
  if (typeof value === 'number') return value;
  if (!value) return NaN;
  const cleaned = String(value).replace(/[$,\s]/g, '');
  return cleaned === '' ? NaN : Number(cleaned);
};

let rowCounter = 0;
export const newRowId = () => `r${Date.now().toString(36)}${(rowCounter++).toString(36)}`;

/**
 * Número de factura, orden de compra o cotización escrito en el texto del
 * banco ("PAGO FAC 2716" → "FAC 2716"). Vacío si no hay uno: el folio o número
 * de autorización del banco no sirve como referencia.
 */
export function detectDocumentReference(text: string | null | undefined): string {
  if (!text) return '';
  const clean = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const number = '((?:[A-Z]{1,4}[-/ ]?)?\\d{2,}(?:[-/]\\d+)*)';
  const sep = '[\\s.:#\\-]*(?:NO?\\.?|NUM\\.?|NUMERO)?[\\s.:#\\-]*';
  const kinds: [string, string][] = [
    ['FAC', '(?:FACTURAS?|FACTS?|FAC|FOLIO FISCAL)'],
    ['OC', '(?:ORDEN(?:ES)? DE COMPRA|O\\.\\s?C\\.?|OC|PEDIDO)'],
    ['COT', '(?:COTIZACION(?:ES)?|COTIZ|COT)'],
  ];
  let best: { index: number; value: string } | null = null;
  for (const [label, words] of kinds) {
    const match = new RegExp(`(?:^|[^A-Z0-9])${words}(?![A-Z])${sep}${number}(?![A-Z])`).exec(clean);
    if (match && (!best || match.index < best.index)) {
      best = { index: match.index, value: `${label} ${match[1].replace(/\s+/g, '')}` };
    }
  }
  return best ? best.value : '';
}

/** Ingresos primero y egresos después; dentro de cada grupo, el orden del documento. */
export function sortIncomeFirst<T extends { type: RowType }>(rows: T[]): T[] {
  return [...rows.filter((row) => row.type === 'income'), ...rows.filter((row) => row.type !== 'income')];
}

export function buildSheetRows(statement: ExtractedStatement, today: string = todayIso()): SheetRow[] {
  const { anchored, resolve } = statementDates(statement, today);
  const rows = statement.movements.map((mv): SheetRow => {
    const debit = mv.debit ?? 0;
    const credit = mv.credit ?? 0;
    const type: RowType = credit > 0 && !(debit > 0) ? 'income' : 'expense';
    const amount = type === 'income' ? credit : debit;
    const description = (mv.description ?? '').trim();
    return {
      id: newRowId(),
      include: true,
      date: resolve(mv.date) ?? '',
      type,
      amount: amount ? String(round2(Math.abs(amount))) : '',
      description,
      bankReference: (mv.reference ?? '').trim(),
      reference: detectDocumentReference(description),
      categoryId: '',
      partyId: '',
      printedBalance: mv.printed_balance,
      page: mv.page,
      manual: false,
      suggestedCategory: false,
      suggestedParty: false,
      chargeInstanceId: '',
    };
  });
  if (anchored) return rows;
  // Sin periodo ni fecha de emisión: solo se corrigen las fechas que llegaron ya convertidas.
  const fixed = fixSwappedDates(
    rows.map((row) => row.date),
    statement.movements.map((mv) => /^\s*\d{4}-/.test(mv.date ?? '')),
  );
  return rows.map((row, i) => (fixed[i] === row.date ? row : { ...row, date: fixed[i] }));
}

// ---------- Filtro por fecha y duplicados ocultos ----------

export interface DateOption {
  date: string;
  /** Filas de esa fecha que faltan por registrar. */
  count: number;
}

/** Fechas presentes en la hoja, de la más reciente a la más antigua, sin contar las filas de `skip`. */
export function dateOptions(rows: Pick<SheetRow, 'id' | 'date'>[], skip?: (id: string) => boolean): DateOption[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!isValidIsoDate(row.date)) continue;
    counts.set(row.date, (counts.get(row.date) ?? 0) + (skip?.(row.id) ? 0 : 1));
  }
  return [...counts.entries()].map(([date, count]) => ({ date, count })).sort((a, b) => (a.date < b.date ? 1 : -1));
}

/**
 * Con días elegidos, solo sus filas se muestran y se guardan. Una fila sin fecha
 * válida sigue a la vista para poder corregirla. Sin días elegidos entran todas.
 */
export function rowInDates(row: Pick<SheetRow, 'date'>, dates: ReadonlySet<string>): boolean {
  return dates.size === 0 || !isValidIsoDate(row.date) || dates.has(row.date);
}

/** Filas dentro del rango pedido al leer; las de fecha ilegible se conservan para corregirlas. */
export function keepRowsInRange<T extends Pick<SheetRow, 'date'>>(rows: T[], from: string, to: string): T[] {
  return rows.filter((row) => !isValidIsoDate(row.date) || (row.date >= from && row.date <= to));
}

/**
 * Periodo que queda registrado en la carga: los días elegidos en la hoja, si no
 * el rango pedido al leer, si no el periodo del extracto. Así una carga de un
 * solo día no se cruza con la del día siguiente.
 */
export function savedPeriod(
  period: { start: string; end: string },
  dates: ReadonlySet<string>,
  range: { from: string; to: string } | null,
): { start: string; end: string } {
  if (dates.size > 0) {
    const sorted = [...dates].sort();
    return { start: sorted[0], end: sorted[sorted.length - 1] };
  }
  return range ? { start: range.from, end: range.to } : period;
}

/** Un posible duplicado que sigue desmarcado se oculta hasta que el usuario pida verlo. */
export function isHiddenDuplicate(row: Pick<SheetRow, 'include'>, duplicate: boolean, showDuplicates: boolean): boolean {
  return duplicate && !row.include && !showDuplicates;
}

// ---------- Qué es obligatorio según la categoría ----------

export type PartyRule = 'required' | 'optional' | 'none';

export interface RowRules {
  /** Cliente (ingreso) o proveedor (egreso): obligatorio, opcional o no aplica. */
  party: PartyRule;
  referenceRequired: boolean;
  /** Qué se escribe en la columna Referencia para esta categoría. */
  referenceLabel: string;
  /** La referencia es el nombre de una persona (viáticos, caja chica, préstamo). */
  person: boolean;
}

const PERSON_CATEGORIES = ['caja chica', 'pago de viáticos', 'pago de préstamo'];
const NO_DETAIL_CATEGORIES = ['comisiones bancarias'];
const categoryKey = (name: string) => name.trim().toLowerCase();

/**
 * Reglas de una fila según su categoría (las mismas que valida la base al guardar):
 * - Viáticos, Caja Chica y Pago de Préstamo: sin cliente/proveedor; la referencia es a quién se depositó.
 * - Pago no identificado: sin cliente; referencia opcional.
 * - Categoría de modo referencia (pago identificado): cliente/proveedor y factura/OC/cotización obligatorios.
 * - Resto (modo descripción): cliente/proveedor opcional y detalle obligatorio, salvo Comisiones Bancarias.
 */
export function rowRules(category: Pick<CategoryLite, 'name' | 'input_mode'> | undefined | null): RowRules {
  if (!category) return { party: 'optional', referenceRequired: false, referenceLabel: 'Referencia', person: false };
  const key = categoryKey(category.name);
  if (PERSON_CATEGORIES.includes(key)) {
    return { party: 'none', referenceRequired: true, referenceLabel: 'A quién se depositó', person: true };
  }
  if (key.includes('pago no identificado')) {
    return { party: 'none', referenceRequired: false, referenceLabel: 'Detalle (opcional)', person: false };
  }
  if (categoryRequiresReference(category.input_mode)) {
    return { party: 'required', referenceRequired: true, referenceLabel: 'Factura / OC / Cotización', person: false };
  }
  const optional = NO_DETAIL_CATEGORIES.includes(key);
  return {
    party: 'optional',
    referenceRequired: !optional,
    referenceLabel: optional ? 'Detalle (opcional)' : 'Detalle',
    person: false,
  };
}

// ---------- Traspasos entre cuentas propias ----------

/** Valor de la columna Categoría cuando la fila es un traspaso (no es una categoría de la base). */
export const TRANSFER_CATEGORY_ID = '__transfer__';
export const TRANSFER_CATEGORY_NAME = 'Traspaso entre cuentas';

export const isTransferRow = (row: Pick<SheetRow, 'categoryId'>) => row.categoryId === TRANSFER_CATEGORY_ID;

export interface TransferAccount {
  id: string;
  alias: string;
  currency: string;
  bankName?: string | null;
  accountNumber?: string | null;
  accountType?: string;
  currentBalance?: number;
  creditLimit?: number | null;
}

export type TransferResolution =
  | {
      ok: true;
      kind: TransferKind;
      other: TransferAccount;
      /** Monto que entra o sale de la otra cuenta, en su moneda. */
      counterAmount: number;
      /** Tipo de cambio MXN por USD; null en la misma moneda. */
      rate: number | null;
      description: string;
    }
  | { ok: false; error: string };

/**
 * Lo que guarda un traspaso de la hoja: un egreso es dinero que salió de la
 * cuenta del extracto hacia la otra; un ingreso, dinero que llegó de la otra.
 * Entre monedas exige el tipo de cambio y el monto exacto en la otra moneda.
 */
export function resolveTransfer(
  row: SheetRow,
  own: Pick<TransferAccount, 'id' | 'alias' | 'currency'> | null | undefined,
  accountsById: Map<string, TransferAccount> | null | undefined,
): TransferResolution {
  if (!row.transferAccountId) {
    return { ok: false, error: `Falta la cuenta ${row.type === 'expense' ? 'destino' : 'de origen'} del traspaso` };
  }
  const other = accountsById?.get(row.transferAccountId);
  if (!own || !other || other.id === own.id) return { ok: false, error: 'La cuenta del traspaso no es válida' };
  const source = row.type === 'expense' ? own : other;
  const destination = row.type === 'expense' ? other : own;
  const kind = transferKind(source.currency, destination.currency);
  if (!kind) return { ok: false, error: 'No hay traspasos entre esas dos monedas' };
  const amount = parseAmount(row.amount);
  // El monto inválido ya se señala aparte.
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: '' };
  if (kind === 'same_currency') {
    return {
      ok: true, kind, other, counterAmount: round2(amount), rate: null,
      description: buildTransferDescription({ kind, sourceAlias: source.alias, destinationAlias: destination.alias }),
    };
  }
  const rate = parseAmount(row.transferRate);
  const counterAmount = parseAmount(row.transferCounterAmount);
  if (!(rate > 0) || !(counterAmount > 0)) return { ok: false, error: 'Falta el tipo de cambio del traspaso' };
  const mxn = own.currency === 'MXN' ? amount : counterAmount;
  const usd = own.currency === 'MXN' ? counterAmount : amount;
  if (!exchangeConsistent(mxn, usd, rate)) {
    return { ok: false, error: 'El tipo de cambio no corresponde a los montos del traspaso' };
  }
  return {
    ok: true, kind, other, counterAmount: round2(counterAmount), rate,
    description: buildTransferDescription({
      kind, sourceAlias: source.alias, destinationAlias: destination.alias, usdAmount: usd, rate,
    }),
  };
}

const TRANSFER_RULES: RowRules = { party: 'none', referenceRequired: false, referenceLabel: 'No aplica', person: false };

/** Reglas de la fila: las del traspaso o las de su categoría. */
export function rulesForRow(row: Pick<SheetRow, 'categoryId'>, categoriesById: Map<string, CategoryLite>): RowRules {
  return isTransferRow(row) ? TRANSFER_RULES : rowRules(categoriesById.get(row.categoryId));
}

/**
 * Deja la fila coherente con su categoría: un traspaso no lleva cliente,
 * proveedor, referencia ni cargo recurrente; una categoría normal no lleva
 * datos de traspaso; y una sin cliente/proveedor lo pierde.
 */
export function applyCategoryRules(
  row: SheetRow,
  categoriesById: Map<string, CategoryLite>,
  taxSupplierIds?: Set<string>,
): SheetRow {
  if (isTransferRow(row)) {
    return { ...row, partyId: '', suggestedParty: false, reference: '', chargeInstanceId: '' };
  }
  let next = row;
  if (row.transferAccountId || row.transferRate || row.transferCounterAmount) {
    next = { ...next, transferAccountId: '', transferRate: '', transferCounterAmount: '' };
  }
  const category = categoriesById.get(next.categoryId);
  if (next.partyId && rowRules(category).party === 'none') {
    next = { ...next, partyId: '', suggestedParty: false };
  }
  // Categoría de impuestos: un proveedor no marcado para impuestos se quita.
  if (next.partyId && next.type === 'expense' && category?.tax_suppliers_only && taxSupplierIds && !taxSupplierIds.has(next.partyId)) {
    next = { ...next, partyId: '', suggestedParty: false };
  }
  return next;
}

export interface RowIssueContext {
  periodStart: string | null;
  periodEnd: string | null;
  categoriesById: Map<string, CategoryLite>;
  /** Cuenta del extracto y las demás cuentas propias, para validar traspasos. */
  account?: Pick<TransferAccount, 'id' | 'alias' | 'currency'> | null;
  transferAccounts?: Map<string, TransferAccount>;
  /** Proveedores marcados para pago de impuestos. */
  taxSupplierIds?: Set<string>;
}

/** Motivos por los que una fila no puede guardarse; vacío si está bien. */
export function rowErrors(row: SheetRow, ctx: RowIssueContext): string[] {
  const errors: string[] = [];
  if (!isValidIsoDate(row.date)) {
    errors.push('Fecha inválida');
  } else if (
    (ctx.periodStart && row.date < ctx.periodStart) ||
    (ctx.periodEnd && row.date > ctx.periodEnd)
  ) {
    errors.push('Fecha fuera del periodo del extracto');
  }
  const amount = parseAmount(row.amount);
  if (!Number.isFinite(amount) || amount <= 0) errors.push('El monto debe ser mayor a cero');

  if (isTransferRow(row)) {
    const transfer = resolveTransfer(row, ctx.account, ctx.transferAccounts);
    if (transfer.ok === false && transfer.error) errors.push(transfer.error);
    return errors;
  }

  const category = ctx.categoriesById.get(row.categoryId);
  if (category) {
    if (category.type !== row.type) errors.push('La categoría no corresponde al tipo');
    const rules = rowRules(category);
    if (rules.party === 'required' && !row.partyId) {
      errors.push(`Falta el ${row.type === 'income' ? 'cliente' : 'proveedor'}`);
    }
    if (row.type === 'expense' && row.partyId && category.tax_suppliers_only && ctx.taxSupplierIds && !ctx.taxSupplierIds.has(row.partyId)) {
      errors.push('El proveedor no está marcado para pago de impuestos');
    }
    if (rules.referenceRequired && !row.reference.trim()) {
      errors.push(`Falta la referencia: ${rules.referenceLabel.toLowerCase()}`);
    }
  }
  return errors;
}

// ---------- Duplicados ----------

/** Días de desfase tolerados entre la fecha capturada y la fecha en que el banco liquidó. */
export const DUPLICATE_DAY_TOLERANCE = 3;
/** Días alrededor del vencimiento en que una fila puede corresponder a un cargo programado. */
export const CHARGE_DAY_TOLERANCE = 7;

const dayNumber = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};

/** Días entre dos fechas YYYY-MM-DD, sin signo. */
export const daysBetween = (a: string, b: string) => Math.abs(dayNumber(a) - dayNumber(b));

export function shiftIsoDate(iso: string, days: number): string {
  return new Date((dayNumber(iso) + days) * 86400000).toISOString().slice(0, 10);
}

const displayDate = (iso: string) => iso.split('-').reverse().join('/');

/**
 * Filas que ya parecen capturadas: mismo tipo y monto que un movimiento
 * existente de la cuenta, en la misma fecha o con hasta `toleranceDays` días de
 * desfase (lo capturado el viernes que el banco liquidó el lunes). Primero se
 * emparejan las fechas exactas y después las cercanas; cada movimiento
 * existente respalda una sola fila. Devuelve el motivo por id de fila.
 */
export function findDuplicates(
  rows: SheetRow[],
  existing: ExistingMovement[],
  toleranceDays = DUPLICATE_DAY_TOLERANCE,
): Map<string, string> {
  const pool = new Map<string, ExistingMovement[]>();
  for (const mv of existing) {
    const key = `${mv.type}|${cents(Number(mv.amount))}`;
    const list = pool.get(key);
    if (list) list.push(mv);
    else pool.set(key, [mv]);
  }

  const result = new Map<string, string>();
  const match = (row: SheetRow, maxDays: number) => {
    if (result.has(row.id) || !isValidIsoDate(row.date)) return;
    const amount = parseAmount(row.amount);
    if (!Number.isFinite(amount)) return;
    const list = pool.get(`${row.type}|${cents(amount)}`);
    if (!list || list.length === 0) return;
    const candidates = list
      .filter((mv) => isValidIsoDate(mv.movement_date) && daysBetween(mv.movement_date, row.date) <= maxDays)
      .sort((a, b) => daysBetween(a.movement_date, row.date) - daysBetween(b.movement_date, row.date));
    if (candidates.length === 0) return;

    const ref = row.reference.trim().toUpperCase();
    const desc = normalizeDescription(row.description);
    let found = candidates.find((mv) => ref && (mv.reference ?? '').trim().toUpperCase() === ref);
    let detail = 'misma referencia';
    if (!found) {
      found = candidates.find((mv) => descriptionsSimilar(desc, normalizeDescription(mv.bank_description || mv.description)));
      detail = 'descripción similar';
    }
    if (!found) {
      found = candidates[0];
      detail = '';
    }
    list.splice(list.indexOf(found), 1);
    const days = daysBetween(found.movement_date, row.date);
    result.set(
      row.id,
      days === 0
        ? `Ya hay un movimiento con la misma fecha, tipo y monto${detail ? ` y ${detail}` : ''}`
        : `Ya hay un movimiento del mismo tipo y monto el ${displayDate(found.movement_date)} (${days} día${days === 1 ? '' : 's'} de diferencia)${detail ? `, con ${detail}` : ''}`,
    );
  };

  for (const row of rows) match(row, 0);
  if (toleranceDays > 0) for (const row of rows) match(row, toleranceDays);
  return result;
}

// ---------- Cargas anteriores ----------

/** Cargas anteriores de la cuenta cuyo periodo se cruza con el de este extracto. */
export function overlappingImports<T extends { period_start: string | null; period_end: string | null }>(
  imports: T[],
  periodStart: string | null | undefined,
  periodEnd: string | null | undefined,
): T[] {
  if (!isValidIsoDate(periodStart) || !isValidIsoDate(periodEnd)) return [];
  return imports.filter(
    (imp) =>
      isValidIsoDate(imp.period_start) &&
      isValidIsoDate(imp.period_end) &&
      imp.period_start <= periodEnd &&
      imp.period_end >= periodStart,
  );
}

// ---------- Cargos recurrentes pendientes ----------

/** Pago programado (pendiente o vencido) de un cargo recurrente de la cuenta. */
export interface PendingCharge {
  instanceId: string;
  dueDate: string;
  expectedAmount: number;
  description: string;
  contactId: string | null;
  contactName: string;
  categoryId: string | null;
}

/**
 * Egresos del extracto que corresponden a un pago programado todavía sin
 * atender: mismo monto y fecha a no más de `toleranceDays` días del
 * vencimiento. Cada pago programado se liga a una sola fila, la más cercana.
 * Devuelve el id del pago programado por id de fila.
 */
export function matchPendingCharges(
  rows: SheetRow[],
  charges: PendingCharge[],
  toleranceDays = CHARGE_DAY_TOLERANCE,
): Map<string, string> {
  const used = new Set(rows.map((row) => row.chargeInstanceId).filter(Boolean));
  const result = new Map<string, string>();
  for (const row of rows) {
    if (row.type !== 'expense' || row.chargeInstanceId || isTransferRow(row) || !isValidIsoDate(row.date)) continue;
    const amount = parseAmount(row.amount);
    if (!Number.isFinite(amount)) continue;
    const best = charges
      .filter(
        (charge) =>
          !used.has(charge.instanceId) &&
          cents(Number(charge.expectedAmount)) === cents(amount) &&
          isValidIsoDate(charge.dueDate) &&
          daysBetween(charge.dueDate, row.date) <= toleranceDays,
      )
      .sort((a, b) => daysBetween(a.dueDate, row.date) - daysBetween(b.dueDate, row.date))[0];
    if (!best) continue;
    used.add(best.instanceId);
    result.set(row.id, best.instanceId);
  }
  return result;
}

/**
 * Liga la fila a un pago programado y toma de él lo que la fila no trae
 * capturado por el usuario: categoría, proveedor y detalle.
 */
export function linkChargeToRow(
  row: SheetRow,
  charge: PendingCharge,
  usable: { category: boolean; supplier: boolean },
): SheetRow {
  const next: SheetRow = { ...row, chargeInstanceId: charge.instanceId };
  if (charge.categoryId && usable.category && (!next.categoryId || next.suggestedCategory)) {
    next.categoryId = charge.categoryId;
    next.suggestedCategory = true;
  }
  if (charge.contactId && usable.supplier && (!next.partyId || next.suggestedParty)) {
    next.partyId = charge.contactId;
    next.suggestedParty = true;
  }
  if (!next.reference.trim()) next.reference = charge.description;
  return next;
}

// ---------- Cuadre ----------

export interface Reconciliation {
  /** null cuando el extracto no trae saldo inicial o final. */
  ok: boolean | null;
  totalIncome: number;
  totalExpense: number;
  computedClosing: number | null;
  difference: number | null;
}

/** saldo inicial + abonos − cargos = saldo final (tolerancia 0.01), con las filas incluidas. */
export function reconcileStatement(
  opening: number | null,
  closing: number | null,
  rows: Pick<SheetRow, 'include' | 'type' | 'amount'>[],
): Reconciliation {
  let income = 0;
  let expense = 0;
  for (const row of rows) {
    if (!row.include) continue;
    const amount = parseAmount(row.amount);
    if (!Number.isFinite(amount)) continue;
    if (row.type === 'income') income += cents(amount);
    else expense += cents(amount);
  }
  const totalIncome = income / 100;
  const totalExpense = expense / 100;
  if (opening === null || closing === null) {
    return { ok: null, totalIncome, totalExpense, computedClosing: null, difference: null };
  }
  const computedClosing = (cents(opening) + income - expense) / 100;
  const difference = round2(computedClosing - closing);
  return { ok: Math.abs(difference) <= 0.01, totalIncome, totalExpense, computedClosing, difference };
}

/**
 * Cuadre de la lectura: saldo inicial más TODAS las filas de la hoja, marcadas o
 * no, contra el saldo final del extracto. Dice si se leyó el documento completo;
 * dejar fuera duplicados u otros días no lo descuadra.
 */
export function reconcileReading(
  opening: number | null,
  closing: number | null,
  rows: Pick<SheetRow, 'type' | 'amount'>[],
): Reconciliation {
  return reconcileStatement(opening, closing, rows.map((row) => ({ ...row, include: true })));
}

/**
 * Filas del extracto donde el saldo corrido deja de coincidir con el saldo
 * impreso. Tras cada diferencia el corrido se reajusta al impreso, para señalar
 * solo la fila mal leída y no todas las que siguen. Un extracto que lista
 * primero lo más reciente se recorre de abajo hacia arriba.
 */
export function runningBalanceMismatches(opening: number | null, rows: SheetRow[]): Set<string> {
  const mismatches = new Set<string>();
  if (opening === null) return mismatches;
  let running = cents(opening);
  const dated = rows.filter((row) => !row.manual && isValidIsoDate(row.date));
  const newestFirst = dated.length > 1 && dated[0].date > dated[dated.length - 1].date;
  for (const row of newestFirst ? [...rows].reverse() : rows) {
    if (row.manual) continue;
    const amount = parseAmount(row.amount);
    if (Number.isFinite(amount)) running += row.type === 'income' ? cents(amount) : -cents(amount);
    if (row.printedBalance === null || row.printedBalance === undefined) continue;
    const printed = cents(row.printedBalance);
    if (Math.abs(running - printed) > 1) {
      mismatches.add(row.id);
      running = printed;
    }
  }
  return mismatches;
}

// ---------- Saldo final de la cuenta ----------

export type FinalBalanceResult =
  | { ok: true; finalBalance: number }
  | { ok: false; reason: 'negative_balance' | 'credit_limit'; finalBalance: number };

/**
 * La carga de un extracto valida solo el saldo FINAL de la cuenta (no los
 * intermedios): una cuenta normal no puede quedar en negativo y una de crédito
 * no puede pasar de su límite, sin importar si la carga sube o baja el saldo.
 */
export function checkFinalBalance(input: {
  currentBalance: number;
  totalIncome: number;
  totalExpense: number;
  accountType: string;
  creditLimit?: number | null;
}): FinalBalanceResult {
  const finalBalance = round2(input.currentBalance + input.totalIncome - input.totalExpense);
  if (finalBalance >= 0) return { ok: true, finalBalance };
  if (input.accountType !== 'credit') return { ok: false, reason: 'negative_balance', finalBalance };
  if (Math.abs(finalBalance) > Number(input.creditLimit || 0)) {
    return { ok: false, reason: 'credit_limit', finalBalance };
  }
  return { ok: true, finalBalance };
}

// ---------- Cuenta del extracto ----------

export function accountMismatch(
  statement: Pick<ExtractedStatement, 'account_last4' | 'currency'>,
  account: { account_number: string; currency: string },
): string[] {
  const problems: string[] = [];
  const last4 = (statement.account_last4 ?? '').replace(/\D/g, '').slice(-4);
  const accountDigits = account.account_number.replace(/\D/g, '');
  if (last4 && accountDigits && !accountDigits.endsWith(last4) && !last4.endsWith(accountDigits.slice(-4))) {
    problems.push(`El extracto es de la cuenta terminada en ${last4} y elegiste la terminada en ${accountDigits.slice(-4)}.`);
  }
  if (statement.currency && statement.currency !== account.currency) {
    problems.push(`El extracto está en ${statement.currency} y la cuenta elegida es en ${account.currency}.`);
  }
  return problems;
}

// ---------- Sugerencias ----------

const stripCategoryPrefix = (description: string | null, categoryName?: string | null) => {
  if (!description) return '';
  if (categoryName && description.startsWith(`${categoryName} - `)) {
    return description.slice(categoryName.length + 3);
  }
  return description;
};

const mostFrequent = (values: (string | null)[]): string | null => {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: string | null = null;
  let bestCount = 0;
  counts.forEach((count, value) => {
    if (count > bestCount) { best = value; bestCount = count; }
  });
  return best;
};

const KEYWORD_RULES: { pattern: RegExp; type: RowType; category: RegExp }[] = [
  { pattern: /\bCOMISION(ES)?\b|\bIVA\b.*\bCOM/, type: 'expense', category: /^COMISIONES BANCARIAS$/ },
  { pattern: /\bINTERES(ES)?\b/, type: 'income', category: /INTERES/ },
];

export interface SuggestionContext {
  history: HistoryMovement[];
  categories: CategoryLite[];
  /** Categorías que la cuenta permite; null = todas. */
  allowedCategoryIds: Set<string> | null;
  clients: { id: string; name: string }[];
  suppliers: { id: string; name: string; is_tax_entity?: boolean | null }[];
  /** Cuenta del extracto y las demás cuentas propias, para proponer traspasos. */
  account?: Pick<TransferAccount, 'id' | 'currency'> | null;
  transferAccounts?: TransferAccount[];
}

/** Propone categoría y cliente/proveedor; nunca crea registros nuevos. */
export function suggestForRows(rows: SheetRow[], ctx: SuggestionContext): SheetRow[] {
  const usable = (categoryId: string | null, type: RowType) => {
    if (!categoryId) return false;
    const category = ctx.categories.find((c) => c.id === categoryId);
    if (!category || !category.is_active || category.type !== type) return false;
    return !ctx.allowedCategoryIds || ctx.allowedCategoryIds.has(categoryId);
  };

  const byDescription = new Map<string, HistoryMovement[]>();
  const byParty = new Map<string, HistoryMovement[]>();
  for (const mv of ctx.history) {
    const bankText = mv.bank_description || stripCategoryPrefix(mv.description, mv.category_name);
    const key = `${mv.type}|${normalizeDescription(bankText)}`;
    if (!key.endsWith('|')) byDescription.set(key, [...(byDescription.get(key) ?? []), mv]);
    const party = mv.type === 'income' ? mv.client_id : mv.contact_id;
    if (party) byParty.set(party, [...(byParty.get(party) ?? []), mv]);
  }

  const partyNames = (list: { id: string; name: string }[]) =>
    list
      .map((p) => ({ id: p.id, key: normalizeDescription(p.name) }))
      .filter((p) => p.key.length >= 5)
      .sort((a, b) => b.key.length - a.key.length);
  const clientNames = partyNames(ctx.clients);
  const supplierNames = partyNames(ctx.suppliers);
  const validParty = (type: RowType, id: string | null) =>
    !!id && (type === 'income' ? ctx.clients : ctx.suppliers).some((p) => p.id === id);

  return rows.map((row) => {
    if ((row.categoryId && row.partyId) || isTransferRow(row)) return row;
    const normalized = normalizeDescription(row.description);
    let categoryId = row.categoryId;
    let partyId = row.partyId;
    let suggestedCategory = row.suggestedCategory;
    let suggestedParty = row.suggestedParty;

    const matches = normalized ? byDescription.get(`${row.type}|${normalized}`) : undefined;
    if (matches) {
      if (!categoryId) {
        const candidate = mostFrequent(matches.map((m) => m.category_id));
        if (usable(candidate, row.type)) { categoryId = candidate!; suggestedCategory = true; }
      }
      if (!partyId) {
        const candidate = mostFrequent(matches.map((m) => (row.type === 'income' ? m.client_id : m.contact_id)));
        if (validParty(row.type, candidate)) { partyId = candidate!; suggestedParty = true; }
      }
    }

    if (!partyId && normalized) {
      const found = (row.type === 'income' ? clientNames : supplierNames).find((p) => normalized.includes(p.key));
      if (found) { partyId = found.id; suggestedParty = true; }
    }

    if (!categoryId && partyId) {
      const candidate = mostFrequent((byParty.get(partyId) ?? []).map((m) => m.category_id));
      if (usable(candidate, row.type)) { categoryId = candidate!; suggestedCategory = true; }
    }

    if (!categoryId && normalized) {
      for (const rule of KEYWORD_RULES) {
        if (rule.type !== row.type || !rule.pattern.test(normalized)) continue;
        const category = ctx.categories.find(
          (c) => rule.category.test(normalizeDescription(c.name)) && usable(c.id, row.type),
        );
        if (category) { categoryId = category.id; suggestedCategory = true; break; }
      }
    }

    // Sin categoría por historial: si el texto del banco habla de un traspaso y deja ver a qué
    // cuenta propia fue (o dice que es entre cuentas propias), se propone como traspaso.
    if (!categoryId && ctx.account && ctx.transferAccounts && looksLikeTransfer(row.description)) {
      const guess = guessTransferAccount(row.description, ctx.transferAccounts, ctx.account);
      if (guess || /\bENTRE CUENTAS\b|\bCUENTAS PROPIAS\b/.test(normalized)) {
        return {
          ...row, categoryId: TRANSFER_CATEGORY_ID, suggestedCategory: true, partyId: '', suggestedParty: false,
          reference: '', transferAccountId: guess?.id ?? '', transferRate: '', transferCounterAmount: '',
        };
      }
    }

    // Una categoría sin cliente/proveedor (viáticos, no identificado...) no lleva sugerencia de contacto.
    const finalCategory = ctx.categories.find((c) => c.id === categoryId);
    if (partyId && rowRules(finalCategory).party === 'none') {
      partyId = '';
      suggestedParty = false;
    }
    // Categoría de impuestos: no se propone un proveedor que no esté marcado para impuestos.
    if (
      partyId && row.type === 'expense' && finalCategory?.tax_suppliers_only &&
      !ctx.suppliers.some((s) => s.id === partyId && s.is_tax_entity)
    ) {
      partyId = '';
      suggestedParty = false;
    }

    return { ...row, categoryId, partyId, suggestedCategory, suggestedParty };
  });
}

// ---------- Detección de traspasos ----------

const TRANSFER_WORDS = /\bTRASPASO\b|\bENTRE CUENTAS\b|\bCUENTAS PROPIAS\b|\bTRANSFERENCIA ENTRE\b/;

/** El texto del banco habla de un traspaso que no es a terceros. */
export function looksLikeTransfer(description: string | null | undefined): boolean {
  const text = normalizeDescription(description);
  return TRANSFER_WORDS.test(text) && !/\bTERCEROS?\b/.test(text);
}

/** Nombres con los que los bancos se nombran entre sí en un extracto. */
const BANK_NAMES: string[][] = [
  ['BBVA', 'BANCOMER'],
  ['BANAMEX', 'CITIBANAMEX'],
  ['BANREGIO'],
  ['SANTANDER'],
  ['BANORTE'],
  ['HSBC'],
  ['SCOTIABANK', 'SCOTIA'],
  ['MONEX'],
  ['INBURSA'],
  ['BAJIO'],
];

const compact = (text: string | null | undefined) => normalizeDescription(text).replace(/\s/g, '');

/**
 * Cuenta propia a la que apunta el texto del banco ("TRASPASO AL BANCOMER MN"):
 * por los últimos 4 dígitos de la cuenta o por el nombre del banco. Si varias
 * cuentas coinciden se prefiere la moneda que nombra el texto o, si no nombra
 * ninguna, la de la cuenta del extracto. null cuando no queda una sola.
 */
export function guessTransferAccount(
  description: string | null | undefined,
  accounts: TransferAccount[],
  own: Pick<TransferAccount, 'id' | 'currency'>,
): TransferAccount | null {
  if (!description) return null;
  const text = compact(description);
  const words = normalizeDescription(description);
  let best: TransferAccount[] = [];
  let bestScore = 0;
  for (const account of accounts) {
    if (account.id === own.id || !transferKind(own.currency, account.currency)) continue;
    const last4 = (account.accountNumber ?? '').replace(/\D/g, '').slice(-4);
    const bank = compact(account.bankName);
    const group = BANK_NAMES.find((names) => names.some((name) => bank.includes(name)));
    let score = 0;
    if (last4.length === 4 && new RegExp(`(?:^|\\D)\\d*${last4}(?!\\d)`).test(description)) score = 3;
    else if (bank.length >= 4 && text.includes(bank)) score = 2;
    else if (group && group.includes(bank) && group.some((name) => text.includes(name))) score = 2;
    else if (group && group.some((name) => text.includes(name))) score = 1;
    if (score === 0 || score < bestScore) continue;
    if (score > bestScore) { best = []; bestScore = score; }
    best.push(account);
  }
  if (best.length <= 1) return best[0] ?? null;
  const named = /\b(USD|DLS|DLLS|DOLARES)\b/.test(words) ? 'USD' : /\b(MN|MXN|PESOS)\b/.test(words) ? 'MXN' : own.currency;
  const preferred = best.filter((account) => account.currency === named);
  return preferred.length === 1 ? preferred[0] : null;
}

/** Aviso cuando la fila parece un traspaso entre cuentas propias o nómina. */
export function outOfScopeNotice(description: string): string | null {
  const text = normalizeDescription(description);
  if (looksLikeTransfer(description)) {
    return `Parece un traspaso entre cuentas propias. Si lo es, elige la categoría "${TRANSFER_CATEGORY_NAME}" y la otra cuenta: se guardan el egreso y el ingreso de una vez.`;
  }
  if (/\bNOMINA\b/.test(text)) {
    return 'Parece un pago de nómina. El desglose por empleado no está disponible aquí; si lo necesitas, desmárcalo y captúralo en Movimientos.';
  }
  return null;
}

// ---------- Traspasos: la otra cuenta ----------

const typeWord = (type: string) => (type === 'income' ? 'ingreso' : 'egreso');

/**
 * Traspasos de la hoja cuyo movimiento en la otra cuenta ya parece capturado
 * allá (tipo contrario, mismo monto, hasta `toleranceDays` días de desfase):
 * guardarlos lo registraría dos veces en esa cuenta. Devuelve el aviso por fila.
 */
export function findCounterpartDuplicates(
  rows: SheetRow[],
  own: Pick<TransferAccount, 'id' | 'alias' | 'currency'> | null | undefined,
  accountsById: Map<string, TransferAccount>,
  existingByAccount: Map<string, ExistingMovement[]>,
  toleranceDays = DUPLICATE_DAY_TOLERANCE,
): Map<string, string> {
  const result = new Map<string, string>();
  const taken = new Set<string>();
  for (const row of rows) {
    if (!row.include || !isTransferRow(row) || !isValidIsoDate(row.date)) continue;
    const transfer = resolveTransfer(row, own, accountsById);
    if (transfer.ok === false) continue;
    const type = row.type === 'expense' ? 'income' : 'expense';
    const found = (existingByAccount.get(transfer.other.id) ?? [])
      .filter(
        (mv) =>
          !taken.has(mv.id) &&
          mv.type === type &&
          cents(Number(mv.amount)) === cents(transfer.counterAmount) &&
          isValidIsoDate(mv.movement_date) &&
          daysBetween(mv.movement_date, row.date) <= toleranceDays,
      )
      .sort((a, b) => daysBetween(a.movement_date, row.date) - daysBetween(b.movement_date, row.date))[0];
    if (!found) continue;
    taken.add(found.id);
    result.set(
      row.id,
      `${transfer.other.alias} ya tiene un ${typeWord(type)} por ese monto el ${displayDate(found.movement_date)}; si es este mismo traspaso, quedaría dos veces en esa cuenta`,
    );
  }
  return result;
}

/**
 * Cuentas contraparte que quedarían en negativo (o sobre su límite de crédito)
 * con los traspasos incluidos. Igual que en la cuenta del extracto, solo se
 * valida el saldo final.
 */
export function counterpartBalanceProblems(
  rows: SheetRow[],
  own: Pick<TransferAccount, 'id' | 'alias' | 'currency'> | null | undefined,
  accountsById: Map<string, TransferAccount>,
): string[] {
  const totals = new Map<string, { account: TransferAccount; income: number; expense: number }>();
  for (const row of rows) {
    if (!row.include || !isTransferRow(row)) continue;
    const transfer = resolveTransfer(row, own, accountsById);
    if (transfer.ok === false) continue;
    const entry = totals.get(transfer.other.id) ?? { account: transfer.other, income: 0, expense: 0 };
    // Un egreso del extracto es un ingreso en la otra cuenta, y al revés.
    if (row.type === 'expense') entry.income += cents(transfer.counterAmount);
    else entry.expense += cents(transfer.counterAmount);
    totals.set(transfer.other.id, entry);
  }
  const problems: string[] = [];
  totals.forEach(({ account, income, expense }) => {
    const check = checkFinalBalance({
      currentBalance: Number(account.currentBalance ?? 0),
      totalIncome: income / 100,
      totalExpense: expense / 100,
      accountType: account.accountType ?? '',
      creditLimit: account.creditLimit,
    });
    if (check.ok === false) {
      problems.push(
        check.reason === 'credit_limit'
          ? `Los traspasos excederían el límite de crédito de la cuenta ${account.alias}.`
          : `Con los traspasos, el saldo de la cuenta ${account.alias} quedaría en negativo. Revisa su saldo en el sistema o los traspasos incluidos.`,
      );
    }
  });
  return problems;
}

export async function sha256Hex(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
