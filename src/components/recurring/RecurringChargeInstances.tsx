import { useState } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Check, X, Edit, AlertCircle, Loader2 } from 'lucide-react';
import { useRecurringChargeInstances, useUpdateChargeInstance, RecurringChargeInstance } from '@/hooks/useRecurringCharges';
import { useCreateMovement } from '@/hooks/useMovements';
import { useBankAccounts } from '@/hooks/useBankAccounts';
import { formatCurrency, Currency, formatDate } from '@/types';
import { toast } from 'sonner';
import { format } from 'date-fns';

interface RecurringChargeInstancesProps {
  chargeId: string;
}

const STATUS_CONFIG: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  pending: { label: 'Pendiente', variant: 'outline' },
  paid: { label: 'Pagado', variant: 'default' },
  skipped: { label: 'Omitido', variant: 'secondary' },
  overdue: { label: 'Vencido', variant: 'destructive' },
};

// Helper to get local date string in YYYY-MM-DD format
const getLocalDateString = (date: Date = new Date()): string => {
  return format(date, 'yyyy-MM-dd');
};

export function RecurringChargeInstances({ chargeId }: RecurringChargeInstancesProps) {
  const { data: instances = [], isLoading } = useRecurringChargeInstances(chargeId);
  const { data: bankAccounts = [] } = useBankAccounts();
  const updateInstance = useUpdateChargeInstance();
  const createMovement = useCreateMovement();
  const [editingInstance, setEditingInstance] = useState<RecurringChargeInstance | null>(null);
  const [actualAmount, setActualAmount] = useState<number>(0);
  const [actualDate, setActualDate] = useState<string>('');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [processingInstance, setProcessingInstance] = useState<string | null>(null);

  const activeAccounts = bankAccounts.filter(acc => acc.is_active);

  const handleMarkAsPaid = async (instance: RecurringChargeInstance, amount?: number, paymentDate?: string, accountId?: string) => {
    const charge = instance.recurring_charge;
    if (!charge) {
      toast.error('No se encontró la información del cargo recurrente');
      return;
    }

    const paidAmount = amount || instance.expected_amount;
    const paidDate = paymentDate || getLocalDateString();
    const paymentAccountId = accountId || charge.account_id;
    
    if (!paymentAccountId) {
      toast.error('No se encontró la cuenta de pago');
      return;
    }
    
    setProcessingInstance(instance.id);

    try {
      // 1. Create the bank movement FIRST
      // Use the charge description as the movement description (without generated reference)
      const movement = await createMovement.mutateAsync({
        account_id: paymentAccountId,
        category_id: charge.category_id || undefined,
        contact_id: charge.contact_id,
        type: 'expense',
        amount: paidAmount,
        movement_date: paidDate,
        description: charge.description,
        reference: null,
      });

      // Validate movement was created successfully
      if (!movement || !movement.id) {
        throw new Error('El movimiento no se creó correctamente');
      }

      // 2. Update the instance with the movement_id ONLY after movement is confirmed
      await updateInstance.mutateAsync({
        id: instance.id,
        status: 'paid',
        actual_amount: paidAmount,
        paid_date: paidDate,
        movement_id: movement.id,
      });

      toast.success('Pago registrado y movimiento creado');
    } catch (error: any) {
      console.error('Error al procesar el pago:', error);
      toast.error(error?.message || 'Error al procesar el pago');
    } finally {
      setProcessingInstance(null);
      setEditingInstance(null);
    }
  };

  const handleMarkAsSkipped = async (instance: RecurringChargeInstance) => {
    await updateInstance.mutateAsync({
      id: instance.id,
      status: 'skipped',
    });
  };

  const openEditDialog = (instance: RecurringChargeInstance) => {
    const charge = instance.recurring_charge;
    setActualAmount(instance.expected_amount);
    setActualDate(getLocalDateString());
    setSelectedAccountId(charge?.account_id || '');
    setEditingInstance(instance);
  };

  if (isLoading) {
    return <div className="text-center py-8">Cargando...</div>;
  }

  const charge = instances[0]?.recurring_charge;
  const currency = (charge?.currency || 'MXN') as Currency;
  // Settled or cancelled charges are for consultation only.
  const readOnly = !!charge && charge.status !== 'active';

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
                  {!readOnly && (instance.status === 'pending' || instance.status === 'overdue') && (
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleMarkAsPaid(instance)}
                        title="Marcar como pagado"
                        disabled={processingInstance === instance.id}
                      >
                        {processingInstance === instance.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4 text-green-600" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditDialog(instance)}
                        title="Pagar con monto diferente"
                        disabled={processingInstance === instance.id}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleMarkAsSkipped(instance)}
                        title="Omitir pago"
                        disabled={processingInstance === instance.id}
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

      {/* Edit Payment Dialog */}
      <Dialog open={!!editingInstance} onOpenChange={() => setEditingInstance(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar Pago</DialogTitle>
            <DialogDescription>
              Ingresa el monto real pagado y la fecha de pago
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center gap-2 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
              <AlertCircle className="h-5 w-5 text-yellow-600" />
              <span className="text-sm">
                Monto esperado: {formatCurrency(editingInstance?.expected_amount || 0, currency)}
              </span>
            </div>
            <div className="space-y-2">
              <Label htmlFor="actualAmount">Monto real pagado</Label>
              <Input
                id="actualAmount"
                type="number"
                step="0.01"
                value={actualAmount}
                onChange={(e) => setActualAmount(parseFloat(e.target.value) || 0)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="actualDate">Fecha real de pago</Label>
              <Input
                id="actualDate"
                type="date"
                value={actualDate}
                onChange={(e) => setActualDate(e.target.value)}
              />
            </div>
            {/* Show account selector only for non-automatic charges */}
            {editingInstance?.recurring_charge && !editingInstance.recurring_charge.is_automatic && (
              <div className="space-y-2">
                <Label htmlFor="paymentAccount">Cuenta de pago</Label>
                <Select value={selectedAccountId} onValueChange={setSelectedAccountId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona una cuenta" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeAccounts.map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.account_alias} ({account.currency})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditingInstance(null)}>
                Cancelar
              </Button>
              <Button
                onClick={() => editingInstance && handleMarkAsPaid(editingInstance, actualAmount, actualDate, selectedAccountId)}
                disabled={!!processingInstance}
              >
                {processingInstance ? 'Procesando...' : 'Confirmar Pago'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
