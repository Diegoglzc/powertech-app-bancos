// Reglas de los traspasos entre cuentas propias. Las usan la captura manual
// (Movimientos) y la carga de extractos, para que ambas guarden lo mismo.

export type TransferKind = 'same_currency' | 'buy_currency' | 'sell_currency';

export const round4 = (value: number) => Math.round(value * 10000) / 10000;
const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Tipo de traspaso según la moneda de la cuenta de origen y la de destino:
 * misma moneda, compra de divisas (sale MXN, entra USD) o venta de divisas
 * (sale USD, entra MXN). null si esa combinación no está disponible.
 */
export function transferKind(sourceCurrency: string, destinationCurrency: string): TransferKind | null {
  if (sourceCurrency === destinationCurrency) return 'same_currency';
  if (sourceCurrency === 'MXN' && destinationCurrency === 'USD') return 'buy_currency';
  if (sourceCurrency === 'USD' && destinationCurrency === 'MXN') return 'sell_currency';
  return null;
}

/** Convierte con el tipo de cambio (MXN por USD) a la otra moneda, a centavos. */
export function convertWithRate(amount: number, fromCurrency: 'MXN' | 'USD', rate: number): number {
  if (!(rate > 0)) return NaN;
  return round2(fromCurrency === 'MXN' ? amount / rate : amount * rate);
}

/** Tipo de cambio (MXN por USD, 4 decimales) que resulta de los dos montos exactos. */
export function rateFromAmounts(mxnAmount: number, usdAmount: number): number {
  if (!(mxnAmount > 0) || !(usdAmount > 0)) return NaN;
  return round4(mxnAmount / usdAmount);
}

/**
 * Los pesos corresponden a los dólares por el tipo de cambio. Tolera el
 * redondeo del tipo de cambio a 4 decimales (la misma tolerancia valida la base).
 */
export function exchangeConsistent(mxnAmount: number, usdAmount: number, rate: number): boolean {
  if (!(mxnAmount > 0) || !(usdAmount > 0) || !(rate > 0)) return false;
  return Math.abs(mxnAmount - usdAmount * rate) <= 0.01 + usdAmount * 0.00005;
}

const usd = (value: number) => value.toLocaleString('en-US', { minimumFractionDigits: 2 });

/**
 * Descripción de un traspaso; es la misma en el egreso de la cuenta de origen
 * y en el ingreso de la cuenta de destino.
 */
export function buildTransferDescription(input: {
  kind: TransferKind;
  sourceAlias?: string | null;
  destinationAlias?: string | null;
  /** Dólares comprados o vendidos; solo en compra o venta de divisas. */
  usdAmount?: number;
  /** Tipo de cambio MXN por USD; solo en compra o venta de divisas. */
  rate?: number;
}): string {
  const source = input.sourceAlias?.toUpperCase() || 'ORIGEN';
  const destination = input.destinationAlias?.toUpperCase() || 'DESTINO';
  if (input.kind === 'same_currency') return `TRASPASO DE ${source} A ${destination}`;
  const label = input.kind === 'buy_currency' ? 'COMPRA DE DIVISA' : 'VENTA DE DIVISA';
  return `${label} - USD ${usd(input.usdAmount ?? 0)} @ T.C. ${(input.rate ?? 0).toFixed(4)} - DE ${source} A ${destination}`;
}
