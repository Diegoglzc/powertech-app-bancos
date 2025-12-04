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
  FileText, 
  Download,
  Building2,
  TrendingUp,
  Clock,
  Loader2
} from 'lucide-react';
import { toast } from 'sonner';
import { useBankAccounts } from '@/hooks/useBankAccounts';
import { useBanks } from '@/hooks/useBanks';
import { supabase } from '@/integrations/supabase/client';
import { generateDailyBankReport } from '@/utils/generateDailyBankReport';
import { useAuth } from '@/contexts/AuthContext';
const LOGO_PATH = '/lovable-uploads/e5453cd0-d0ec-4ff0-acaa-e9fb2a3de0e9.png';

export default function Reports() {
  const { isAdmin } = useAuth();
  const { data: accounts } = useBankAccounts();
  const { data: banks } = useBanks();
  
  const [dailyReportDate, setDailyReportDate] = useState(new Date().toISOString().split('T')[0]);
  const [dailyReportBank, setDailyReportBank] = useState('all');
  const [isGeneratingDaily, setIsGeneratingDaily] = useState(false);
  const [logoBase64, setLogoBase64] = useState<string | undefined>(undefined);
  
  const [cashFlowStartDate, setCashFlowStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [cashFlowEndDate, setCashFlowEndDate] = useState(new Date().toISOString().split('T')[0]);

  // Load logo as base64 on mount
  useEffect(() => {
    const loadLogo = async () => {
      try {
        const response = await fetch(LOGO_PATH);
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
  }, []);

  const handleGenerateDailyReport = async () => {
    setIsGeneratingDaily(true);
    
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

      // Generate PDF with logo
      const fileName = await generateDailyBankReport(dailyReportDate, banksData, logoBase64);
      toast.success(`Reporte generado: ${fileName}`);
      
    } catch (error) {
      console.error('Error generating report:', error);
      toast.error('Error al generar el reporte');
    } finally {
      setIsGeneratingDaily(false);
    }
  };

  const handleGenerateCashFlowReport = () => {
    toast.info('Funcionalidad de reporte de flujo de efectivo próximamente');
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
                onClick={handleGenerateDailyReport}
                disabled={isGeneratingDaily}
                className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/90"
              >
                {isGeneratingDaily ? (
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

              <div className="pt-2">
                <Button 
                  onClick={handleGenerateCashFlowReport}
                  className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  <Download className="h-4 w-4 mr-2" />
                  Generar Reporte PDF
                </Button>
              </div>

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

        {/* If not admin, show placeholder for layout */}
        {!isAdmin && (
          <Card className="card-hover opacity-50">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
                  <TrendingUp className="h-6 w-6 text-muted-foreground" />
                </div>
                <div>
                  <CardTitle className="text-muted-foreground">Reporte de Flujo de Efectivo</CardTitle>
                  <CardDescription>
                    Solo disponible para administradores
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Contacta a un administrador para solicitar este reporte.
              </p>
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
    </MainLayout>
  );
}
