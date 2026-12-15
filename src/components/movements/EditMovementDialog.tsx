import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useUpdateMovement, type MovementWithRelations } from '@/hooks/useMovements';

interface EditMovementDialogProps {
  movement: MovementWithRelations | null;
  onClose: () => void;
}

export function EditMovementDialog({ movement, onClose }: EditMovementDialogProps) {
  const updateMovement = useUpdateMovement();
  const [date, setDate] = useState(movement?.movement_date ?? '');
  const [amount, setAmount] = useState(movement ? String(movement.amount) : '');
  const [description, setDescription] = useState(movement?.description ?? '');
  const [reference, setReference] = useState(movement?.reference ?? '');

  const parsedAmount = parseFloat(amount);
  const isValid = !!date && Number.isFinite(parsedAmount) && parsedAmount > 0;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!movement || !isValid) return;

    updateMovement.mutate(
      {
        id: movement.id,
        movement_date: date,
        amount: parsedAmount,
        description: description.trim() || null,
        reference: reference.trim() || null,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open={!!movement} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar movimiento</DialogTitle>
          <DialogDescription>
            {movement?.account?.account_alias} · {movement?.type === 'income' ? 'Ingreso' : 'Egreso'}
            {movement?.category?.name ? ` · ${movement.category.name}` : ''}. El saldo de la cuenta se ajusta
            automáticamente si cambias el monto.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-movement-date">Fecha</Label>
              <Input
                id="edit-movement-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-movement-amount">Monto</Label>
              <Input
                id="edit-movement-amount"
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-movement-description">Descripción</Label>
            <Textarea
              id="edit-movement-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-movement-reference">Referencia</Label>
            <Input
              id="edit-movement-reference"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!isValid || updateMovement.isPending}>
              {updateMovement.isPending ? 'Guardando...' : 'Guardar cambios'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
