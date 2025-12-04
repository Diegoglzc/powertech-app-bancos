import { useState } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { X, Calendar, ArrowDownLeft, ArrowUpRight, Clock, CheckCircle2, AlertCircle, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/types';
import type { CashFlowEntry } from '@/hooks/useCashFlowEntries';
import type { RecurringChargeInstance } from '@/hooks/useRecurringCharges';

interface CashFlowDetailPanelProps {
  isOpen: boolean;
  onClose: () => void;
  periodLabel: string;
  startDate: Date;
  endDate: Date;
  entries: CashFlowEntry[];
  recurringInstances: RecurringChargeInstance[];
  accounts: { id: string; account_alias: string; currency: string }[];
  onConfirmEntry: (entryId: string, accountId: string, amount: number, date: string) => void;
  onEditEntry: (entryId: string, data: { amount: number; scheduled_date: string }) => void;
  onDeleteEntry: (entryId: string) => void;
  onConfirmRecurring: (instanceId: string, accountId: string, amount: number, date: string) => void;
}

type CombinedItem = {
  id: string;
  type: 'cashflow' | 'recurring';
  date: string;
  category: string;
  description: string;
  amount: number;
  currency: string;
  movementType: 'income' | 'expense';
  status: 'pending' | 'overdue' | 'executed' | 'paid' | 'skipped';
  accountId?: string;
  isAutomatic?: boolean;
  originalEntry?: CashFlowEntry;
  originalInstance?: RecurringChargeInstance;
};

export function CashFlowDetailPanel({
  isOpen,
  onClose,
  periodLabel,
  startDate,
  endDate,
  entries,
  recurringInstances,
  accounts,
  onConfirmEntry,
  onEditEntry,
  onDeleteEntry,
  onConfirmRecurring,
}: CashFlowDetailPanelProps) {
  const [confirmDialog, setConfirmDialog] = useState<CombinedItem | null>(null);
  const [editDialog, setEditDialog] = useState<CombinedItem | null>(null);
  const [deleteDialog, setDeleteDialog] = useState<CombinedItem | null>(null);
  
  const [confirmAmount, setConfirmAmount] = useState('');
  const [confirmDate, setConfirmDate] = useState('');
  const [confirmAccount, setConfirmAccount] = useState('');
  
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');

  // Combine and sort all items
  const combinedItems: CombinedItem[] = [
    ...entries
      .filter(e => e.type !== 'transfer')
      .map(e => ({
        id: e.id,
        type: 'cashflow' as const,
        date: e.scheduled_date,
        category: e.category?.name || 'Sin categoría',
        description: e.description || '',
        amount: e.amount,
        currency: e.account?.currency || 'MXN',
        movementType: e.type as 'income' | 'expense',
        status: e.is_executed ? 'executed' as const : 
          new Date(e.scheduled_date) < new Date() ? 'overdue' as const : 'pending' as const,
        accountId: e.account_id,
        originalEntry: e,
      })),
    ...recurringInstances.map(i => ({
      id: i.id,
      type: 'recurring' as const,
      date: i.due_date,
      category: i.recurring_charge?.category?.name || 'Sin categoría',
      description: i.recurring_charge?.description || '',
      amount: i.actual_amount || i.expected_amount,
      currency: i.recurring_charge?.currency || 'MXN',
      movementType: 'expense' as const,
      status: i.status as 'pending' | 'overdue' | 'paid' | 'skipped',
      accountId: i.recurring_charge?.account_id,
      isAutomatic: i.recurring_charge?.is_automatic,
      originalInstance: i,
    })),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const getStatusBadge = (item: CombinedItem) => {
    switch (item.status) {
      case 'executed':
      case 'paid':
        return (
          <Badge variant="outline" className="bg-success/10 text-success border-success/30">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Confirmado
          </Badge>
        );
      case 'overdue':
        return (
          <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30">
            <AlertCircle className="h-3 w-3 mr-1" />
            Vencido
          </Badge>
        );
      case 'skipped':
        return (
          <Badge variant="outline" className="bg-muted text-muted-foreground">
            Omitido
          </Badge>
        );
      default:
        const isUpcoming = new Date(item.date) <= new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        return (
          <Badge variant="outline" className={cn(
            isUpcoming 
              ? "bg-warning/10 text-warning border-warning/30" 
              : "bg-muted text-muted-foreground"
          )}>
            <Clock className="h-3 w-3 mr-1" />
            {isUpcoming ? 'Próximo' : 'Pendiente'}
          </Badge>
        );
    }
  };

  const openConfirmDialog = (item: CombinedItem) => {
    setConfirmDialog(item);
    setConfirmAmount(item.amount.toString());
    setConfirmDate(format(new Date(), 'yyyy-MM-dd'));
    setConfirmAccount(item.accountId || '');
  };

  const openEditDialog = (item: CombinedItem) => {
    setEditDialog(item);
    setEditAmount(item.amount.toString());
    setEditDate(item.date);
  };

  const handleConfirm = () => {
    if (!confirmDialog || !confirmAccount || !confirmAmount || !confirmDate) return;
    
    if (confirmDialog.type === 'cashflow') {
      onConfirmEntry(confirmDialog.id, confirmAccount, parseFloat(confirmAmount), confirmDate);
    } else {
      onConfirmRecurring(confirmDialog.id, confirmAccount, parseFloat(confirmAmount), confirmDate);
    }
    
    setConfirmDialog(null);
  };

  const handleEdit = () => {
    if (!editDialog || !editAmount || !editDate) return;
    
    if (editDialog.type === 'cashflow') {
      onEditEntry(editDialog.id, {
        amount: parseFloat(editAmount),
        scheduled_date: editDate,
      });
    }
    
    setEditDialog(null);
  };

  const handleDelete = () => {
    if (!deleteDialog) return;
    
    if (deleteDialog.type === 'cashflow') {
      onDeleteEntry(deleteDialog.id);
    }
    
    setDeleteDialog(null);
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-y-0 right-0 w-full max-w-xl bg-background border-l border-border shadow-xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div>
            <h2 className="text-lg font-semibold">Detalle del Período</h2>
            <p className="text-sm text-muted-foreground">{periodLabel}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {combinedItems.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Calendar className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>No hay movimientos para este período</p>
            </div>
          ) : (
            combinedItems.map(item => (
              <div
                key={`${item.type}-${item.id}`}
                className={cn(
                  "p-4 rounded-lg border",
                  item.status === 'executed' || item.status === 'paid'
                    ? "bg-muted/30 border-border"
                    : "bg-card border-border hover:border-primary/30 transition-colors"
                )}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">
                        {format(new Date(item.date), 'dd/MM/yyyy', { locale: es })}
                      </span>
                    </div>
                    
                    <div className="flex items-center gap-2 mb-2">
                      <Badge variant="outline" className={cn(
                        "gap-1",
                        item.movementType === 'income' ? "bg-success/10 text-success border-success/30" : "bg-destructive/10 text-destructive border-destructive/30"
                      )}>
                        {item.movementType === 'income' ? (
                          <ArrowDownLeft className="h-3 w-3" />
                        ) : (
                          <ArrowUpRight className="h-3 w-3" />
                        )}
                        {item.movementType === 'income' ? 'Ingreso' : 'Egreso'}
                      </Badge>
                      <span className="text-sm font-medium">{item.category}</span>
                    </div>
                    
                    <p className="text-sm text-muted-foreground truncate">{item.description}</p>
                    
                    <div className="flex items-center gap-3 mt-2">
                      <Badge variant="secondary">{item.currency}</Badge>
                      <span className={cn(
                        "font-semibold",
                        item.movementType === 'income' ? "text-success" : "text-destructive"
                      )}>
                        {item.movementType === 'income' ? '+' : '-'}
                        {formatCurrency(item.amount, item.currency as 'MXN' | 'USD' | 'EUR')}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    {getStatusBadge(item)}
                    
                    {item.status !== 'executed' && item.status !== 'paid' && item.status !== 'skipped' && (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="default"
                          size="sm"
                          onClick={() => openConfirmDialog(item)}
                        >
                          Confirmar
                        </Button>
                        {item.type === 'cashflow' && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => openEditDialog(item)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => setDeleteDialog(item)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Confirm Dialog */}
      <Dialog open={!!confirmDialog} onOpenChange={() => setConfirmDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar Movimiento</DialogTitle>
            <DialogDescription>
              Registra los datos reales del movimiento
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Monto real</Label>
              <Input
                type="number"
                step="0.01"
                value={confirmAmount}
                onChange={(e) => setConfirmAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Fecha real</Label>
              <Input
                type="date"
                value={confirmDate}
                onChange={(e) => setConfirmDate(e.target.value)}
              />
            </div>
            {confirmDialog?.type === 'recurring' && !confirmDialog?.isAutomatic && (
              <div className="space-y-2">
                <Label>Cuenta de pago</Label>
                <Select value={confirmAccount} onValueChange={setConfirmAccount}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar cuenta" />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map(acc => (
                      <SelectItem key={acc.id} value={acc.id}>
                        {acc.account_alias} ({acc.currency})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {confirmDialog?.type === 'cashflow' && (
              <div className="space-y-2">
                <Label>Cuenta</Label>
                <Select value={confirmAccount} onValueChange={setConfirmAccount}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar cuenta" />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map(acc => (
                      <SelectItem key={acc.id} value={acc.id}>
                        {acc.account_alias} ({acc.currency})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDialog(null)}>
              Cancelar
            </Button>
            <Button onClick={handleConfirm}>
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!editDialog} onOpenChange={() => setEditDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Proyección</DialogTitle>
            <DialogDescription>
              Modifica los datos de la proyección
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Monto</Label>
              <Input
                type="number"
                step="0.01"
                value={editAmount}
                onChange={(e) => setEditAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Fecha programada</Label>
              <Input
                type="date"
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialog(null)}>
              Cancelar
            </Button>
            <Button onClick={handleEdit}>
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <AlertDialog open={!!deleteDialog} onOpenChange={() => setDeleteDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar proyección?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. Se eliminará permanentemente esta proyección.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Overlay */}
      <div 
        className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40"
        onClick={onClose}
      />
    </>
  );
}
