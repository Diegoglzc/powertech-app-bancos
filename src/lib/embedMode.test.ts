import { describe, expect, it } from "vitest";
import {
  EMBED_HOME,
  EMBED_STORAGE_KEY,
  embedRedirectFor,
  readEmbedParam,
  resolveEmbedMode,
} from "./embedMode";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

describe("modo embebido", () => {
  it("solo se activa con ?embed=1", () => {
    expect(readEmbedParam("?embed=1")).toBe(true);
    expect(readEmbedParam("?cuenta=abc&embed=1")).toBe(true);
    expect(readEmbedParam("")).toBeNull();
    expect(readEmbedParam("?embed=true")).toBeNull();
    expect(resolveEmbedMode("", memoryStorage())).toBe(false);
  });

  it("se conserva al navegar y recargar sin el parámetro", () => {
    const storage = memoryStorage();
    expect(resolveEmbedMode("?embed=1", storage)).toBe(true);
    expect(storage.getItem(EMBED_STORAGE_KEY)).toBe("1");
    expect(resolveEmbedMode("", storage)).toBe(true);
    expect(resolveEmbedMode("?tab=reset", storage)).toBe(true);
  });

  it("?embed=0 lo apaga", () => {
    const storage = memoryStorage({ [EMBED_STORAGE_KEY]: "1" });
    expect(resolveEmbedMode("?embed=0", storage)).toBe(false);
    expect(resolveEmbedMode("", storage)).toBe(false);
  });

  it("funciona aunque el navegador bloquee el almacenamiento", () => {
    const blocked = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
      removeItem: () => { throw new Error("blocked"); },
    };
    expect(resolveEmbedMode("?embed=1", blocked)).toBe(true);
    expect(resolveEmbedMode("", blocked)).toBe(false);
    expect(resolveEmbedMode("?embed=1", null)).toBe(true);
  });

  it("el inicio y los otros módulos llevan a Bancos", () => {
    expect(embedRedirectFor("/")).toBe(EMBED_HOME);
    expect(embedRedirectFor("/cobranza/dashboard")).toBe(EMBED_HOME);
    expect(embedRedirectFor("/cobranza/facturas/123")).toBe(EMBED_HOME);
    expect(embedRedirectFor("/catalogos/clientes")).toBe(EMBED_HOME);
    expect(embedRedirectFor("/desempeno")).toBe(EMBED_HOME);
  });

  it("las pantallas de Bancos y el acceso se quedan como están", () => {
    for (const path of [
      "/bancos/dashboard",
      "/bancos/carga-extractos",
      "/bancos/configuracion",
      "/reportes",
      "/flujo-efectivo",
      "/perfil",
      "/auth",
      "/catalogos-nuevos",
    ]) {
      expect(embedRedirectFor(path)).toBeNull();
    }
  });
});
