// Regla de saldo al editar el monto de un movimiento ya registrado.
// Ninguna cuenta puede quedar en negativo, salvo las de crédito hasta su límite.

export type MovementEditRejection = 'negative_balance' | 'credit_limit';

export type MovementEditResult =
  | { ok: true; newBalance: number; delta: number }
  | { ok: false; reason: MovementEditRejection; newBalance: number };

interface MovementEditInput {
  currentBalance: number;
  type: string;
  oldAmount: number;
  newAmount: number;
  accountType: string;
  creditLimit?: number | null;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

export function balanceAfterMovementEdit({
  currentBalance,
  type,
  oldAmount,
  newAmount,
  accountType,
  creditLimit,
}: MovementEditInput): MovementEditResult {
  const difference = round2(newAmount - oldAmount);
  const delta = type === 'income' ? difference : -difference;
  const newBalance = round2(currentBalance + delta);

  // Un cambio que no reduce el saldo nunca se rechaza.
  if (delta >= 0) return { ok: true, newBalance, delta };

  if (newBalance < 0) {
    if (accountType !== 'credit') {
      return { ok: false, reason: 'negative_balance', newBalance };
    }
    if (Math.abs(newBalance) > Number(creditLimit || 0)) {
      return { ok: false, reason: 'credit_limit', newBalance };
    }
  }

  return { ok: true, newBalance, delta };
}
