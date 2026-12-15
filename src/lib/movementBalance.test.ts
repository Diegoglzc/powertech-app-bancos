import { describe, expect, it } from 'vitest';
import { balanceAfterMovementEdit } from './movementBalance';

describe('balanceAfterMovementEdit', () => {
  it('ajusta el saldo por la diferencia del monto editado', () => {
    expect(
      balanceAfterMovementEdit({ currentBalance: 5000, type: 'income', oldAmount: 1000, newAmount: 800, accountType: 'checking' }),
    ).toEqual({ ok: true, newBalance: 4800, delta: -200 });
    expect(
      balanceAfterMovementEdit({ currentBalance: 5000, type: 'expense', oldAmount: 1000, newAmount: 1500, accountType: 'checking' }),
    ).toEqual({ ok: true, newBalance: 4500, delta: -500 });
    expect(
      balanceAfterMovementEdit({ currentBalance: 5000, type: 'expense', oldAmount: 1000, newAmount: 400, accountType: 'checking' }),
    ).toEqual({ ok: true, newBalance: 5600, delta: 600 });
  });

  it('rechaza una edición que dejaría la cuenta en negativo', () => {
    const result = balanceAfterMovementEdit({ currentBalance: 300, type: 'expense', oldAmount: 100, newAmount: 500, accountType: 'checking' });
    expect(result).toMatchObject({ ok: false, reason: 'negative_balance' });
  });

  it('permite saldo negativo en cuentas de crédito solo hasta su límite', () => {
    expect(
      balanceAfterMovementEdit({ currentBalance: 0, type: 'expense', oldAmount: 100, newAmount: 600, accountType: 'credit', creditLimit: 1000 }),
    ).toEqual({ ok: true, newBalance: -500, delta: -500 });
    expect(
      balanceAfterMovementEdit({ currentBalance: -800, type: 'expense', oldAmount: 100, newAmount: 600, accountType: 'credit', creditLimit: 1000 }),
    ).toMatchObject({ ok: false, reason: 'credit_limit' });
  });
});
