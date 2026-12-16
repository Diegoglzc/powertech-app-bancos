import { describe, expect, it } from 'vitest';
import { canCreateStatementParty } from './catalogAccess';

describe('altas de clientes y proveedores desde la hoja', () => {
  it('permite registrar a una cuenta regular aprobada', () => {
    expect(canCreateStatementParty(false, true)).toBe(true);
  });
  it('no permite registrar a una cuenta sin aprobación o pendiente de comprobar', () => {
    expect(canCreateStatementParty(false, false)).toBe(false);
    expect(canCreateStatementParty(false, null)).toBe(false);
  });
  it('conserva el permiso del administrador', () => {
    expect(canCreateStatementParty(true, true)).toBe(true);
  });
});