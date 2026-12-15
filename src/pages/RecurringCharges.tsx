import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Plus, Edit, Trash2, ToggleLeft, ToggleRight, CalendarClock, CreditCard, Building2, Repeat, RefreshCw, CheckCircle2, Ban, RotateCcw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useRecurringCharges, useToggleRecurringChargeStatus, useDeleteRecurringCharge, useSyncScheduledPayments, useSetRecurringChargeStatus, RecurringCharge } from '@/hooks/useRecurringCharges';
import { useBankAccounts } from '@/hooks/useBankAccounts';
import { useContacts } from '@/hooks/useContacts';
import { useCategories } from '@/hooks/useCategories';
import { formatCurrency, Currency } from '@/types';
import { RecurringChargeForm } from '@/components/recurring/RecurringChargeForm';
import { RecurringChargeInstances } from '@/components/recurring/RecurringChargeInstances';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import {
  STATUS_FILTERS,
  STATUS_FILTER_PARAM,
  chargeStatusLabel,
  filterChargesByStatus,
  isChargeEditable,
  parseStatusFilter,
} from '@/lib/recurringChargeStatus';

function ConfirmIconButton({ label, title, description, confirmLabel, onConfirm, children }: {
  label: string;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  children: ReactNode;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon" title={label} aria-label={label}>
          {children}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Volver</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{confirmLabel}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const PERIODICITY_LABELS: Record<string, string> = {
  weekly: 'Semanal',
  biweekly: 'Quincenal',
  monthly: 'Mensual',
  bimonthly: 'Bimestral',
  quarterly: 'Trimestral',
  semiannual: 'Semestral',
  annual: 'Anual',
};

export default function RecurringCharges() {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCharge, setEditingCharge] = useState<RecurringCharge | null>(null);
  const [selectedChargeId, setSelectedChargeId] = useState<string | null>(null);
  const [filterPeriodicity, setFilterPeriodicity] = useState<string | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = parseStatusFilter(searchParams.get(STATUS_FILTER_PARAM));

  const { data: allCharges = [], isLoading } = useRecurringCharges();
  const setStatus = useSetRecurringChargeStatus();
  // Cards and periodicity counts describe active charges only.
  const charges = filterChargesByStatus(allCharges, 'active');
  const chargesInStatus = filterChargesByStatus(allCharges, statusFilter);
  const { data: accounts = [] } = useBankAccounts();
  const { data: contacts = [] } = useContacts();
  const { data: categories = [] } = useCategories();
  const toggleStatus = useToggleRecurringChargeStatus();
  const deleteCharge = useDeleteRecurringCharge();
  const syncPayments = useSyncScheduledPayments();
  const { isAdmin } = useAuth();

  const suppliers = contacts.filter(c => c.type === 'supplier' && c.is_active);
  const expenseCategories = categories.filter(c => c.type === 'expense' && c.is_active);

  const automaticCharges = charges.filter(c => c.is_automatic);
  const manualCharges = charges.filter(c => !c.is_automatic);

  const filteredCharges = filterPeriodicity
    ? chargesInStatus.filter(c => c.periodicity === filterPeriodicity)
    : chargesInStatus;

  const statusFilterLabel = STATUS_FILTERS.find(f => f.value === statusFilter)?.label ?? 'Activos';

  const periodicityStats = {
    monthly: charges.filter(c => c.periodicity === 'monthly').length,
    biweekly: charges.filter(c => c.periodicity === 'biweekly').length,
    quarterly: charges.filter(c => c.periodicity === 'quarterly').length,
    other: charges.filter(c => !['monthly', 'biweekly', 'quarterly'].includes(c.periodicity)).length,
  };

  const handleEdit = (charge: RecurringCharge) => {
    setEditingCharge(charge);
    setIsFormOpen(true);
  };

  const handleFormClose = () => {
    setIsFormOpen(false);
    setEditingCharge(null);
  };

  return (
    <MainLayout title="Cargos Recurrentes" subtitle="Gestiona tus pagos programados y servicios">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <button
          onClick={() => setFilterPeriodicity(filterPeriodicity === 'monthly' ? null : 'monthly')}
          className={cn(
            "text-left transition-all",
            filterPeriodicity === 'monthly' && "ring-2 ring-primary ring-offset-2"
          )}
        >
          <Card className="bg-blue-500/10 border-blue-500/20">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <CalendarClock className="h-8 w-8 text-blue-500" />
                <div>
                  <p className="text-2xl font-bold">{periodicityStats.monthly}</p>
                  <p className="text-sm text-muted-foreground">Mensuales</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </button>

        <button
          onClick={() => setFilterPeriodicity(filterPeriodicity === 'biweekly' ? null : 'biweekly')}
          className={cn(
            "text-left transition-all",
            filterPeriodicity === 'biweekly' && "ring-2 ring-primary ring-offset-2"
          )}
        >
          <Card className="bg-purple-500/10 border-purple-500/20">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Repeat className="h-8 w-8 text-purple-500" />
                <div>
                  <p className="text-2xl font-bold">{periodicityStats.biweekly}</p>
                  <p className="text-sm text-muted-foreground">Quincenales</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </button>

        <button
          onClick={() => setFilterPeriodicity(filterPeriodicity === 'quarterly' ? null : 'quarterly')}
          className={cn(
            "text-left transition-all",
            filterPeriodicity === 'quarterly' && "ring-2 ring-primary ring-offset-2"
          )}
        >
          <Card className="bg-orange-500/10 border-orange-500/20">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Building2 className="h-8 w-8 text-orange-500" />
                <div>
                  <p className="text-2xl font-bold">{periodicityStats.quarterly}</p>
                  <p className="text-sm text-muted-foreground">Trimestrales</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </button>

        <Card className="bg-muted/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <CreditCard className="h-8 w-8 text-muted-foreground" />
              <div>
                <p className="text-2xl font-bold">{automaticCharges.length} / {manualCharges.length}</p>
                <p className="text-sm text-muted-foreground">Domiciliados / Manual</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
        <h2 className="text-lg font-semibold">
          {filterPeriodicity ? `Cargos ${PERIODICITY_LABELS[filterPeriodicity]}es` : statusFilter === 'all' ? 'Todos los Cargos' : `Cargos ${statusFilterLabel}`}
          {filterPeriodicity && (
            <Button variant="ghost" size="sm" onClick={() => setFilterPeriodicity(null)} className="ml-2">
              Limpiar filtro
            </Button>
          )}
        </h2>
        <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => syncPayments.mutate()} disabled={syncPayments.isPending}>
          <RefreshCw className={cn('h-4 w-4 mr-2', syncPayments.isPending && 'animate-spin')} />
          Revisar pagos programados
        </Button>
        <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => setEditingCharge(null)}>
              <Plus className="h-4 w-4 mr-2" />
              Nuevo Cargo Recurrente
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingCharge ? 'Editar Cargo Recurrente' : 'Nuevo Cargo Recurrente'}</DialogTitle>
            </DialogHeader>
            <RecurringChargeForm
              charge={editingCharge}
              accounts={accounts}
              suppliers={suppliers}
              categories={expenseCategories}
              onClose={handleFormClose}
            />
          </DialogContent>
        </Dialog>
        </div>
      </div>

      {/* Status filter */}
      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Filtrar por estatus">
        {STATUS_FILTERS.map((f) => (
          <Button
            key={f.value}
            size="sm"
            variant={statusFilter === f.value ? 'default' : 'outline'}
            aria-pressed={statusFilter === f.value}
            onClick={() =>
              setSearchParams((prev) => {
                const next = new URLSearchParams(prev);
                if (f.value === 'active') next.delete(STATUS_FILTER_PARAM);
                else next.set(STATUS_FILTER_PARAM, f.param);
                return next;
              })
            }
          >
            {f.label} ({filterChargesByStatus(allCharges, f.value).length})
          </Button>
        ))}
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Descripción</TableHead>
                <TableHead>Proveedor</TableHead>
                <TableHead>Cuenta</TableHead>
                <TableHead>Monto</TableHead>
                <TableHead>Periodicidad</TableHead>
                <TableHead>Día Pago</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8">Cargando...</TableCell>
                </TableRow>
              ) : filteredCharges.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    {statusFilter === 'active' ? 'No hay cargos recurrentes activos' : 'No hay cargos con este estatus'}
                  </TableCell>
                </TableRow>
              ) : (
                filteredCharges.map((charge) => (
                  <TableRow key={charge.id} className={!charge.is_active || !isChargeEditable(charge) ? 'opacity-60' : ''}>
                    <TableCell className="font-medium">{charge.description}</TableCell>
                    <TableCell>{charge.contact?.name || '-'}</TableCell>
                    <TableCell>{charge.account?.account_alias || '-'}</TableCell>
                    <TableCell>{formatCurrency(charge.amount, charge.currency as Currency)}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{PERIODICITY_LABELS[charge.periodicity]}</Badge>
                    </TableCell>
                    <TableCell>Día {charge.payment_day}</TableCell>
                    <TableCell>
                      <Badge variant={charge.is_automatic ? 'default' : 'secondary'}>
                        {charge.is_automatic ? 'Domiciliado' : 'Manual'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          charge.status === 'cancelled' ? 'destructive'
                            : charge.status === 'settled' ? 'outline'
                            : charge.is_active ? 'default' : 'secondary'
                        }
                      >
                        {chargeStatusLabel(charge)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setSelectedChargeId(charge.id)}
                          title="Ver pagos"
                        >
                          <CalendarClock className="h-4 w-4" />
                        </Button>
                        {isChargeEditable(charge) ? (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEdit(charge)}
                              title="Editar"
                              aria-label="Editar"
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => toggleStatus.mutate({ id: charge.id, is_active: !charge.is_active })}
                              title={charge.is_active ? 'Pausar' : 'Reanudar'}
                              aria-label={charge.is_active ? 'Pausar' : 'Reanudar'}
                            >
                              {charge.is_active ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
                            </Button>
                            <ConfirmIconButton
                              label="Marcar como liquidado"
                              title="¿Marcar este cargo como liquidado?"
                              description="Se retiran sus pagos que aún no se han pagado y el cargo queda solo para consulta. El historial de pagos se conserva."
                              confirmLabel="Marcar como liquidado"
                              onConfirm={() => setStatus.mutate({ id: charge.id, status: 'settled' })}
                            >
                              <CheckCircle2 className="h-4 w-4 text-green-600" />
                            </ConfirmIconButton>
                            <ConfirmIconButton
                              label="Cancelar cargo"
                              title="¿Cancelar este cargo recurrente?"
                              description="Se retiran sus pagos que aún no se han pagado y el cargo queda solo para consulta. El historial de pagos se conserva."
                              confirmLabel="Cancelar cargo"
                              onConfirm={() => setStatus.mutate({ id: charge.id, status: 'cancelled' })}
                            >
                              <Ban className="h-4 w-4 text-muted-foreground" />
                            </ConfirmIconButton>
                          </>
                        ) : (
                          <ConfirmIconButton
                            label="Reactivar"
                            title="¿Reactivar este cargo?"
                            description="El cargo vuelve a estar activo y sus pagos se programan de nuevo a partir de hoy."
                            confirmLabel="Reactivar"
                            onConfirm={() => setStatus.mutate({ id: charge.id, status: 'active' })}
                          >
                            <RotateCcw className="h-4 w-4" />
                          </ConfirmIconButton>
                        )}
                        {isAdmin && (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" title="Eliminar">
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>¿Eliminar cargo recurrente?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Esta acción eliminará el cargo y todo su historial de pagos. Esta acción no se puede deshacer.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction onClick={() => deleteCharge.mutate(charge.id)}>
                                Eliminar
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Instances Dialog */}
      <Dialog open={!!selectedChargeId} onOpenChange={() => setSelectedChargeId(null)}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Historial de Pagos</DialogTitle>
          </DialogHeader>
          {selectedChargeId && <RecurringChargeInstances chargeId={selectedChargeId} />}
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
