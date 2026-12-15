export type RecurringChargeStatus = 'active' | 'settled' | 'cancelled';
export type RecurringChargeStatusFilter = RecurringChargeStatus | 'all';

export const STATUS_FILTER_PARAM = 'estatus';

// URL value <-> filter. Without a value the list shows active charges only.
const FILTER_BY_PARAM: Record<string, RecurringChargeStatusFilter> = {
  activos: 'active',
  liquidados: 'settled',
  cancelados: 'cancelled',
  todos: 'all',
};

export const STATUS_FILTERS: { value: RecurringChargeStatusFilter; param: string; label: string }[] = [
  { value: 'active', param: 'activos', label: 'Activos' },
  { value: 'settled', param: 'liquidados', label: 'Liquidados' },
  { value: 'cancelled', param: 'cancelados', label: 'Cancelados' },
  { value: 'all', param: 'todos', label: 'Todos' },
];

export function parseStatusFilter(param: string | null): RecurringChargeStatusFilter {
  return (param && FILTER_BY_PARAM[param]) || 'active';
}

export function filterChargesByStatus<T extends { status: RecurringChargeStatus }>(
  charges: T[],
  filter: RecurringChargeStatusFilter,
): T[] {
  return filter === 'all' ? charges : charges.filter((c) => c.status === filter);
}

/** Only an active charge (paused or not) can be modified; the rest are for consultation. */
export function isChargeEditable(charge: { status: RecurringChargeStatus }): boolean {
  return charge.status === 'active';
}

export function chargeStatusLabel(charge: { status: RecurringChargeStatus; is_active: boolean }): string {
  if (charge.status === 'settled') return 'Liquidado';
  if (charge.status === 'cancelled') return 'Cancelado';
  return charge.is_active ? 'Activo' : 'Pausado';
}
