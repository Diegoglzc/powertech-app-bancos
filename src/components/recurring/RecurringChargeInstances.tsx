import { useState } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Check, X, Edit, AlertCircle } from 'lucide-react';
import { useRecurringChargeInstances, useUpdateChargeInstance, RecurringChargeInstance } from '@/hooks/useRecurringCharges';
import { formatCurrency, Currency, formatDate } from '@/types';

interface RecurringChargeInstancesProps {
  chargeId: string;
}

const STATUS_CONFIG: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  pending: { label: 'Pendiente', variant: 'outline' },
  paid: { label: 'Pagado', variant: 'default' },
  skipped: { label: 'Omitido', variant: 'secondary' },
  overdue: { label: 'Vencido', variant: 'destructive' },
};

export function RecurringChargeInstances({ chargeId }: RecurringChargeInstancesProps) {
  const { data: instances = [], isLoading } = useRecurringChargeInstances(chargeId);
  const updateInstance = useUpdateChargeInstance();
  const [editingInstance, setEditingInstance] = useState<RecurringChargeInstance | null>(null);
  const [actualAmount, setActualAmount] = useState<number>(0);

  const handleMarkAsPaid = async (instance: RecurringChargeInstance, amount?: number) => {
    await updateInstance.mutateAsync({
      id: instance.id,
      status: 'paid',
      actual_amount: amount || instance.expected_amount,
      paid_date: new Date().toISOString().split('T')[0],
    });
    setEditingInstance(null);
  };

  const handleMarkAsSkipped = async (instance: RecurringChargeInstance) => {
    await updateInstance.mutateAsync({
      id: instance.id,
      status: 'skipped',
    });
  };

  const openEditDialog = (instance: RecurringChargeInstance) => {
    setActualAmount(instance.expected_amount);
    setEditingInstance(instance);
  };

  if (isLoading) {
    return <div className="text-center py-8">Cargando...</div>;
  }

  const charge = instances[0]?.recurring_charge;
  const currency = (charge?.currency || 'MXN') as Currency;

  return (
    <div>
      {charge && (
        <div className="mb-4 p-4 bg-muted rounded-lg">
          <h3 className="font-semibold">{charge.description}</h3>
          <p className="text-sm text-muted-foreground">
            {charge.contact?.name} • {charge.account?.account_alias} • {formatCurrency(charge.amount, currency)}
          </p>
        </div>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Fecha Vencimiento</TableHead>
            <TableHead>Monto Esperado</TableHead>
            <TableHead>Monto Pagado</TableHead>
            <TableHead>Fecha Pago</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="text-right">Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {instances.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                No hay pagos programados
              </TableCell>
            </TableRow>
          ) : (
            instances.map((instance) => (
              <TableRow key={instance.id}>
                <TableCell>{formatDate(new Date(instance.due_date))}</TableCell>
                <TableCell>{formatCurrency(instance.expected_amount, currency)}</TableCell>
                <TableCell>
                  {instance.actual_amount ? formatCurrency(instance.actual_amount, currency) : '-'}
                </TableCell>
                <TableCell>
                  {instance.paid_date ? formatDate(new Date(instance.paid_date)) : '-'}
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS_CONFIG[instance.status].variant}>
                    {STATUS_CONFIG[instance.status].label}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  {(instance.status === 'pending' || instance.status === 'overdue') && (
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleMarkAsPaid(instance)}
                        title="Marcar como pagado"
                      >
                        <Check className="h-4 w-4 text-green-600" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditDialog(instance)}
                        title="Pagar con monto diferente"
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleMarkAsSkipped(instance)}
                        title="Omitir pago"
                      >
                        <X className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      {/* Edit Amount Dialog */}
      <Dialog open={!!editingInstance} onOpenChange={() => setEditingInstance(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar Pago con Monto Diferente</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center gap-2 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
              <AlertCircle className="h-5 w-5 text-yellow-600" />
              <span className="text-sm">
                Monto esperado: {formatCurrency(editingInstance?.expected_amount || 0, currency)}
              </span>
            </div>
            <div>
              <label className="text-sm font-medium">Monto real pagado</label>
              <Input
                type="number"
                step="0.01"
                value={actualAmount}
                onChange={(e) => setActualAmount(parseFloat(e.target.value) || 0)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditingInstance(null)}>
                Cancelar
              </Button>
              <Button
                onClick={() => editingInstance && handleMarkAsPaid(editingInstance, actualAmount)}
                disabled={updateInstance.isPending}
              >
                Confirmar Pago
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
