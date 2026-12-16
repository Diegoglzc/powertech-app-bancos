import { describe, expect, it } from 'vitest';
import { canAddSupplierForCategory, supplierAllowedForCategory, suppliersForCategory } from './taxSuppliers';

const sat = { id: 'sat', is_tax_entity: true };
const acme = { id: 'acme', is_tax_entity: false };
const taxes = { tax_suppliers_only: true };
const services = { tax_suppliers_only: false };

describe('proveedores de impuestos', () => {
  it('Pago de impuestos ofrece solo los proveedores marcados', () => {
    expect(suppliersForCategory([sat, acme], taxes)).toEqual([sat]);
  });
  it('las demás categorías y sin categoría ofrecen todos', () => {
    expect(suppliersForCategory([sat, acme], services)).toEqual([sat, acme]);
    expect(suppliersForCategory([sat, acme], undefined)).toEqual([sat, acme]);
  });
  it('rechaza un proveedor no marcado en categoría de impuestos', () => {
    expect(supplierAllowedForCategory(acme, taxes)).toBe(false);
    expect(supplierAllowedForCategory(sat, taxes)).toBe(true);
    expect(supplierAllowedForCategory(acme, services)).toBe(true);
  });
  it('solo el administrador da de alta proveedores en categoría de impuestos', () => {
    expect(canAddSupplierForCategory(taxes, false)).toBe(false);
    expect(canAddSupplierForCategory(taxes, true)).toBe(true);
    expect(canAddSupplierForCategory(services, false)).toBe(true);
  });
});
