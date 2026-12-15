import { useState, useMemo, useEffect } from 'react';
import { format, startOfWeek, endOfWeek, addWeeks, subWeeks, startOfMonth, endOfMonth, addMonths, subMonths, startOfQuarter, endOfQuarter, addQuarters, subQuarters, getWeek, getQuarter } from 'date-fns';
import { es } from 'date-fns/locale';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import { StatCard } from '@/components/dashboard/StatCard';
import { CashFlowCalendarGrid } from '@/components/cashflow/CashFlowCalendarGrid';
import { CashFlowDetailPanel } from '@/components/cashflow/CashFlowDetailPanel';
import { 
  Plus, 
  Download,
  Calendar,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCurrency, MovementType, CURRENCIES } from '@/types';
import { toast } from 'sonner';
import { useCashFlowEntries, useCreateCashFlowEntry, useUpdateCashFlowEntry, useDeleteCashFlowEntry, useExecuteCashFlowEntry } from '@/hooks/useCashFlowEntries';
import { useRecurringChargeInstances, useUpdateChargeInstance } from '@/hooks/useRecurringCharges';
import { generateCashFlowReport, ExchangeRateInfo } from '@/utils/generateCashFlowReport';
import { useCategories } from '@/hooks/useCategories';
import { useBankAccounts } from '@/hooks/useBankAccounts';
import { useContacts } from '@/hooks/useContacts';
import { useCreateMovement, useMovements } from '@/hooks/useMovements';
import { useExchangeRate } from '@/hooks/useExchangeRate';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useCompanySettings } from '@/hooks/useCompanySettings';

const YEARS = Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - 5 + i);
const DEFAULT_LOGO_PATH = '/lovable-uploads/e5453cd0-d0ec-4ff0-acaa-e9fb2a3de0e9.png';

export default function CashFlow() {
  const { settings: companySettings } = useCompanySettings();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [viewPeriod, setViewPeriod] = useState<'week' | 'month' | 'quarter'>('week');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedCurrency, setSelectedCurrency] = useState<'MXN' | 'USD'>('MXN');
  const [isExporting, setIsExporting] = useState(false);
  const [logoBase64, setLogoBase64] = useState<string | undefined>(undefined);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exportCurrency, setExportCurrency] = useState<'MXN' | 'USD' | 'COMBINED'>('MXN');
  
  // Detail panel state
  const [detailPanelOpen, setDetailPanelOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<{ key: string; startDate: Date; endDate: Date } | null>(null);
  
  const [formData, setFormData] = useState({
    date: '',
    categoryId: '',
    contactId: '',
    accountId: '',
    movementType: 'expense' as MovementType,
    amount: '',
    description: '',
  });

  // Data fetching
  const { data: categories = [] } = useCategories();
  const { data: accounts = [] } = useBankAccounts();
  const { data: contacts = [] } = useContacts();
  
  // Calculate date range for data fetching
  const dateRange = useMemo(() => {
    const year = selectedYear;
    return {
      start: `${year}-01-01`,
      end: `${year}-12-31`,
    };
  }, [selectedYear]);
  
  const { data: cashFlowEntries = [] } = useCashFlowEntries(dateRange.start, dateRange.end);
  const { data: recurringInstances = [] } = useRecurringChargeInstances();
  const { data: bankMovements = [] } = useMovements({ startDate: dateRange.start, endDate: dateRange.end });
  const { data: exchangeRateData, isLoading: isLoadingExchangeRate } = useExchangeRate();
  
  // Mutations
  const createEntry = useCreateCashFlowEntry();
  const updateEntry = useUpdateCashFlowEntry();
  const deleteEntry = useDeleteCashFlowEntry();
  const executeEntry = useExecuteCashFlowEntry();
  const createMovement = useCreateMovement();
  const updateChargeInstance = useUpdateChargeInstance();

  // Filter data by selected currency
  const filteredEntries = useMemo(() => {
    return cashFlowEntries.filter(e => e.account?.currency === selectedCurrency);
  }, [cashFlowEntries, selectedCurrency]);

  const filteredInstances = useMemo(() => {
    return recurringInstances.filter(i => i.recurring_charge?.currency === selectedCurrency);
  }, [recurringInstances, selectedCurrency]);

  // Calculate current period date range
  const currentPeriodRange = useMemo(() => {
    let rangeStart: Date;
    let rangeEnd: Date;
    
    if (viewPeriod === 'week') {
      rangeStart = startOfWeek(currentDate, { weekStartsOn: 1 });
      rangeEnd = endOfWeek(currentDate, { weekStartsOn: 1 });
    } else if (viewPeriod === 'month') {
      rangeStart = startOfMonth(currentDate);
      rangeEnd = endOfMonth(currentDate);
    } else {
      rangeStart = startOfQuarter(currentDate);
      rangeEnd = endOfQuarter(currentDate);
    }
    
    return {
      start: format(rangeStart, 'yyyy-MM-dd'),
      end: format(rangeEnd, 'yyyy-MM-dd'),
    };
  }, [viewPeriod, currentDate]);

  // Calculate totals based on current period
  const totals = useMemo(() => {
    const totalBalance = accounts
      .filter(a => a.currency === selectedCurrency && a.account_type !== 'credit' && a.is_active)
      .reduce((sum, a) => sum + a.current_balance, 0);

    // Filter entries by current period
    const periodEntries = filteredEntries.filter(
      e => e.scheduled_date >= currentPeriodRange.start && e.scheduled_date <= currentPeriodRange.end
    );
    
    // Filter recurring instances by current period
    const periodInstances = filteredInstances.filter(
      i => i.due_date >= currentPeriodRange.start && i.due_date <= currentPeriodRange.end
    );

    const projectedIncome = periodEntries
      .filter(e => e.type === 'income' && !e.is_executed)
      .reduce((sum, e) => sum + e.amount, 0);

    const projectedExpense = periodEntries
      .filter(e => e.type === 'expense' && !e.is_executed)
      .reduce((sum, e) => sum + e.amount, 0) +
      periodInstances
        .filter(i => i.status === 'pending' || i.status === 'overdue')
        .reduce((sum, i) => sum + (i.expected_amount || 0), 0);

    return {
      balance: totalBalance,
      projectedIncome,
      projectedExpense,
      projectedBalance: totalBalance + projectedIncome - projectedExpense,
    };
  }, [accounts, filteredEntries, filteredInstances, selectedCurrency, currentPeriodRange]);

  // Navigation handlers
  const handleNavigate = (direction: 'prev' | 'next') => {
    if (viewPeriod === 'week') {
      setCurrentDate(direction === 'next' ? addWeeks(currentDate, 1) : subWeeks(currentDate, 1));
    } else if (viewPeriod === 'month') {
      setCurrentDate(direction === 'next' ? addMonths(currentDate, 1) : subMonths(currentDate, 1));
    } else {
      setCurrentDate(direction === 'next' ? addQuarters(currentDate, 1) : subQuarters(currentDate, 1));
    }
  };

  const handleGoToToday = () => {
    const today = new Date();
    setCurrentDate(today);
    setSelectedYear(today.getFullYear());
  };

  // Load logo for PDF export (use custom or default)
  useEffect(() => {
    const loadLogo = async () => {
      try {
        const logoPath = companySettings?.logo_url || DEFAULT_LOGO_PATH;
        const response = await fetch(logoPath);
        const blob = await response.blob();
        const reader = new FileReader();
        reader.onloadend = () => {
          setLogoBase64(reader.result as string);
        };
        reader.readAsDataURL(blob);
      } catch (error) {
        console.error('Error loading logo:', error);
      }
    };
    loadLogo();
  }, [companySettings?.logo_url]);

  // Export PDF handler
  const handleExportPDF = async () => {
    setIsExporting(true);
    setExportDialogOpen(false);
    try {
      // Determine date range based on current view
      let rangeStart: Date;
      let rangeEnd: Date;
      
      if (viewPeriod === 'week') {
        rangeStart = startOfWeek(currentDate, { weekStartsOn: 1 });
        rangeEnd = endOfWeek(currentDate, { weekStartsOn: 1 });
      } else if (viewPeriod === 'month') {
        rangeStart = startOfMonth(currentDate);
        rangeEnd = endOfMonth(currentDate);
      } else {
        rangeStart = startOfQuarter(currentDate);
        rangeEnd = endOfQuarter(currentDate);
      }

      const granularity = viewPeriod === 'week' ? 'daily' : viewPeriod === 'month' ? 'weekly' : 'monthly';

      // Transform bank movements to the format expected by the report
      const movementsForReport = bankMovements.map(m => ({
        id: m.id,
        movement_date: m.movement_date,
        type: m.type as 'income' | 'expense' | 'transfer',
        amount: m.amount,
        description: m.description,
        category: m.category ? { name: m.category.name } : null,
        contact: m.contact ? { name: m.contact.name } : null,
        account: m.account ? { account_alias: m.account.account_alias, currency: m.account.currency } : null,
      }));

      // Get balance based on export currency
      let balanceForReport = totals.balance;
      if (exportCurrency === 'COMBINED') {
        const mxnBalance = accounts
          .filter(a => a.currency === 'MXN' && a.account_type !== 'credit' && a.is_active)
          .reduce((sum, a) => sum + a.current_balance, 0);
        const usdBalance = accounts
          .filter(a => a.currency === 'USD' && a.account_type !== 'credit' && a.is_active)
          .reduce((sum, a) => sum + a.current_balance, 0);
        balanceForReport = mxnBalance + (usdBalance * (exchangeRateData?.rate || 1));
      } else if (exportCurrency !== selectedCurrency) {
        balanceForReport = accounts
          .filter(a => a.currency === exportCurrency && a.account_type !== 'credit' && a.is_active)
          .reduce((sum, a) => sum + a.current_balance, 0);
      }

      // Prepare exchange rate info for combined reports
      const exchangeRateInfo: ExchangeRateInfo | undefined = exportCurrency === 'COMBINED' && exchangeRateData ? {
        rate: exchangeRateData.rate,
        date: exchangeRateData.date,
        source: exchangeRateData.source,
      } : undefined;

      await generateCashFlowReport(
        format(rangeStart, 'yyyy-MM-dd'),
        format(rangeEnd, 'yyyy-MM-dd'),
        cashFlowEntries,
        recurringInstances,
        exportCurrency,
        balanceForReport,
        logoBase64,
        granularity,
        movementsForReport,
        exchangeRateInfo
      );
      toast.success('Reporte de flujo de efectivo generado');
    } catch (error) {
      console.error('Error generating report:', error);
      toast.error('Error al generar el reporte');
    } finally {
      setIsExporting(false);
    }
  };

  const handlePeriodClick = (periodKey: string, startDate: Date, endDate: Date) => {
    setSelectedPeriod({ key: periodKey, startDate, endDate });
    setDetailPanelOpen(true);
  };

  const handleYearChange = (year: string) => {
    const newYear = parseInt(year);
    setSelectedYear(newYear);
    setCurrentDate(new Date(newYear, currentDate.getMonth(), 1));
  };

  // Form handlers
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.date || !formData.accountId || !formData.amount) {
      toast.error('Por favor completa los campos requeridos');
      return;
    }

    await createEntry.mutateAsync({
      scheduled_date: formData.date,
      account_id: formData.accountId,
      category_id: formData.categoryId || undefined,
      contact_id: formData.contactId || undefined,
      type: formData.movementType,
      amount: parseFloat(formData.amount),
      description: formData.description || undefined,
    });

    setIsDialogOpen(false);
    setFormData({
      date: '',
      categoryId: '',
      contactId: '',
      accountId: '',
      movementType: 'expense',
      amount: '',
      description: '',
    });
  };

  // Panel action handlers
  const handleConfirmEntry = async (entryId: string, accountId: string, amount: number, date: string) => {
    const entry = cashFlowEntries.find(e => e.id === entryId);
    if (!entry) return;

    // Create the actual movement
    const movement = await createMovement.mutateAsync({
      account_id: accountId,
      category_id: entry.category_id || undefined,
      contact_id: entry.contact_id || undefined,
      movement_date: date,
      type: entry.type,
      amount,
      description: entry.description || undefined,
      is_identified: true,
    });

    // Mark entry as executed
    await executeEntry.mutateAsync({
      entryId,
      movementId: movement.id,
      executedDate: date,
    });
  };

  const handleEditEntry = async (entryId: string, data: { amount: number; scheduled_date: string }) => {
    await updateEntry.mutateAsync({
      id: entryId,
      amount: data.amount,
      scheduled_date: data.scheduled_date,
    });
  };

  const handleDeleteEntry = async (entryId: string) => {
    await deleteEntry.mutateAsync(entryId);
  };

  const handleConfirmRecurring = async (instanceId: string, accountId: string, amount: number, date: string) => {
    const instance = recurringInstances.find(i => i.id === instanceId);
    if (!instance?.recurring_charge) return;

    const movement = await createMovement.mutateAsync({
      account_id: accountId,
      category_id: instance.recurring_charge.category_id || undefined,
      contact_id: instance.recurring_charge.contact_id,
      movement_date: date,
      type: 'expense',
      amount,
      description: instance.recurring_charge.description,
      is_identified: true,
    });

    await updateChargeInstance.mutateAsync({
      id: instanceId,
      status: 'paid',
      actual_amount: amount,
      paid_date: date,
      movement_id: movement.id,
    });
  };

  const filteredCategories = categories.filter(c => c.type === formData.movementType && c.is_active);
  const filteredAccounts = accounts.filter(a => a.is_active);

  // Get entries for detail panel
  const panelEntries = useMemo(() => {
    if (!selectedPeriod) return [];
    const startStr = format(selectedPeriod.startDate, 'yyyy-MM-dd');
    const endStr = format(selectedPeriod.endDate, 'yyyy-MM-dd');
    return filteredEntries.filter(e => e.scheduled_date >= startStr && e.scheduled_date <= endStr);
  }, [filteredEntries, selectedPeriod]);

  const panelInstances = useMemo(() => {
    if (!selectedPeriod) return [];
    const startStr = format(selectedPeriod.startDate, 'yyyy-MM-dd');
    const endStr = format(selectedPeriod.endDate, 'yyyy-MM-dd');
    return filteredInstances.filter(i => i.due_date >= startStr && i.due_date <= endStr);
  }, [filteredInstances, selectedPeriod]);

  const getPeriodLabel = () => {
    if (!selectedPeriod) return '';
    if (viewPeriod === 'week') {
      return format(selectedPeriod.startDate, "EEEE d 'de' MMMM", { locale: es });
    } else if (viewPeriod === 'month') {
      return `Semana ${getWeek(selectedPeriod.startDate, { weekStartsOn: 1 })} - ${format(selectedPeriod.startDate, 'MMMM yyyy', { locale: es })}`;
    } else {
      return format(selectedPeriod.startDate, "MMMM yyyy", { locale: es });
    }
  };

  return (
    <MainLayout title="Flujo de Efectivo" subtitle="Proyección y control de ingresos y egresos">
      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4 mb-6">
        <StatCard
          title="Saldo Actual"
          value={formatCurrency(totals.balance, selectedCurrency)}
          subtitle={`Total en cuentas ${selectedCurrency}`}
          icon={<TrendingUp className="h-6 w-6" />}
          variant="secondary"
        />
        <StatCard
          title="Ingresos Proyectados"
          value={formatCurrency(totals.projectedIncome, selectedCurrency)}
          subtitle="Pendientes de confirmar"
          icon={<ArrowDownLeft className="h-6 w-6" />}
          variant="success"
        />
        <StatCard
          title="Egresos Proyectados"
          value={formatCurrency(totals.projectedExpense, selectedCurrency)}
          subtitle="Pendientes de confirmar"
          icon={<ArrowUpRight className="h-6 w-6" />}
          variant="warning"
        />
        <StatCard
          title="Saldo Proyectado"
          value={formatCurrency(totals.projectedBalance, selectedCurrency)}
          subtitle="Después de proyecciones"
          icon={<Calendar className="h-6 w-6" />}
          variant={totals.projectedBalance >= 0 ? 'primary' : 'warning'}
        />
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <Tabs value={viewPeriod} onValueChange={(v) => setViewPeriod(v as 'week' | 'month' | 'quarter')}>
            <TabsList>
              <TabsTrigger value="week">Semanal</TabsTrigger>
              <TabsTrigger value="month">Mensual</TabsTrigger>
              <TabsTrigger value="quarter">Trimestral</TabsTrigger>
            </TabsList>
          </Tabs>

          <Select value={selectedYear.toString()} onValueChange={handleYearChange}>
            <SelectTrigger className="w-[100px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {YEARS.map(y => (
                <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedCurrency} onValueChange={(v) => setSelectedCurrency(v as 'MXN' | 'USD')}>
            <SelectTrigger className="w-[100px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="MXN">MXN</SelectItem>
              <SelectItem value="USD">USD</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex-1" />

        <div className="flex flex-wrap gap-2">
          <Dialog open={exportDialogOpen} onOpenChange={setExportDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" disabled={isExporting}>
                {isExporting ? (
                  <>
                    <Download className="h-4 w-4 mr-2 animate-spin" />
                    Generando...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4 mr-2" />
                    Exportar PDF
                  </>
                )}
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Exportar Reporte de Flujo de Efectivo</DialogTitle>
                <DialogDescription>
                  Selecciona la moneda en la que deseas generar el reporte
                </DialogDescription>
              </DialogHeader>
              <div className="py-4">
                <RadioGroup 
                  value={exportCurrency} 
                  onValueChange={(v) => setExportCurrency(v as 'MXN' | 'USD' | 'COMBINED')}
                  className="space-y-3"
                >
                  <div className="flex items-center space-x-3">
                    <RadioGroupItem value="MXN" id="mxn" />
                    <Label htmlFor="mxn" className="cursor-pointer">
                      <span className="font-medium">Pesos Mexicanos (MXN)</span>
                      <p className="text-sm text-muted-foreground">Solo movimientos en MXN</p>
                    </Label>
                  </div>
                  <div className="flex items-center space-x-3">
                    <RadioGroupItem value="USD" id="usd" />
                    <Label htmlFor="usd" className="cursor-pointer">
                      <span className="font-medium">Dólares (USD)</span>
                      <p className="text-sm text-muted-foreground">Solo movimientos en USD</p>
                    </Label>
                  </div>
                  <div className="flex items-center space-x-3">
                    <RadioGroupItem value="COMBINED" id="combined" />
                    <Label htmlFor="combined" className="cursor-pointer">
                      <span className="font-medium">Combinado (MXN + USD)</span>
                      <p className="text-sm text-muted-foreground">
                        Todos los movimientos convertidos a MXN usando T.C. DOF
                        {exchangeRateData && (
                          <span className="block text-xs text-primary mt-1">
                            T.C. actual: ${exchangeRateData.rate.toFixed(4)} MXN/USD ({exchangeRateData.date})
                          </span>
                        )}
                      </p>
                    </Label>
                  </div>
                </RadioGroup>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setExportDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button 
                  onClick={handleExportPDF} 
                  disabled={isExporting || (exportCurrency === 'COMBINED' && isLoadingExchangeRate)}
                >
                  {isExporting ? 'Generando...' : 'Generar PDF'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                <Plus className="h-4 w-4 mr-2" />
                Nueva Proyección
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Programar Movimiento</DialogTitle>
                <DialogDescription>
                  Agregue una proyección de ingreso o egreso futuro
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit}>
                <div className="space-y-4 py-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Fecha Programada *</Label>
                      <Input
                        type="date"
                        value={formData.date}
                        onChange={(e) => setFormData({...formData, date: e.target.value})}
                        className="input-focus"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Cuenta *</Label>
                      <Select 
                        value={formData.accountId} 
                        onValueChange={(v) => setFormData({...formData, accountId: v})}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar" />
                        </SelectTrigger>
                        <SelectContent>
                          {filteredAccounts.map(a => (
                            <SelectItem key={a.id} value={a.id}>
                              {a.account_alias} ({a.currency})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Tipo *</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['income', 'expense'] as MovementType[]).map(type => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setFormData({...formData, movementType: type, categoryId: '', contactId: ''})}
                          className={cn(
                            'flex items-center justify-center gap-2 rounded-lg border-2 p-3 transition-all',
                            formData.movementType === type 
                              ? 'border-primary bg-primary/5' 
                              : 'border-border hover:border-muted-foreground/30'
                          )}
                        >
                          {type === 'income' ? (
                            <ArrowDownLeft className="h-4 w-4 text-success" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4 text-destructive" />
                          )}
                          <span className="text-sm font-medium">
                            {type === 'income' ? 'Ingreso' : 'Egreso'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Categoría</Label>
                      <Select 
                        value={formData.categoryId} 
                        onValueChange={(v) => setFormData({...formData, categoryId: v})}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar" />
                        </SelectTrigger>
                        <SelectContent>
                          {filteredCategories.map(c => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Monto *</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={formData.amount}
                        onChange={(e) => setFormData({...formData, amount: e.target.value})}
                        className="input-focus"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Contacto</Label>
                    <Select 
                      value={formData.contactId} 
                      onValueChange={(v) => setFormData({...formData, contactId: v})}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar (opcional)" />
                      </SelectTrigger>
                      <SelectContent>
                        {contacts
                          .filter(c => c.is_active && (
                            formData.movementType === 'income' 
                              ? c.type === 'client' 
                              : c.type === 'supplier'
                          ))
                          .map(c => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Descripción</Label>
                    <Textarea
                      placeholder="Descripción del movimiento programado..."
                      value={formData.description}
                      onChange={(e) => setFormData({...formData, description: e.target.value})}
                      className="input-focus resize-none"
                      rows={2}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" className="bg-primary text-primary-foreground hover:bg-primary/90">
                    Guardar Proyección
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Calendar Grid */}
      <CashFlowCalendarGrid
        viewPeriod={viewPeriod}
        currentDate={currentDate}
        year={selectedYear}
        cashFlowEntries={filteredEntries}
        recurringInstances={filteredInstances}
        bankMovements={bankMovements.filter(m => m.account?.currency === selectedCurrency)}
        categories={categories}
        onNavigate={handleNavigate}
        onGoToToday={handleGoToToday}
        onPeriodClick={handlePeriodClick}
        currency={selectedCurrency}
      />

      {/* Detail Panel */}
      <CashFlowDetailPanel
        isOpen={detailPanelOpen}
        onClose={() => setDetailPanelOpen(false)}
        periodLabel={getPeriodLabel()}
        startDate={selectedPeriod?.startDate || new Date()}
        endDate={selectedPeriod?.endDate || new Date()}
        entries={panelEntries}
        recurringInstances={panelInstances}
        accounts={accounts.map(a => ({ id: a.id, account_alias: a.account_alias, currency: a.currency }))}
        onConfirmEntry={handleConfirmEntry}
        onEditEntry={handleEditEntry}
        onDeleteEntry={handleDeleteEntry}
        onConfirmRecurring={handleConfirmRecurring}
      />
    </MainLayout>
  );
}
