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

/**
 * "Categoría - Cliente/Proveedor - Detalle", sin las partes vacías. El detalle
 * es la referencia en el modo referencia y el texto libre en el modo descripción.
 */
export function buildMovementDescription({
  categoryName,
  inputMode,
  entityName,
  reference,
  description,
}: MovementDescriptionInput): string {
  const byReference = categoryRequiresReference(inputMode);
  if (byReference && !categoryName) return '';
  return [categoryName, entityName, byReference ? reference : description]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' - ');
}
