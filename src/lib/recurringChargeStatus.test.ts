import { describe, expect, it } from 'vitest';
import { chargeStatusLabel, filterChargesByStatus, isChargeEditable, parseStatusFilter } from './recurringChargeStatus';

const charges = [
  { id: 'a', status: 'active' as const, is_active: true },
  { id: 'p', status: 'active' as const, is_active: false },
  { id: 's', status: 'settled' as const, is_active: true },
  { id: 'c', status: 'cancelled' as const, is_active: true },
];

describe('recurring charge status', () => {
  it('hides settled and cancelled charges by default', () => {
    const shown = filterChargesByStatus(charges, parseStatusFilter(null));
    expect(shown.map((c) => c.id)).toEqual(['a', 'p']);
  });

  it('lets the user consult settled, cancelled or all charges', () => {
    expect(filterChargesByStatus(charges, parseStatusFilter('liquidados')).map((c) => c.id)).toEqual(['s']);
    expect(filterChargesByStatus(charges, parseStatusFilter('cancelados')).map((c) => c.id)).toEqual(['c']);
    expect(filterChargesByStatus(charges, parseStatusFilter('todos'))).toHaveLength(4);
  });

  it('only allows modifying active charges', () => {
    expect(charges.filter(isChargeEditable).map((c) => c.id)).toEqual(['a', 'p']);
  });

  it('labels a paused charge as part of active', () => {
    expect(charges.map(chargeStatusLabel)).toEqual(['Activo', 'Pausado', 'Liquidado', 'Cancelado']);
  });
});
