export type ModuleId = "banking" | "collections" | "catalogos" | "desempeno";

// Módulos que por ahora solo puede abrir el administrador.
export const ADMIN_ONLY_MODULES: readonly ModuleId[] = ["collections", "desempeno"];

export const COMING_SOON_LABEL = "Disponible muy pronto.";

export function isModuleLocked(moduleId: ModuleId, isAdmin: boolean): boolean {
  return !isAdmin && ADMIN_ONLY_MODULES.includes(moduleId);
}
