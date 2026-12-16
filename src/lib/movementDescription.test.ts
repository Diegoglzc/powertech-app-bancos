import { describe, expect, it } from 'vitest';
import { buildMovementDescription, categoryRequiresReference } from './movementDescription';

describe('descripción final según el modo de la categoría', () => {
  it('modo referencia: categoría - cliente/proveedor - referencia', () => {
    expect(
      buildMovementDescription({
        categoryName: 'Pago a Proveedor',
        inputMode: 'reference',
        entityName: 'ARRENDADORA START BANREGIO',
        reference: 'F-123',
        description: 'SPEI ENVIADO',
      }),
    ).toBe('Pago a Proveedor - ARRENDADORA START BANREGIO - F-123');
  });

  it('modo referencia sin cliente/proveedor omite esa parte', () => {
    expect(
      buildMovementDescription({ categoryName: 'Servicios', inputMode: 'reference', reference: '778' }),
    ).toBe('Servicios - 778');
  });

  it('modo descripción: categoría - descripción', () => {
    expect(
      buildMovementDescription({
        categoryName: 'Comisiones Bancarias',
        inputMode: 'description',
        entityName: 'BBVA',
        reference: '99',
        description: 'COMISION SPEI',
      }),
    ).toBe('Comisiones Bancarias - COMISION SPEI');
  });

  it('solo el modo "reference" exige referencia', () => {
    expect(categoryRequiresReference('reference')).toBe(true);
    expect(categoryRequiresReference('description')).toBe(false);
    expect(categoryRequiresReference(null)).toBe(false);
  });
});
