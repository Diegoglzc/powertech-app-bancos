import { useState } from 'react';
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
  Calendar,
  Building2,
  TrendingUp,
  Clock
} from 'lucide-react';
import { mockAccounts } from '@/data/mockData';
import { toast } from 'sonner';

export default function Reports() {
  const [dailyReportDate, setDailyReportDate] = useState(new Date().toISOString().split('T')[0]);
  const [dailyReportAccount, setDailyReportAccount] = useState('all');
  
  const [cashFlowStartDate, setCashFlowStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [cashFlowEndDate, setCashFlowEndDate] = useState(new Date().toISOString().split('T')[0]);

  const handleGenerateDailyReport = () => {
    toast.success('Generando reporte diario de bancos...');
    // Aquí iría la lógica para generar el PDF
  };

  const handleGenerateCashFlowReport = () => {
    toast.success('Generando reporte de flujo de efectivo...');
    // Aquí iría la lógica para generar el PDF
  };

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
              <Label>Cuenta Bancaria</Label>
              <Select value={dailyReportAccount} onValueChange={setDailyReportAccount}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las cuentas</SelectItem>
                  {mockAccounts.filter(a => a.isActive).map(account => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.accountAlias}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="pt-2">
              <Button 
                onClick={handleGenerateDailyReport}
                className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/90"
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
                  <div className="h-1.5 w-1.5 rounded-full bg-secondary" />
                  Saldo de apertura y cierre
                </li>
                <li className="flex items-center gap-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-secondary" />
                  Listado de movimientos del día
                </li>
                <li className="flex items-center gap-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-secondary" />
                  Totales de ingresos y egresos
                </li>
                <li className="flex items-center gap-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-secondary" />
                  Estado de verificación
                </li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Cash Flow Report */}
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

        {/* Recent Reports */}
        <Card className="md:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
                  <Clock className="h-6 w-6 text-muted-foreground" />
                </div>
                <div>
                  <CardTitle>Reportes Recientes</CardTitle>
                  <CardDescription>
                    Historial de reportes generados
                  </CardDescription>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {[
                { name: 'Reporte_Diario_BBVA_2024-12-01.pdf', date: '01 Dic 2024', type: 'Diario', size: '245 KB' },
                { name: 'Reporte_Diario_Santander_2024-12-01.pdf', date: '01 Dic 2024', type: 'Diario', size: '198 KB' },
                { name: 'Flujo_Efectivo_Nov2024.pdf', date: '30 Nov 2024', type: 'Flujo', size: '512 KB' },
                { name: 'Reporte_Diario_BBVA_2024-11-30.pdf', date: '30 Nov 2024', type: 'Diario', size: '231 KB' },
              ].map((report, index) => (
                <div 
                  key={index}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5 text-destructive" />
                    <div>
                      <p className="text-sm font-medium">{report.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {report.date} • {report.type} • {report.size}
                      </p>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm">
                    <Download className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
