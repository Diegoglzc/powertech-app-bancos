// Descripción final de un movimiento según el modo de captura de su categoría.
// La usan la captura individual (Movimientos) y la carga de extractos.

interface MovementDescriptionInput {
  categoryName?: string | null;
  inputMode?: string | null;
  /** Nombre del cliente (ingreso) o proveedor (egreso). */
  entityName?: string | null;
  reference?: string | null;
  description?: string | null;
}

export function categoryRequiresReference(inputMode?: string | null): boolean {
  return inputMode === 'reference';
}

export function buildMovementDescription({
  categoryName,
  inputMode,
  entityName,
  reference,
  description,
}: MovementDescriptionInput): string {
  if (categoryRequiresReference(inputMode)) {
    if (!categoryName) return '';
    const parts = [categoryName];
    if (entityName) parts.push(entityName);
    if (reference) parts.push(reference);
    return parts.join(' - ');
  }
  return categoryName ? `${categoryName} - ${description ?? ''}` : description ?? '';
}
