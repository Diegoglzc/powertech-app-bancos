import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Plus, Trash2, AlertCircle, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useCollaborators } from '@/hooks/useCollaborators';
import { useBranches } from '@/hooks/useBranches';

export type PayrollType = 'nomina' | 'aguinaldo' | 'ptu';
export type PaymentScheme = 'semanal' | 'quincenal';

export interface PayrollItem {
  id: string;
  employeeName: string;
  collaboratorId?: string;
  amount: string;
}

interface PayrollBreakdownPanelProps {
  totalAmount: number;
  currency: string;
  payrollType: PayrollType;
  items: PayrollItem[];
  paymentSchemeFilter: PaymentScheme | null;
  branchFilter: string | null;
  onPayrollTypeChange: (type: PayrollType) => void;
  onItemsChange: (items: PayrollItem[]) => void;
  onPaymentSchemeFilterChange: (scheme: PaymentScheme | null) => void;
  onBranchFilterChange: (branch: string | null) => void;
}

const payrollTypeLabels: Record<PayrollType, string> = {
  nomina: 'Nómina',
  aguinaldo: 'Aguinaldo',
  ptu: 'PTU',
};

const formatCurrency = (amount: number, currency: string) => {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: currency,
  }).format(amount);
};

export function PayrollBreakdownPanel({
  totalAmount,
  currency,
  payrollType,
  items,
  paymentSchemeFilter,
  branchFilter,
  onPayrollTypeChange,
  onItemsChange,
  onPaymentSchemeFilterChange,
  onBranchFilterChange,
}: PayrollBreakdownPanelProps) {
  const { data: allCollaborators = [] } = useCollaborators({});
  const { data: branches = [] } = useBranches();

  // Filter collaborators by payment scheme and branch
  const collaborators = useMemo(() => {
    let filtered = allCollaborators;
    if (paymentSchemeFilter) {
      filtered = filtered.filter(c => c.payment_scheme === paymentSchemeFilter);
    }
    if (branchFilter) {
      filtered = filtered.filter(c => c.branch_id === branchFilter);
    }
    return filtered;
  }, [allCollaborators, paymentSchemeFilter, branchFilter]);

  // Get collaborators that haven't been selected yet
  const getAvailableCollaborators = (currentItemId: string) => {
    const selectedIds = items
      .filter(item => item.id !== currentItemId && item.collaboratorId)
      .map(item => item.collaboratorId);
    return collaborators.filter(c => !selectedIds.includes(c.id));
  };

  const addItem = () => {
    const newItem: PayrollItem = {
      id: crypto.randomUUID(),
      employeeName: '',
      collaboratorId: '',
      amount: '',
    };
    onItemsChange([...items, newItem]);
  };

  const removeItem = (id: string) => {
    onItemsChange(items.filter(item => item.id !== id));
  };

  const updateItemCollaborator = (id: string, collaboratorId: string) => {
    const collaborator = collaborators.find(c => c.id === collaboratorId);
    onItemsChange(
      items.map(item =>
        item.id === id 
          ? { ...item, collaboratorId, employeeName: collaborator?.name || '' } 
          : item
      )
    );
  };

  const updateItemAmount = (id: string, amount: string) => {
    onItemsChange(
      items.map(item =>
        item.id === id ? { ...item, amount } : item
      )
    );
  };

  const totalBreakdown = useMemo(() => {
    return items.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
  }, [items]);

  const difference = totalAmount - totalBreakdown;
  const isBalanced = Math.abs(difference) < 0.01;
  const hasValidItems = items.length > 0 && items.every(item => item.collaboratorId && parseFloat(item.amount) > 0);

  return (
    <div className="space-y-4 border border-border rounded-lg p-4 bg-muted/20">
      <div className="flex items-center justify-between">
        <h4 className="font-medium text-sm">Desglose de Pago de Nómina</h4>
        <div className="text-sm text-muted-foreground">
          Total a desglosar: <span className="font-semibold text-foreground">{formatCurrency(totalAmount, currency)}</span>
        </div>
      </div>

      {/* Payroll Type Selection */}
      <div className="flex flex-wrap gap-4">
        <div className="space-y-2">
          <Label>Tipo de Pago</Label>
          <Select value={payrollType} onValueChange={(v) => onPayrollTypeChange(v as PayrollType)}>
            <SelectTrigger className="w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="nomina">Nómina</SelectItem>
              <SelectItem value="aguinaldo">Aguinaldo</SelectItem>
              <SelectItem value="ptu">PTU</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Filtrar por Esquema de Pago</Label>
          <div className="flex items-center gap-4 pt-1">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="filter-semanal"
                checked={paymentSchemeFilter === 'semanal'}
                onCheckedChange={(checked) => 
                  onPaymentSchemeFilterChange(checked ? 'semanal' : null)
                }
              />
              <Label htmlFor="filter-semanal" className="cursor-pointer text-sm font-normal">
                Semanal
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="filter-quincenal"
                checked={paymentSchemeFilter === 'quincenal'}
                onCheckedChange={(checked) => 
                  onPaymentSchemeFilterChange(checked ? 'quincenal' : null)
                }
              />
              <Label htmlFor="filter-quincenal" className="cursor-pointer text-sm font-normal">
                Quincenal
              </Label>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Filtrar por Sucursal</Label>
          <Select 
            value={branchFilter || 'all'} 
            onValueChange={(v) => onBranchFilterChange(v === 'all' ? null : v)}
          >
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Todas las sucursales" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las sucursales</SelectItem>
              {branches.filter(b => b.is_active).map(branch => (
                <SelectItem key={branch.id} value={branch.name}>
                  {branch.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Breakdown Table */}
      <div className="rounded-lg border border-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-[50%]">Colaborador</TableHead>
              <TableHead className="w-[35%]">Monto Depositado</TableHead>
              <TableHead className="w-[15%]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const availableCollaborators = getAvailableCollaborators(item.id);
              const currentCollaborator = collaborators.find(c => c.id === item.collaboratorId);
              
              return (
                <TableRow key={item.id}>
                  <TableCell className="py-2">
                    <Select 
                      value={item.collaboratorId || ''} 
                      onValueChange={(value) => updateItemCollaborator(item.id, value)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar colaborador" />
                      </SelectTrigger>
                      <SelectContent>
                        {currentCollaborator && (
                          <SelectItem key={currentCollaborator.id} value={currentCollaborator.id}>
                            {currentCollaborator.name} ({currentCollaborator.branches?.name || '-'})
                          </SelectItem>
                        )}
                        {availableCollaborators
                          .filter(c => c.id !== item.collaboratorId)
                          .map(collab => (
                            <SelectItem key={collab.id} value={collab.id}>
                              {collab.name} ({collab.branches?.name || '-'})
                            </SelectItem>
                          ))}
                        {availableCollaborators.length === 0 && !currentCollaborator && (
                          <SelectItem value="__empty__" disabled>
                            No hay colaboradores disponibles
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="py-2">
                    <div className="flex items-center gap-1">
                      <span className="text-muted-foreground text-sm">$</span>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={item.amount}
                        onChange={(e) => updateItemAmount(item.id, e.target.value)}
                        className="input-focus"
                      />
                      <span className="text-muted-foreground text-sm">{currency}</span>
                    </div>
                  </TableCell>
                  <TableCell className="py-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => removeItem(item.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
            {items.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="text-center py-6 text-muted-foreground">
                  No hay colaboradores agregados. Haz clic en "Agregar Colaborador" para comenzar.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Add Collaborator Button */}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={addItem}
        className="w-full"
        disabled={collaborators.length === 0}
      >
        <Plus className="h-4 w-4 mr-2" />
        Agregar Colaborador
      </Button>

      {collaborators.length === 0 && (
        <p className="text-xs text-muted-foreground flex items-center gap-1">
          <AlertCircle className="h-3 w-3" />
          No hay colaboradores registrados. Agrega colaboradores en el catálogo primero.
        </p>
      )}

      {/* Summary */}
      <div className={cn(
        "rounded-lg p-3 flex items-center justify-between",
        isBalanced ? "bg-success/10 border border-success/30" : "bg-destructive/10 border border-destructive/30"
      )}>
        <div className="flex items-center gap-2">
          {isBalanced ? (
            <Check className="h-4 w-4 text-success" />
          ) : (
            <AlertCircle className="h-4 w-4 text-destructive" />
          )}
          <span className="text-sm font-medium">
            Total desglosado: {formatCurrency(totalBreakdown, currency)}
          </span>
        </div>
        <div className="text-sm">
          {isBalanced ? (
            <span className="text-success font-medium">✓ Desglose completo</span>
          ) : difference > 0 ? (
            <span className="text-destructive font-medium">
              Falta desglosar: {formatCurrency(difference, currency)}
            </span>
          ) : (
            <span className="text-destructive font-medium">
              Excede por: {formatCurrency(Math.abs(difference), currency)}
            </span>
          )}
        </div>
      </div>

      {!hasValidItems && items.length > 0 && (
        <p className="text-xs text-muted-foreground flex items-center gap-1">
          <AlertCircle className="h-3 w-3" />
          Todos los colaboradores deben estar seleccionados y tener monto válido
        </p>
      )}
    </div>
  );
}

export { payrollTypeLabels };
