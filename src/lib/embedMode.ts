// Modo embebido: la app se muestra dentro de Odoo solo con Sistema Bancario.
// Se activa únicamente con ?embed=1 (nunca por estar dentro de un iframe,
// porque la vista previa también lo es) y se conserva durante la sesión.

export const EMBED_STORAGE_KEY = "powertech:embed";
export const EMBED_HOME = "/bancos/dashboard";

const HIDDEN_PREFIXES = ["/cobranza", "/catalogos", "/desempeno"];

type EmbedStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** true si la dirección pide el modo embebido, false si lo apaga (embed=0), null si no dice nada. */
export function readEmbedParam(search: string): boolean | null {
  const value = new URLSearchParams(search).get("embed");
  if (value === "1") return true;
  if (value === "0") return false;
  return null;
}

/** Resuelve el modo a partir de la dirección y lo guarda para recargas y navegación. */
export function resolveEmbedMode(search: string, storage: EmbedStorage | null): boolean {
  const requested = readEmbedParam(search);
  try {
    if (requested === true) storage?.setItem(EMBED_STORAGE_KEY, "1");
    if (requested === false) storage?.removeItem(EMBED_STORAGE_KEY);
    if (requested !== null) return requested;
    return storage?.getItem(EMBED_STORAGE_KEY) === "1";
  } catch {
    // Almacenamiento bloqueado por el navegador: vale lo que diga la dirección.
    return requested === true;
  }
}

/** A dónde debe ir una ruta en modo embebido; null si la ruta se queda como está. */
export function embedRedirectFor(pathname: string): string | null {
  if (pathname === "/" || pathname === "") return EMBED_HOME;
  const hidden = HIDDEN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  return hidden ? EMBED_HOME : null;
}

function safeSessionStorage(): EmbedStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

// Se resuelve al cargar el módulo, antes de que el router redirija y borre los parámetros.
const embedMode =
  typeof window === "undefined"
    ? false
    : resolveEmbedMode(window.location.search, safeSessionStorage());

export function isEmbedMode(): boolean {
  return embedMode;
}
