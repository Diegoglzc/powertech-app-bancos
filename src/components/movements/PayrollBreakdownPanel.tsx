import { useState, useMemo, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Plus, Trash2, AlertCircle, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePayrollEmployees } from '@/hooks/usePayrollEmployees';

export type PayrollType = 'nomina' | 'aguinaldo' | 'ptu';

export interface PayrollItem {
  id: string;
  employeeName: string;
  amount: string;
}

interface PayrollBreakdownPanelProps {
  totalAmount: number;
  currency: string;
  payrollType: PayrollType;
  items: PayrollItem[];
  onPayrollTypeChange: (type: PayrollType) => void;
  onItemsChange: (items: PayrollItem[]) => void;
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

interface AutocompleteInputProps {
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
  placeholder?: string;
}

function AutocompleteInput({ value, onChange, suggestions, placeholder }: AutocompleteInputProps) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [filteredSuggestions, setFilteredSuggestions] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value.trim()) {
      const filtered = suggestions.filter(s => 
        s.toLowerCase().includes(value.toLowerCase()) && 
        s.toLowerCase() !== value.toLowerCase()
      );
      setFilteredSuggestions(filtered.slice(0, 5));
    } else {
      setFilteredSuggestions([]);
    }
  }, [value, suggestions]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={wrapperRef} className="relative">
      <Input
        ref={inputRef}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setShowSuggestions(true)}
        className="input-focus"
      />
      {showSuggestions && filteredSuggestions.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-md shadow-lg max-h-40 overflow-auto">
          {filteredSuggestions.map((suggestion, index) => (
            <button
              key={index}
              type="button"
              className="w-full px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground"
              onClick={() => {
                onChange(suggestion);
                setShowSuggestions(false);
              }}
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function PayrollBreakdownPanel({
  totalAmount,
  currency,
  payrollType,
  items,
  onPayrollTypeChange,
  onItemsChange,
}: PayrollBreakdownPanelProps) {
  const { data: employees = [] } = usePayrollEmployees();
  const employeeNames = useMemo(() => employees.map(e => e.name), [employees]);

  const addItem = () => {
    const newItem: PayrollItem = {
      id: crypto.randomUUID(),
      employeeName: '',
      amount: '',
    };
    onItemsChange([...items, newItem]);
  };

  const removeItem = (id: string) => {
    onItemsChange(items.filter(item => item.id !== id));
  };

  const updateItem = (id: string, field: keyof Omit<PayrollItem, 'id'>, value: string) => {
    onItemsChange(
      items.map(item =>
        item.id === id ? { ...item, [field]: value } : item
      )
    );
  };

  const totalBreakdown = useMemo(() => {
    return items.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
  }, [items]);

  const difference = totalAmount - totalBreakdown;
  const isBalanced = Math.abs(difference) < 0.01;
  const hasValidItems = items.length > 0 && items.every(item => item.employeeName.trim() && parseFloat(item.amount) > 0);

  return (
    <div className="space-y-4 border border-border rounded-lg p-4 bg-muted/20">
      <div className="flex items-center justify-between">
        <h4 className="font-medium text-sm">Desglose de Pago de Nómina</h4>
        <div className="text-sm text-muted-foreground">
          Total a desglosar: <span className="font-semibold text-foreground">{formatCurrency(totalAmount, currency)}</span>
        </div>
      </div>

      {/* Payroll Type Selection */}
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

      {/* Breakdown Table */}
      <div className="rounded-lg border border-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-[50%]">Nombre de Colaborador</TableHead>
              <TableHead className="w-[35%]">Monto Depositado</TableHead>
              <TableHead className="w-[15%]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="py-2">
                  <AutocompleteInput
                    placeholder="Nombre del empleado"
                    value={item.employeeName}
                    onChange={(value) => updateItem(item.id, 'employeeName', value)}
                    suggestions={employeeNames}
                  />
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
                      onChange={(e) => updateItem(item.id, 'amount', e.target.value)}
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
            ))}
            {items.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="text-center py-6 text-muted-foreground">
                  No hay empleados agregados. Haz clic en "Agregar Empleado" para comenzar.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Add Employee Button */}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={addItem}
        className="w-full"
      >
        <Plus className="h-4 w-4 mr-2" />
        Agregar Empleado
      </Button>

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
          Todos los empleados deben tener nombre y monto válido
        </p>
      )}
    </div>
  );
}

export { payrollTypeLabels };
