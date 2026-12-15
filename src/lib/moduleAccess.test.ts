import { describe, expect, it } from "vitest";
import { isModuleLocked } from "./moduleAccess";

describe("acceso a módulos", () => {
  it("una cuenta no administradora solo abre Sistema Bancario y Catálogos", () => {
    expect(isModuleLocked("banking", false)).toBe(false);
    expect(isModuleLocked("catalogos", false)).toBe(false);
    expect(isModuleLocked("collections", false)).toBe(true);
    expect(isModuleLocked("desempeno", false)).toBe(true);
  });

  it("el administrador abre los cuatro módulos", () => {
    for (const id of ["banking", "catalogos", "collections", "desempeno"] as const) {
      expect(isModuleLocked(id, true)).toBe(false);
    }
  });
});
