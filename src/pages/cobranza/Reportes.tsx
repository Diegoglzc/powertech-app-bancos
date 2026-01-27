import { useState, useEffect } from "react";
import { CobranzaLayout } from "@/components/layout/CobranzaLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  FileText, 
  Users, 
  Building2, 
  UserCheck,
  TrendingUp,
  TrendingDown,
  Clock,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  BarChart3,
  FileDown,
  RotateCcw,
} from "lucide-react";
import { useReportFilters } from "@/hooks/useReportFilters";
import { useReportHistory, ReportHistoryRecord } from "@/hooks/useReportHistory";
import { ReportHistorySection, ReportHistoryItem } from "@/components/cobranza/ReportHistorySection";
import { EmailValidationDialog } from "@/components/cobranza/EmailValidationDialog";
import { ResendConfirmationDialog } from "@/components/cobranza/ResendConfirmationDialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

// KPI Card Component
interface KPICardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: React.ReactNode;
  trend?: { value: number; isPositive: boolean };
  variant?: 'default' | 'success' | 'warning' | 'danger';
}

const KPICard = ({ title, value, subtitle, icon, trend, variant = 'default' }: KPICardProps) => {
  const variantStyles = {
    default: 'bg-card border-border',
    success: 'bg-success/5 border-success/20',
    warning: 'bg-warning/5 border-warning/20',
    danger: 'bg-destructive/5 border-destructive/20',
  };

  const iconStyles = {
    default: 'bg-muted text-muted-foreground',
    success: 'bg-success/10 text-success',
    warning: 'bg-warning/10 text-warning',
    danger: 'bg-destructive/10 text-destructive',
  };

  return (
    <div className={`rounded-lg border p-4 ${variantStyles[variant]}`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <p className="mt-1 text-2xl font-bold text-foreground">{value}</p>
          {subtitle && (
            <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
          )}
          {trend && (
            <div className={`mt-1 flex items-center gap-1 text-xs font-medium ${trend.isPositive ? 'text-success' : 'text-destructive'}`}>
              {trend.isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              <span>{trend.isPositive ? '+' : ''}{trend.value}%</span>
              <span className="text-muted-foreground font-normal">vs mes anterior</span>
            </div>
          )}
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${iconStyles[variant]}`}>
          {icon}
        </div>
      </div>
    </div>
  );
};

// Convert DB record to UI item
const dbToUiReport = (record: ReportHistoryRecord): ReportHistoryItem => ({
  id: record.id,
  name: record.name,
  type: record.type,
  generatedAt: new Date(record.created_at),
  filters: record.filters as ReportHistoryItem['filters'],
  sentAt: record.sent_at ? new Date(record.sent_at) : null,
  sentToEmail: record.sent_to_email,
  sellerId: record.seller_id,
  clientId: record.client_id,
});

// Seller Report Section
const SellerReportSection = () => {
  const { data: filterData } = useReportFilters();
  const { reports: dbReports, createReport, deleteReport, markAsSent } = useReportHistory('seller');
  const [selectedBranch, setSelectedBranch] = useState<string>('');
  const [selectedSeller, setSelectedSeller] = useState<string>('');
  
  // Email validation dialog state
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [missingEmailContacts, setMissingEmailContacts] = useState<{ id: string; name: string; type: 'seller' | 'client' }[]>([]);
  const [pendingEmailReportIds, setPendingEmailReportIds] = useState<string[]>([]);
  
  // Resend confirmation dialog state
  const [resendDialogOpen, setResendDialogOpen] = useState(false);
  const [reportsToResend, setReportsToResend] = useState<{ id: string; name: string; sent_at: string; sent_to_email: string }[]>([]);

  const branches = filterData?.branches || [];
  const sellers = filterData?.sellers || [];

  // Filter sellers by selected branch
  const filteredSellers = selectedBranch 
    ? sellers.filter(s => s.branch_id === selectedBranch)
    : sellers;

  const canGeneratePDF = selectedBranch && selectedSeller;

  const selectedBranchName = branches.find(b => b.id === selectedBranch)?.name;
  const selectedSellerName = sellers.find(s => s.id === selectedSeller)?.name;

  const reports = dbReports.map(dbToUiReport);

  const handleResetFilters = () => {
    setSelectedBranch('');
    setSelectedSeller('');
  };

  const handleGeneratePDF = async () => {
    if (!canGeneratePDF) return;
    
    await createReport.mutateAsync({
      name: `Reporte Vendedor - ${selectedSellerName}`,
      type: 'seller',
      filters: {
        branch: selectedBranchName,
        seller: selectedSellerName,
      },
      seller_id: selectedSeller,
    });
    toast.success("Reporte generado exitosamente");
  };

  const handleViewReport = (report: ReportHistoryItem) => {
    toast.info(`Abriendo reporte: ${report.name}`);
  };

  const handleDeleteReport = (reportId: string) => {
    deleteReport.mutate(reportId);
  };

  const handleSendEmail = async (reportIds: string[]) => {
    const selectedReports = reports.filter(r => reportIds.includes(r.id));
    
    // Check for already sent reports
    const alreadySent = selectedReports.filter(r => r.sentAt);
    if (alreadySent.length > 0) {
      setReportsToResend(alreadySent.map(r => ({
        id: r.id,
        name: r.name,
        sent_at: r.sentAt!.toISOString(),
        sent_to_email: r.sentToEmail || '',
      })));
      setPendingEmailReportIds(reportIds);
      setResendDialogOpen(true);
      return;
    }

    await processEmailSend(reportIds);
  };

  const processEmailSend = async (reportIds: string[]) => {
    const selectedReports = reports.filter(r => reportIds.includes(r.id));
    const sellerIds = [...new Set(selectedReports.map(r => r.sellerId).filter(Boolean))];
    
    // Get seller emails
    const { data: sellersData } = await supabase
      .from('collaborators')
      .select('id, name, email')
      .in('id', sellerIds);

    const missingEmail = sellersData?.filter(s => !s.email) || [];
    
    if (missingEmail.length > 0) {
      setMissingEmailContacts(missingEmail.map(s => ({
        id: s.id,
        name: s.name,
        type: 'seller' as const,
      })));
      setPendingEmailReportIds(reportIds);
      setEmailDialogOpen(true);
      return;
    }

    // All emails present, proceed with sending
    for (const report of selectedReports) {
      const seller = sellersData?.find(s => s.id === report.sellerId);
      if (seller?.email) {
        await markAsSent.mutateAsync({ reportId: report.id, email: seller.email });
      }
    }
    toast.success(`Enviando ${reportIds.length} reporte(s) por email`);
  };

  const handleEmailsConfirmed = async (emails: Record<string, string>) => {
    // Update seller emails in database
    for (const [sellerId, email] of Object.entries(emails)) {
      await supabase
        .from('collaborators')
        .update({ email })
        .eq('id', sellerId);
    }
    toast.success("Correos guardados correctamente");
    setEmailDialogOpen(false);
    
    // Proceed with sending
    await processEmailSend(pendingEmailReportIds);
    setPendingEmailReportIds([]);
  };

  const handleResendConfirmed = async () => {
    setResendDialogOpen(false);
    await processEmailSend(pendingEmailReportIds);
    setPendingEmailReportIds([]);
  };

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex flex-wrap gap-4 items-center">
        <Select value={selectedBranch} onValueChange={(value) => {
          setSelectedBranch(value);
          setSelectedSeller('');
        }}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="Seleccionar sucursal" />
          </SelectTrigger>
          <SelectContent>
            {branches.map((b) => (
              <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select 
          value={selectedSeller} 
          onValueChange={setSelectedSeller}
          disabled={!selectedBranch}
        >
          <SelectTrigger className="w-[250px]">
            <SelectValue placeholder="Seleccionar vendedor" />
          </SelectTrigger>
          <SelectContent>
            {filteredSellers.map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(selectedBranch || selectedSeller) && (
          <Button variant="ghost" size="sm" onClick={handleResetFilters} className="gap-2">
            <RotateCcw className="h-4 w-4" />
            Limpiar filtros
          </Button>
        )}
      </div>

      {/* Report Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Generar Reporte de Vendedor</CardTitle>
          <CardDescription>
            Genera un reporte detallado del desempeño de cobranza por vendedor
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button 
            className="gap-2" 
            disabled={!canGeneratePDF || createReport.isPending}
            onClick={handleGeneratePDF}
          >
            <FileDown className="h-4 w-4" />
            Generar PDF
          </Button>
        </CardContent>
      </Card>

      {/* KPIs */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard
          title="Facturas Asignadas"
          value="24"
          subtitle="Este mes"
          icon={<FileText className="h-5 w-5" />}
        />
        <KPICard
          title="Monto por Cobrar"
          value="$485,230"
          subtitle="Total pendiente"
          icon={<DollarSign className="h-5 w-5" />}
          variant="warning"
        />
        <KPICard
          title="Tasa de Cobranza"
          value="78%"
          trend={{ value: 5, isPositive: true }}
          icon={<TrendingUp className="h-5 w-5" />}
          variant="success"
        />
        <KPICard
          title="Días Promedio Cobro"
          value="32"
          subtitle="Objetivo: 30 días"
          icon={<Clock className="h-5 w-5" />}
          variant="warning"
        />
      </div>

      {/* Additional KPIs */}
      <div className="grid gap-4 md:grid-cols-3">
        <KPICard
          title="Facturas Vencidas"
          value="5"
          subtitle="Requieren atención"
          icon={<AlertTriangle className="h-5 w-5" />}
          variant="danger"
        />
        <KPICard
          title="Facturas Cobradas"
          value="18"
          subtitle="Este mes"
          icon={<CheckCircle2 className="h-5 w-5" />}
          variant="success"
        />
        <KPICard
          title="Próximas a Vencer"
          value="7"
          subtitle="En los próximos 7 días"
          icon={<Calendar className="h-5 w-5" />}
        />
      </div>

      {/* Report History */}
      <ReportHistorySection 
        reports={reports}
        onView={handleViewReport}
        onDelete={handleDeleteReport}
        onSendEmail={handleSendEmail}
      />

      {/* Email Validation Dialog */}
      <EmailValidationDialog
        open={emailDialogOpen}
        onOpenChange={setEmailDialogOpen}
        missingEmailContacts={missingEmailContacts}
        onConfirm={handleEmailsConfirmed}
        onCancel={() => setPendingEmailReportIds([])}
      />

      {/* Resend Confirmation Dialog */}
      <ResendConfirmationDialog
        open={resendDialogOpen}
        onOpenChange={setResendDialogOpen}
        reports={reportsToResend}
        onConfirm={handleResendConfirmed}
        onCancel={() => setPendingEmailReportIds([])}
      />
    </div>
  );
};

// Client Report Section
const ClientReportSection = () => {
  const { data: filterData } = useReportFilters();
  const { reports: dbReports, createReport, deleteReport, markAsSent } = useReportHistory('client');
  const [selectedBranch, setSelectedBranch] = useState<string>('');
  const [selectedSeller, setSelectedSeller] = useState<string>('');
  const [selectedClient, setSelectedClient] = useState<string>('');
  
  // Email validation dialog state
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [missingEmailContacts, setMissingEmailContacts] = useState<{ id: string; name: string; type: 'seller' | 'client' }[]>([]);
  const [pendingEmailReportIds, setPendingEmailReportIds] = useState<string[]>([]);
  
  // Resend confirmation dialog state
  const [resendDialogOpen, setResendDialogOpen] = useState(false);
  const [reportsToResend, setReportsToResend] = useState<{ id: string; name: string; sent_at: string; sent_to_email: string }[]>([]);

  const branches = filterData?.branches || [];
  const sellers = filterData?.sellers || [];
  const clients = filterData?.clients || [];

  // Filter sellers by selected branch
  const filteredSellers = selectedBranch 
    ? sellers.filter(s => s.branch_id === selectedBranch)
    : sellers;

  // Filter clients by selected seller
  const filteredClients = selectedSeller 
    ? clients.filter(c => c.seller_id === selectedSeller)
    : clients;

  const canGeneratePDF = selectedBranch && selectedSeller && selectedClient;

  const selectedBranchName = branches.find(b => b.id === selectedBranch)?.name;
  const selectedSellerName = sellers.find(s => s.id === selectedSeller)?.name;
  const selectedClientName = clients.find(c => c.id === selectedClient)?.name;

  const reports = dbReports.map(dbToUiReport);

  const handleResetFilters = () => {
    setSelectedBranch('');
    setSelectedSeller('');
    setSelectedClient('');
  };

  const handleGeneratePDF = async () => {
    if (!canGeneratePDF) return;
    
    await createReport.mutateAsync({
      name: `Estado de Cuenta - ${selectedClientName}`,
      type: 'client',
      filters: {
        branch: selectedBranchName,
        seller: selectedSellerName,
        client: selectedClientName,
      },
      client_id: selectedClient,
    });
    toast.success("Estado de cuenta generado exitosamente");
  };

  const handleViewReport = (report: ReportHistoryItem) => {
    toast.info(`Abriendo reporte: ${report.name}`);
  };

  const handleDeleteReport = (reportId: string) => {
    deleteReport.mutate(reportId);
  };

  const handleSendEmail = async (reportIds: string[]) => {
    const selectedReports = reports.filter(r => reportIds.includes(r.id));
    
    // Check for already sent reports
    const alreadySent = selectedReports.filter(r => r.sentAt);
    if (alreadySent.length > 0) {
      setReportsToResend(alreadySent.map(r => ({
        id: r.id,
        name: r.name,
        sent_at: r.sentAt!.toISOString(),
        sent_to_email: r.sentToEmail || '',
      })));
      setPendingEmailReportIds(reportIds);
      setResendDialogOpen(true);
      return;
    }

    await processEmailSend(reportIds);
  };

  const processEmailSend = async (reportIds: string[]) => {
    const selectedReports = reports.filter(r => reportIds.includes(r.id));
    const clientIds = [...new Set(selectedReports.map(r => r.clientId).filter(Boolean))];
    
    // Get client emails
    const { data: clientsData } = await supabase
      .from('clients')
      .select('id, name, email')
      .in('id', clientIds);

    const missingEmail = clientsData?.filter(c => !c.email) || [];
    
    if (missingEmail.length > 0) {
      setMissingEmailContacts(missingEmail.map(c => ({
        id: c.id,
        name: c.name,
        type: 'client' as const,
      })));
      setPendingEmailReportIds(reportIds);
      setEmailDialogOpen(true);
      return;
    }

    // All emails present, proceed with sending
    for (const report of selectedReports) {
      const client = clientsData?.find(c => c.id === report.clientId);
      if (client?.email) {
        await markAsSent.mutateAsync({ reportId: report.id, email: client.email });
      }
    }
    toast.success(`Enviando ${reportIds.length} estado(s) de cuenta por email`);
  };

  const handleEmailsConfirmed = async (emails: Record<string, string>) => {
    // Update client emails in database
    for (const [clientId, email] of Object.entries(emails)) {
      await supabase
        .from('clients')
        .update({ email })
        .eq('id', clientId);
    }
    toast.success("Correos guardados correctamente");
    setEmailDialogOpen(false);
    
    // Proceed with sending
    await processEmailSend(pendingEmailReportIds);
    setPendingEmailReportIds([]);
  };

  const handleResendConfirmed = async () => {
    setResendDialogOpen(false);
    await processEmailSend(pendingEmailReportIds);
    setPendingEmailReportIds([]);
  };

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex flex-wrap gap-4 items-center">
        <Select value={selectedBranch} onValueChange={(value) => {
          setSelectedBranch(value);
          setSelectedSeller('');
          setSelectedClient('');
        }}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="Seleccionar sucursal" />
          </SelectTrigger>
          <SelectContent>
            {branches.map((b) => (
              <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select 
          value={selectedSeller} 
          onValueChange={(value) => {
            setSelectedSeller(value);
            setSelectedClient('');
          }}
          disabled={!selectedBranch}
        >
          <SelectTrigger className="w-[250px]">
            <SelectValue placeholder="Seleccionar vendedor" />
          </SelectTrigger>
          <SelectContent>
            {filteredSellers.map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select 
          value={selectedClient} 
          onValueChange={setSelectedClient}
          disabled={!selectedSeller}
        >
          <SelectTrigger className="w-[250px]">
            <SelectValue placeholder="Seleccionar cliente" />
          </SelectTrigger>
          <SelectContent>
            {filteredClients.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(selectedBranch || selectedSeller || selectedClient) && (
          <Button variant="ghost" size="sm" onClick={handleResetFilters} className="gap-2">
            <RotateCcw className="h-4 w-4" />
            Limpiar filtros
          </Button>
        )}
      </div>

      {/* Report Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Generar Estado de Cuenta</CardTitle>
          <CardDescription>
            Genera un estado de cuenta detallado para enviar al cliente
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button 
            className="gap-2" 
            disabled={!canGeneratePDF || createReport.isPending}
            onClick={handleGeneratePDF}
          >
            <FileDown className="h-4 w-4" />
            Generar PDF
          </Button>
        </CardContent>
      </Card>

      {/* KPIs */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard
          title="Total Clientes Activos"
          value="156"
          subtitle="Con facturas pendientes"
          icon={<Building2 className="h-5 w-5" />}
        />
        <KPICard
          title="Saldo Total Pendiente"
          value="$2,845,670"
          icon={<DollarSign className="h-5 w-5" />}
          variant="warning"
        />
        <KPICard
          title="Clientes al Corriente"
          value="128"
          subtitle="82% del total"
          icon={<CheckCircle2 className="h-5 w-5" />}
          variant="success"
        />
        <KPICard
          title="Clientes con Atraso"
          value="28"
          subtitle="18% del total"
          icon={<AlertTriangle className="h-5 w-5" />}
          variant="danger"
        />
      </div>

      {/* Additional KPIs */}
      <div className="grid gap-4 md:grid-cols-3">
        <KPICard
          title="Promedio de Días de Pago"
          value="28 días"
          trend={{ value: 3, isPositive: false }}
          icon={<Clock className="h-5 w-5" />}
        />
        <KPICard
          title="Monto Vencido"
          value="$485,230"
          subtitle="Mayor a 30 días"
          icon={<TrendingDown className="h-5 w-5" />}
          variant="danger"
        />
        <KPICard
          title="Por Vencer (7 días)"
          value="$320,450"
          subtitle="12 facturas"
          icon={<Calendar className="h-5 w-5" />}
          variant="warning"
        />
      </div>

      {/* Report History */}
      <ReportHistorySection 
        reports={reports}
        onView={handleViewReport}
        onDelete={handleDeleteReport}
        onSendEmail={handleSendEmail}
      />

      {/* Email Validation Dialog */}
      <EmailValidationDialog
        open={emailDialogOpen}
        onOpenChange={setEmailDialogOpen}
        missingEmailContacts={missingEmailContacts}
        onConfirm={handleEmailsConfirmed}
        onCancel={() => setPendingEmailReportIds([])}
      />

      {/* Resend Confirmation Dialog */}
      <ResendConfirmationDialog
        open={resendDialogOpen}
        onOpenChange={setResendDialogOpen}
        reports={reportsToResend}
        onConfirm={handleResendConfirmed}
        onCancel={() => setPendingEmailReportIds([])}
      />
    </div>
  );
};

// Collection Manager Report Section
const ManagerReportSection = () => {
  const { data: filterData } = useReportFilters();
  const { reports: dbReports, createReport, deleteReport, markAsSent } = useReportHistory('manager');
  const [selectedBranch, setSelectedBranch] = useState<string>('');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('');

  const branches = filterData?.branches || [];

  const periodLabels: Record<string, string> = {
    week: 'Esta semana',
    month: 'Este mes',
    quarter: 'Este trimestre',
    year: 'Este año',
  };

  const canGeneratePDF = selectedBranch && selectedPeriod;

  const selectedBranchName = branches.find(b => b.id === selectedBranch)?.name;

  const reports = dbReports.map(dbToUiReport);

  const handleResetFilters = () => {
    setSelectedBranch('');
    setSelectedPeriod('');
  };

  const handleGeneratePDF = async (reportType: 'general' | 'seller' | 'branch') => {
    if (!canGeneratePDF) return;
    
    const reportNames: Record<string, string> = {
      general: 'Reporte General',
      seller: 'Reporte por Vendedor',
      branch: 'Reporte por Sucursal',
    };

    await createReport.mutateAsync({
      name: `${reportNames[reportType]} - ${selectedBranchName}`,
      type: 'manager',
      filters: {
        branch: selectedBranchName,
        period: periodLabels[selectedPeriod],
      },
    });
    toast.success("Reporte ejecutivo generado exitosamente");
  };

  const handleViewReport = (report: ReportHistoryItem) => {
    toast.info(`Abriendo reporte: ${report.name}`);
  };

  const handleDeleteReport = (reportId: string) => {
    deleteReport.mutate(reportId);
  };

  const handleSendEmail = async (reportIds: string[]) => {
    // For manager reports, just mark as sent (email to current user)
    for (const reportId of reportIds) {
      await markAsSent.mutateAsync({ reportId, email: 'manager@company.com' });
    }
    toast.success(`Enviando ${reportIds.length} reporte(s) ejecutivo(s) por email`);
  };

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex flex-wrap gap-4 items-center">
        <Select value={selectedBranch} onValueChange={setSelectedBranch}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="Seleccionar sucursal" />
          </SelectTrigger>
          <SelectContent>
            {branches.map((b) => (
              <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Seleccionar período" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="week">Esta semana</SelectItem>
            <SelectItem value="month">Este mes</SelectItem>
            <SelectItem value="quarter">Este trimestre</SelectItem>
            <SelectItem value="year">Este año</SelectItem>
          </SelectContent>
        </Select>
        {(selectedBranch || selectedPeriod) && (
          <Button variant="ghost" size="sm" onClick={handleResetFilters} className="gap-2">
            <RotateCcw className="h-4 w-4" />
            Limpiar filtros
          </Button>
        )}
      </div>

      {/* Report Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Reportes Ejecutivos</CardTitle>
          <CardDescription>
            Genera reportes consolidados para el análisis gerencial de cobranza
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            <Button 
              className="gap-2" 
              disabled={!canGeneratePDF || createReport.isPending}
              onClick={() => handleGeneratePDF('general')}
            >
              <FileDown className="h-4 w-4" />
              Reporte General PDF
            </Button>
            <Button 
              variant="outline" 
              className="gap-2"
              disabled={!canGeneratePDF || createReport.isPending}
              onClick={() => handleGeneratePDF('seller')}
            >
              <BarChart3 className="h-4 w-4" />
              Reporte por Vendedor PDF
            </Button>
            <Button 
              variant="outline" 
              className="gap-2"
              disabled={!canGeneratePDF || createReport.isPending}
              onClick={() => handleGeneratePDF('branch')}
            >
              <Building2 className="h-4 w-4" />
              Reporte por Sucursal PDF
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Executive KPIs */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard
          title="Cobranza del Período"
          value="$1,245,890"
          trend={{ value: 12, isPositive: true }}
          icon={<DollarSign className="h-5 w-5" />}
          variant="success"
        />
        <KPICard
          title="Meta de Cobranza"
          value="85%"
          subtitle="Objetivo: $1,500,000"
          icon={<BarChart3 className="h-5 w-5" />}
        />
        <KPICard
          title="Cartera Total"
          value="$4,320,560"
          subtitle="Total por cobrar"
          icon={<DollarSign className="h-5 w-5" />}
        />
        <KPICard
          title="Eficiencia de Cobranza"
          value="92%"
          trend={{ value: 8, isPositive: true }}
          icon={<TrendingUp className="h-5 w-5" />}
          variant="success"
        />
      </div>

      {/* Detailed KPIs */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard
          title="Facturas Emitidas"
          value="145"
          subtitle="Este período"
          icon={<FileText className="h-5 w-5" />}
        />
        <KPICard
          title="Facturas Cobradas"
          value="98"
          subtitle="68% del total"
          icon={<CheckCircle2 className="h-5 w-5" />}
          variant="success"
        />
        <KPICard
          title="Facturas Vencidas"
          value="23"
          subtitle="$485,230 total"
          icon={<AlertTriangle className="h-5 w-5" />}
          variant="danger"
        />
        <KPICard
          title="Tiempo Promedio Cobro"
          value="28 días"
          subtitle="Objetivo: 25 días"
          icon={<Clock className="h-5 w-5" />}
          variant="warning"
        />
      </div>

      {/* Team Performance */}
      <div className="grid gap-4 md:grid-cols-3">
        <KPICard
          title="Mejor Vendedor"
          value="Juan Pérez"
          subtitle="$320,450 cobrados"
          icon={<UserCheck className="h-5 w-5" />}
          variant="success"
        />
        <KPICard
          title="Vendedores Activos"
          value="8"
          subtitle="Con facturas asignadas"
          icon={<Users className="h-5 w-5" />}
        />
        <KPICard
          title="Sucursales Activas"
          value="3"
          icon={<Building2 className="h-5 w-5" />}
        />
      </div>

      {/* Report History */}
      <ReportHistorySection 
        reports={reports}
        onView={handleViewReport}
        onDelete={handleDeleteReport}
        onSendEmail={handleSendEmail}
      />
    </div>
  );
};

export default function Reportes() {
  return (
    <CobranzaLayout 
      title="Reportes de Cobranza" 
      subtitle="Genera y envía reportes a vendedores, clientes y responsables"
    >
      <Tabs defaultValue="vendedores" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 lg:w-auto lg:inline-flex">
          <TabsTrigger value="vendedores" className="gap-2">
            <Users className="h-4 w-4" />
            <span className="hidden sm:inline">Vendedores</span>
          </TabsTrigger>
          <TabsTrigger value="clientes" className="gap-2">
            <Building2 className="h-4 w-4" />
            <span className="hidden sm:inline">Clientes</span>
          </TabsTrigger>
          <TabsTrigger value="responsable" className="gap-2">
            <UserCheck className="h-4 w-4" />
            <span className="hidden sm:inline">Responsable</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="vendedores">
          <SellerReportSection />
        </TabsContent>

        <TabsContent value="clientes">
          <ClientReportSection />
        </TabsContent>

        <TabsContent value="responsable">
          <ManagerReportSection />
        </TabsContent>
      </Tabs>
    </CobranzaLayout>
  );
}
