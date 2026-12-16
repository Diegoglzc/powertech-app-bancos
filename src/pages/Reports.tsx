import { useState, useEffect } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { 
  FileText, 
  Download,
  Building2,
  TrendingUp,
  Clock,
  Loader2,
  AlertCircle,
  DollarSign
} from 'lucide-react';
import { toast } from 'sonner';
import { useBankAccounts } from '@/hooks/useBankAccounts';
import { useBanks } from '@/hooks/useBanks';
import { supabase } from '@/integrations/supabase/client';
import { buildDailyBankReport } from '@/utils/generateDailyBankReport';
import { generateCashFlowReport, determineGranularity } from '@/utils/generateCashFlowReport';
import { useCashFlowEntries } from '@/hooks/useCashFlowEntries';
import { useRecurringChargeInstances } from '@/hooks/useRecurringCharges';
import { useMovements } from '@/hooks/useMovements';
import { useAuth } from '@/contexts/AuthContext';
import { useExchangeRate } from '@/hooks/useExchangeRate';
import { useCompanySettings } from '@/hooks/useCompanySettings';
import { useNotifications } from '@/hooks/useNotifications';

const DEFAULT_LOGO_PATH = '/lovable-uploads/e5453cd0-d0ec-4ff0-acaa-e9fb2a3de0e9.png';

interface AccountBalancePreview {
  accountAlias: string;
  bankName: string;
  currency: string;
  currentBalance: number;
}

interface PreparedReportData {
  banksData: any[];
  accountBalances: AccountBalancePreview[];
  file: { fileName: string; blob: Blob };
}

export default function Reports() {
  const { isAdmin, user } = useAuth();
  const { data: accounts } = useBankAccounts();
  const { data: banks } = useBanks();
  const { settings: companySettings } = useCompanySettings();
  const { createNotificationForAdmins } = useNotifications();
  
  const [dailyReportDate, setDailyReportDate] = useState(new Date().toISOString().split('T')[0]);
  const [dailyReportBank, setDailyReportBank] = useState('all');
  const [isGeneratingDaily, setIsGeneratingDaily] = useState(false);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [logoBase64, setLogoBase64] = useState<string | undefined>(undefined);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [preparedReportData, setPreparedReportData] = useState<PreparedReportData | null>(null);
  const [dailyDownload, setDailyDownload] = useState<{ url: string; fileName: string } | null>(null);
  useEffect(() => {
    if (!dailyDownload) return;
    return () => { URL.revokeObjectURL(dailyDownload.url); };
  }, [dailyDownload]);
  
  const [cashFlowStartDate, setCashFlowStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [cashFlowEndDate, setCashFlowEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [isGeneratingCashFlow, setIsGeneratingCashFlow] = useState(false);
  const [cashFlowCurrency, setCashFlowCurrency] = useState<'MXN' | 'USD' | 'COMBINED'>('MXN');
  
  // Exchange rate for combined reports
  const { data: exchangeRateData, isLoading: isLoadingExchangeRate } = useExchangeRate();

  // Cash flow data
  const { data: cashFlowEntries = [] } = useCashFlowEntries(cashFlowStartDate, cashFlowEndDate);
  const { data: recurringInstances = [] } = useRecurringChargeInstances();
  const { data: bankMovements = [] } = useMovements({ startDate: cashFlowStartDate, endDate: cashFlowEndDate });

  // Load logo as base64 (use custom or default)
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

  const formatCurrency = (amount: number, currency: string) => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 2,
    }).format(amount);
  };

  const handlePrepareReport = async () => {
    setIsLoadingPreview(true);
    
    try {
      // Get accounts filtered by selected bank
      let filteredAccounts = accounts?.filter(a => a.is_active) || [];
      if (dailyReportBank !== 'all') {
        filteredAccounts = filteredAccounts.filter(a => a.bank_id === dailyReportBank);
      }

      if (filteredAccounts.length === 0) {
        toast.error('No hay cuentas activas para generar el reporte');
        return;
      }

      // Fetch movements for the selected date
      const { data: movements, error: movementsError } = await supabase
        .from('bank_movements')
        .select(`
          *,
          category:movement_categories(name),
          contact:contacts(name)
        `)
        .eq('movement_date', dailyReportDate)
        .in('account_id', filteredAccounts.map(a => a.id))
        .order('created_at', { ascending: true });

      if (movementsError) throw movementsError;

      // Check if there are any movements for the selected date
      if (!movements || movements.length === 0) {
        toast.error('No hay movimientos registrados para la fecha seleccionada. Selecciona otra fecha.', {
          icon: <AlertCircle className="h-4 w-4" />,
          duration: 5000,
        });
        return;
      }

      // Group data by bank
      const banksMap = new Map<string, {
        bank: string;
        accounts: {
          account: typeof filteredAccounts[0];
          movements: typeof movements;
          initialBalance: number;
          totalIncome: number;
          totalExpense: number;
          finalBalance: number;
        }[];
      }>();

      const accountBalances: AccountBalancePreview[] = [];

      filteredAccounts.forEach(account => {
        const bankName = account.banks?.name || 'Sin banco';
        const accountMovements = movements?.filter(m => m.account_id === account.id) || [];
        
        // Calculate totals
        const totalIncome = accountMovements
          .filter(m => m.type === 'income')
          .reduce((sum, m) => sum + Number(m.amount), 0);
        
        const totalExpense = accountMovements
          .filter(m => m.type === 'expense')
          .reduce((sum, m) => sum + Number(m.amount), 0);

        // Calculate initial balance (current balance - today's movements)
        const currentBalance = Number(account.current_balance);
        const initialBalance = currentBalance - totalIncome + totalExpense;

        const accountData = {
          account,
          movements: accountMovements,
          initialBalance,
          totalIncome,
          totalExpense,
          finalBalance: currentBalance,
        };

        // Add to balance preview
        accountBalances.push({
          accountAlias: account.account_alias,
          bankName,
          currency: account.currency,
          currentBalance,
        });

        if (banksMap.has(bankName)) {
          banksMap.get(bankName)!.accounts.push(accountData);
        } else {
          banksMap.set(bankName, {
            bank: bankName,
            accounts: [accountData],
          });
        }
      });

      const banksData = Array.from(banksMap.values()).sort((a, b) => 
        a.bank.localeCompare(b.bank)
      );

      // Sort account balances by bank name and then by account alias
      accountBalances.sort((a, b) => {
        const bankCompare = a.bankName.localeCompare(b.bankName);
        if (bankCompare !== 0) return bankCompare;
        return a.accountAlias.localeCompare(b.accountAlias);
      });

      // Check for negative balances BEFORE showing confirmation dialog
      // Credit accounts are allowed to have negative balances (they represent credit usage)
      const accountsWithNegativeBalance = accountBalances.filter(a => {
        const account = filteredAccounts.find(acc => acc.account_alias === a.accountAlias);
        const isCreditAccount = account?.account_type === 'credit';
        return a.currentBalance < 0 && !isCreditAccount;
      });
      if (accountsWithNegativeBalance.length > 0) {
        const accountsList = accountsWithNegativeBalance
          .map(a => `• ${a.accountAlias} (${a.bankName}): ${formatCurrency(a.currentBalance, a.currency)}`)
          .join('\n');
        toast.error(
          `No se puede generar el reporte. Las siguientes cuentas tienen saldo negativo:\n\n${accountsList}`,
          {
            icon: <AlertCircle className="h-4 w-4" />,
            duration: 8000,
          }
        );
        return;
      }

      // Store prepared data and show confirmation dialog
      // El archivo queda listo antes del clic de confirmación, sin perder la activación del usuario.
      const file = buildDailyBankReport(dailyReportDate, banksData, logoBase64);
      setPreparedReportData({ banksData, accountBalances, file });
      setShowConfirmDialog(true);
      
    } catch (error) {
      console.error('Error preparing report:', error);
      toast.error('Error al preparar el reporte');
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleConfirmGenerateReport = async () => {
    if (!preparedReportData) return;
    
    setShowConfirmDialog(false);
    setIsGeneratingDaily(true);
    
    try {
      const { fileName, blob } = preparedReportData.file;
      const url = URL.createObjectURL(blob);
      setDailyDownload({ url, fileName });
      // Descarga directa en el clic, sin esperar la generación del PDF.
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('PDF listo. Si no se descargó, usa Descargar reporte de bancos.');
      
      // Notify admins about the report generation
      const userEmail = user?.email?.split('@')[0] || 'Un usuario';
      const formattedDate = new Date(dailyReportDate).toLocaleDateString('es-MX', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
      
      createNotificationForAdmins.mutate({
        type: 'report_generated',
        title: 'Reporte de Bancos Generado',
        message: `${userEmail} generó el reporte diario de bancos del ${formattedDate}`,
      });
    } catch (error) {
      console.error('Error generating report:', error);
      toast.error('Error al generar el reporte');
    } finally {
      setIsGeneratingDaily(false);
      setPreparedReportData(null);
    }
  };

  const handleCancelReport = () => {
    setShowConfirmDialog(false);
    setPreparedReportData(null);
  };

  const handleGenerateCashFlowReport = async () => {
    if (!cashFlowStartDate || !cashFlowEndDate) {
      toast.error('Selecciona las fechas del reporte');
      return;
    }

    if (new Date(cashFlowStartDate) > new Date(cashFlowEndDate)) {
      toast.error('La fecha de inicio debe ser anterior a la fecha de fin');
      return;
    }

    setIsGeneratingCashFlow(true);
    try {
      let currentBalance = 0;
      let reportCurrency: 'MXN' | 'USD' = 'MXN';
      let movementsForReport: any[] = [];
      let entriesForReport: any[] = [];
      let instancesForReport: any[] = [];

      if (cashFlowCurrency === 'COMBINED') {
        // Combined report: convert USD to MXN using exchange rate
        const exchangeRate = exchangeRateData?.rate || 17.5;
        
        // Get all accounts (both currencies)
        const allAccounts = accounts?.filter(a => a.account_type !== 'credit' && a.is_active) || [];
        
        // Calculate combined balance in MXN
        currentBalance = allAccounts.reduce((sum, a) => {
          if (a.currency === 'USD') {
            return sum + (a.current_balance * exchangeRate);
          }
          return sum + a.current_balance;
        }, 0);

        // Transform all movements to MXN
        movementsForReport = bankMovements.map(m => ({
          id: m.id,
          movement_date: m.movement_date,
          type: m.type as 'income' | 'expense' | 'transfer',
          amount: m.account?.currency === 'USD' ? m.amount * exchangeRate : m.amount,
          description: m.description,
          category: m.category ? { name: m.category.name } : null,
          contact: m.contact ? { name: m.contact.name } : null,
          account: { account_alias: m.account?.account_alias || '', currency: 'MXN' },
        }));

        // Transform all entries to MXN
        entriesForReport = cashFlowEntries.map(e => ({
          ...e,
          amount: e.account?.currency === 'USD' ? e.amount * exchangeRate : e.amount,
          account: e.account ? { ...e.account, currency: 'MXN' } : null,
        }));

        // Transform all recurring instances to MXN
        instancesForReport = recurringInstances.map(i => ({
          ...i,
          expected_amount: i.recurring_charge?.currency === 'USD' ? i.expected_amount * exchangeRate : i.expected_amount,
          actual_amount: i.actual_amount ? (i.recurring_charge?.currency === 'USD' ? i.actual_amount * exchangeRate : i.actual_amount) : null,
          recurring_charge: i.recurring_charge ? { ...i.recurring_charge, currency: 'MXN' } : null,
        }));

        toast.info(`Reporte combinado usando T.C. ${exchangeRate.toFixed(4)} MXN/USD (${exchangeRateData?.date || 'N/A'})`);
        reportCurrency = 'MXN';

      } else {
        // Single currency report
        reportCurrency = cashFlowCurrency;
        const filteredAccounts = accounts?.filter(a => a.currency === cashFlowCurrency && a.account_type !== 'credit' && a.is_active) || [];
        currentBalance = filteredAccounts.reduce((sum, a) => sum + a.current_balance, 0);

        movementsForReport = bankMovements.map(m => ({
          id: m.id,
          movement_date: m.movement_date,
          type: m.type as 'income' | 'expense' | 'transfer',
          amount: m.amount,
          description: m.description,
          category: m.category ? { name: m.category.name } : null,
          contact: m.contact ? { name: m.contact.name } : null,
          account: m.account ? { account_alias: m.account.account_alias, currency: m.account.currency } : null,
        }));

        entriesForReport = cashFlowEntries;
        instancesForReport = recurringInstances;
      }

      const granularity = determineGranularity(new Date(cashFlowStartDate), new Date(cashFlowEndDate));

      await generateCashFlowReport(
        cashFlowStartDate,
        cashFlowEndDate,
        entriesForReport,
        instancesForReport,
        reportCurrency,
        currentBalance,
        logoBase64,
        granularity,
        movementsForReport
      );
      toast.success('Reporte de flujo de efectivo generado');
    } catch (error) {
      console.error('Error generating cash flow report:', error);
      toast.error('Error al generar el reporte');
    } finally {
      setIsGeneratingCashFlow(false);
    }
  };

  const activeAccounts = accounts?.filter(a => a.is_active) || [];
  const activeBanks = banks?.filter(b => b.is_active) || [];

  return (
    <MainLayout title="Reportes" subtitle="Generación de reportes en PDF">
      <div className="grid gap-6 md:grid-cols-2">
        {/* Daily Bank Report */}
        <Card className="card-hover">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary/10">
                <Building2 className="h-6 w-6 text-secondary" />
              </div>
              <div>
                <CardTitle>Reporte Diario de Bancos</CardTitle>
                <CardDescription>
                  Resumen de movimientos por cuenta bancaria
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Fecha del Reporte</Label>
              <Input
                type="date"
                value={dailyReportDate}
                onChange={(e) => setDailyReportDate(e.target.value)}
                className="input-focus"
              />
            </div>
            
            <div className="space-y-2">
              <Label>Banco</Label>
              <Select value={dailyReportBank} onValueChange={setDailyReportBank}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los bancos</SelectItem>
                  {activeBanks.map(bank => (
                    <SelectItem key={bank.id} value={bank.id}>
                      {bank.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="pt-2">
              <Button 
                onClick={handlePrepareReport}
                disabled={isGeneratingDaily || isLoadingPreview}
                className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/90"
              >
                {isLoadingPreview ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Verificando...
                  </>
                ) : isGeneratingDaily ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Generando...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4 mr-2" />
                    Generar Reporte PDF
                  </>
                )}
              </Button>
              {dailyDownload && (
                <div className="mt-3 rounded-lg border border-border p-3 space-y-2">
                  <p className="text-sm text-muted-foreground break-all">{dailyDownload.fileName}</p>
                  <Button asChild variant="outline" className="w-full">
                    <a href={dailyDownload.url} download={dailyDownload.fileName}>
                      <Download className="h-4 w-4 mr-2" />
                      Descargar reporte de bancos
                    </a>
                  </Button>
                  <a href={dailyDownload.url} target="_blank" rel="noopener noreferrer"
                    className="block text-center text-sm text-primary underline">
                    Abrir PDF
                  </a>
                </div>
              )}
            </div>

            <div className="border-t border-border pt-4">
              <p className="text-sm text-muted-foreground">
                El reporte incluye:
              </p>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                <li className="flex items-center gap-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-secondary" />
                  Saldo inicial + Ingresos - Egresos = Saldo final
                </li>
                <li className="flex items-center gap-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-secondary" />
                  Listado de movimientos del día
                </li>
                <li className="flex items-center gap-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-secondary" />
                  Separación por banco y cuenta
                </li>
                <li className="flex items-center gap-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-secondary" />
                  Resumen ejecutivo de totales
                </li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Cash Flow Report - Only for Admin */}
        {isAdmin && (
          <Card className="card-hover">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
                  <TrendingUp className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <CardTitle>Reporte de Flujo de Efectivo</CardTitle>
                  <CardDescription>
                    Análisis de flujos en un período específico
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Fecha Inicio</Label>
                  <Input
                    type="date"
                    value={cashFlowStartDate}
                    onChange={(e) => setCashFlowStartDate(e.target.value)}
                    className="input-focus"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Fecha Fin</Label>
                  <Input
                    type="date"
                    value={cashFlowEndDate}
                    onChange={(e) => setCashFlowEndDate(e.target.value)}
                    className="input-focus"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Moneda</Label>
                <Select value={cashFlowCurrency} onValueChange={(v) => setCashFlowCurrency(v as 'MXN' | 'USD' | 'COMBINED')}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MXN">MXN - Peso Mexicano</SelectItem>
                    <SelectItem value="USD">USD - Dólar</SelectItem>
                    <SelectItem value="COMBINED">Combinado (MXN + USD)</SelectItem>
                  </SelectContent>
                </Select>
                {cashFlowCurrency === 'COMBINED' && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/50 p-2 rounded">
                    <DollarSign className="h-3 w-3" />
                    {isLoadingExchangeRate ? (
                      <span>Cargando tipo de cambio...</span>
                    ) : exchangeRateData ? (
                      <span>T.C. {exchangeRateData.rate.toFixed(4)} MXN/USD ({exchangeRateData.date}) - Fuente: {exchangeRateData.source}</span>
                    ) : (
                      <span>T.C. no disponible, se usará valor por defecto</span>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2">
                <Button 
                  onClick={handleGenerateCashFlowReport}
                  disabled={isGeneratingCashFlow}
                  className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  {isGeneratingCashFlow ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Generando...
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4 mr-2" />
                      Generar Reporte PDF
                    </>
                  )}
                </Button>
              </div>

              <p className="text-xs text-muted-foreground italic">
                * La granularidad del reporte se ajusta automáticamente: diario (hasta 14 días), semanal (hasta 90 días), o mensual (más de 90 días).
              </p>

              <div className="border-t border-border pt-4">
                <p className="text-sm text-muted-foreground">
                  El reporte incluye:
                </p>
                <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <div className="h-1.5 w-1.5 rounded-full bg-primary" />
                    Resumen de ingresos y egresos
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="h-1.5 w-1.5 rounded-full bg-primary" />
                    Proyecciones vs realizados
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="h-1.5 w-1.5 rounded-full bg-primary" />
                    Análisis por categoría
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="h-1.5 w-1.5 rounded-full bg-primary" />
                    Gráficos de tendencia
                  </li>
                </ul>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Recent Reports */}
        <Card className="md:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
                  <Clock className="h-6 w-6 text-muted-foreground" />
                </div>
                <div>
                  <CardTitle>Información del Reporte</CardTitle>
                  <CardDescription>
                    Detalles sobre el reporte diario de bancos
                  </CardDescription>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="p-4 rounded-lg bg-muted/50">
                <FileText className="h-8 w-8 text-secondary mb-2" />
                <h4 className="font-medium text-sm">Formato del Reporte</h4>
                <p className="text-xs text-muted-foreground mt-1">
                  PDF profesional con branding de Power Tech, organizado por banco y cuenta
                </p>
              </div>
              <div className="p-4 rounded-lg bg-muted/50">
                <Building2 className="h-8 w-8 text-secondary mb-2" />
                <h4 className="font-medium text-sm">Cuentas Activas</h4>
                <p className="text-xs text-muted-foreground mt-1">
                  {activeAccounts.length} cuentas en {activeBanks.length} bancos disponibles para reportar
                </p>
              </div>
              <div className="p-4 rounded-lg bg-muted/50">
                <Download className="h-8 w-8 text-secondary mb-2" />
                <h4 className="font-medium text-sm">Descarga Automática</h4>
                <p className="text-xs text-muted-foreground mt-1">
                  El reporte se descarga automáticamente al generarse
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Confirmation Dialog with Balance Preview */}
      <AlertDialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <AlertDialogContent className="max-w-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-secondary" />
              Confirmar Generación de Reporte
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-4">
                <p>
                  Por favor, verifica que los saldos actuales de las cuentas sean correctos antes de generar el reporte del día <strong>{dailyReportDate}</strong>.
                </p>
                <p className="text-amber-600 dark:text-amber-400 text-sm">
                  Si algún saldo no es correcto, cancela y realiza las correcciones necesarias antes de generar el reporte.
                </p>
                
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead>Cuenta</TableHead>
                        <TableHead>Banco</TableHead>
                        <TableHead className="text-right">Saldo Actual</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preparedReportData?.accountBalances.map((account, index) => (
                        <TableRow key={index}>
                          <TableCell className="font-medium">{account.accountAlias}</TableCell>
                          <TableCell className="text-muted-foreground">{account.bankName}</TableCell>
                          <TableCell className="text-right font-mono">
                            {formatCurrency(account.currentBalance, account.currency)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancelReport}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmGenerateReport}
              className="bg-secondary text-secondary-foreground hover:bg-secondary/90"
            >
              <Download className="h-4 w-4 mr-2" />
              Generar Reporte
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
}
