import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { parseAmount } from '@/lib/bankStatement';
import {
  buildTransferDescription, convertWithRate, exchangeConsistent, rateFromAmounts, transferKind,
} from '@/lib/transfer';

export interface TransferExchangeTarget {
  rowId: string;
  rowType: 'income' | 'expense';
  /** Monto de la fila, en la moneda de la cuenta del extracto. */
  amount: number;
  ownAlias: string;
  ownCurrency: string;
  otherAlias: string;
  otherCurrency: string;
  rate: string;
  counterAmount: string;
}

interface TransferExchangeDialogProps {
  target: TransferExchangeTarget | null;
  onClose: () => void;
  onConfirm: (values: { rate: string; counterAmount: string }) => void;
}

const money = (value: number, currency: string) =>
  Number.isFinite(value)
    ? `${currency} ${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : '—';

/**
 * Captura del tipo de cambio de un traspaso entre una cuenta en pesos y una en
 * dólares. El monto de la fila es el que cobró o abonó el banco y no cambia;
 * se escribe el tipo de cambio o el monto exacto en la otra moneda y el otro
 * dato se calcula solo.
 */
export function TransferExchangeDialog({ target, onClose, onConfirm }: TransferExchangeDialogProps) {
  const [rate, setRate] = useState('');
  const [counter, setCounter] = useState('');

  // Al abrir para una fila se parte de lo que esa fila ya tenía capturado.
  useEffect(() => {
    if (!target) return;
    setRate(target.rate ? Number(target.rate).toFixed(4) : '');
    setCounter(target.counterAmount ? Number(target.counterAmount).toFixed(2) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.rowId]);

  if (!target) return null;

  const ownIsMxn = target.ownCurrency === 'MXN';
  const rateValue = parseAmount(rate);
  const counterValue = parseAmount(counter);
  const mxn = ownIsMxn ? target.amount : counterValue;
  const usd = ownIsMxn ? counterValue : target.amount;
  const valid = exchangeConsistent(mxn, usd, rateValue);

  const outgoing = target.rowType === 'expense';
  const source = outgoing
    ? { alias: target.ownAlias, currency: target.ownCurrency, amount: target.amount }
    : { alias: target.otherAlias, currency: target.otherCurrency, amount: counterValue };
  const destination = outgoing
    ? { alias: target.otherAlias, currency: target.otherCurrency, amount: counterValue }
    : { alias: target.ownAlias, currency: target.ownCurrency, amount: target.amount };
  const kind = transferKind(source.currency, destination.currency);

  const handleRate = (value: string) => {
    setRate(value);
    const parsed = parseAmount(value);
    const converted = convertWithRate(target.amount, ownIsMxn ? 'MXN' : 'USD', parsed);
    setCounter(Number.isFinite(converted) && converted > 0 ? converted.toFixed(2) : '');
  };

  const handleCounter = (value: string) => {
    setCounter(value);
    const parsed = parseAmount(value);
    const derived = ownIsMxn ? rateFromAmounts(target.amount, parsed) : rateFromAmounts(parsed, target.amount);
    setRate(Number.isFinite(derived) ? derived.toFixed(4) : '');
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (valid) onConfirm({ rate: String(rateValue), counterAmount: String(counterValue) });
          }}
        >
          <DialogHeader>
            <DialogTitle>{kind === 'sell_currency' ? 'Venta de divisas' : 'Compra de divisas'}</DialogTitle>
            <DialogDescription>
              El monto de {target.ownAlias} es el del extracto y no cambia. Escribe el tipo de cambio o el monto
              exacto en {target.otherCurrency}; el otro dato se calcula solo.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="transfer-rate">Tipo de cambio (MXN por USD)</Label>
              <Input
                id="transfer-rate"
                inputMode="decimal"
                autoFocus
                value={rate}
                onChange={(e) => handleRate(e.target.value)}
                placeholder="0.0000"
                className="text-right tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="transfer-counter">Monto en {target.otherCurrency}</Label>
              <Input
                id="transfer-counter"
                inputMode="decimal"
                value={counter}
                onChange={(e) => handleCounter(e.target.value)}
                placeholder="0.00"
                className="text-right tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1 rounded-lg border border-border bg-muted/30 p-3 text-sm" data-testid="transfer-exchange-summary">
            <p>
              <span className="font-medium text-destructive">Sale:</span> {money(source.amount, source.currency)} de {source.alias}
            </p>
            <p>
              <span className="font-medium text-success">Entra:</span> {money(destination.amount, destination.currency)} a {destination.alias}
            </p>
            {valid && kind && (
              <p className="pt-1 text-xs text-muted-foreground">
                {buildTransferDescription({
                  kind, sourceAlias: source.alias, destinationAlias: destination.alias, usdAmount: usd, rate: rateValue,
                })}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={!valid}>Aplicar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
