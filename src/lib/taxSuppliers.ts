/**
 * Proveedores para pago de impuestos: una categoría marcada "solo proveedores de
 * impuestos" ofrece y acepta únicamente proveedores marcados para ello.
 * La base lo exige también con el trigger guard_tax_supplier.
 */
type TaxCategory = { tax_suppliers_only?: boolean | null } | null | undefined;
type TaxSupplier = { is_tax_entity?: boolean | null } | null | undefined;

export const isTaxOnlyCategory = (category: TaxCategory): boolean => !!category?.tax_suppliers_only;

/** Proveedores que se ofrecen para la categoría elegida. */
export function suppliersForCategory<T extends { is_tax_entity?: boolean | null }>(suppliers: T[], category: TaxCategory): T[] {
  return isTaxOnlyCategory(category) ? suppliers.filter((s) => !!s.is_tax_entity) : suppliers;
}

export function supplierAllowedForCategory(supplier: TaxSupplier, category: TaxCategory): boolean {
  return !isTaxOnlyCategory(category) || !!supplier?.is_tax_entity;
}

/** En una categoría de impuestos solo el administrador da de alta (y marca) al proveedor. */
export function canAddSupplierForCategory(category: TaxCategory, isAdmin: boolean): boolean {
  return !isTaxOnlyCategory(category) || isAdmin;
}
