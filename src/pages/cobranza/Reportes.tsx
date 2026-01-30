import { useState, useEffect } from "react";
import { CobranzaLayout } from "@/components/layout/CobranzaLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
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
  Loader2,
} from "lucide-react";
import { useReportFilters } from "@/hooks/useReportFilters";
import { useReportHistory, ReportHistoryRecord } from "@/hooks/useReportHistory";
import { useSellerKPIs, useClientKPIs, useManagerKPIs, formatCurrencyKPI, formatFullCurrency } from "@/hooks/useReportKPIs";
import { ReportHistorySection, ReportHistoryItem } from "@/components/cobranza/ReportHistorySection";
import { EmailValidationDialog } from "@/components/cobranza/EmailValidationDialog";
import { ResendConfirmationDialog } from "@/components/cobranza/ResendConfirmationDialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { generateSellerCollectionReport } from "@/utils/generateSellerCollectionReport";
import { generateClientAccountStatement } from "@/utils/generateClientAccountStatement";
import { generateGeneralCollectionReport } from "@/utils/generateGeneralCollectionReport";
import { generateKPIsCollectionReport } from "@/utils/generateKPIsCollectionReport";
import { useCompanySettings } from "@/hooks/useCompanySettings";
import { useAuth } from "@/contexts/AuthContext";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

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
  
  // KPIs with real data
  const { data: kpis, isLoading: kpisLoading } = useSellerKPIs(
    selectedBranch || undefined, 
    selectedSeller || undefined
  );
  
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

  // Company settings for logo
  const { settings: companySettings } = useCompanySettings();
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGeneratePDF = async () => {
    if (!canGeneratePDF || !selectedSellerName) return;
    
    setIsGenerating(true);
    try {
      // Get logo as base64 - use company settings or fallback to default Power Tech logo
      let logoBase64: string | undefined;
      const logoUrl = companySettings?.logo_url || '/lovable-uploads/logo-power-tech.png';
      
      try {
        const response = await fetch(logoUrl);
        const blob = await response.blob();
        logoBase64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
      } catch (e) {
        console.warn('Could not load company logo:', e);
      }

      // Generate the PDF
      const fileName = await generateSellerCollectionReport(
        selectedSeller,
        selectedSellerName,
        logoBase64
      );

      // Save to report history
      await createReport.mutateAsync({
        name: `Reporte Vendedor - ${selectedSellerName}`,
        type: 'seller',
        filters: {
          branch: selectedBranchName,
          seller: selectedSellerName,
        },
        seller_id: selectedSeller,
      });
      
      toast.success(`Reporte generado: ${fileName}`);
    } catch (error) {
      console.error('Error generating report:', error);
      toast.error('Error al generar el reporte');
    } finally {
      setIsGenerating(false);
    }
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
            disabled={!canGeneratePDF || isGenerating}
            onClick={handleGeneratePDF}
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="h-4 w-4" />
            )}
            {isGenerating ? 'Generando...' : 'Generar PDF'}
          </Button>
        </CardContent>
      </Card>

      {/* KPIs - Real Data */}
      {kpisLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24" />)}
        </div>
      ) : kpis && (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <KPICard
              title="Facturas Asignadas"
              value={kpis.totalInvoices.toString()}
              subtitle={`${kpis.totalPending} pendientes`}
              icon={<FileText className="h-5 w-5" />}
            />
            <KPICard
              title="Monto por Cobrar"
              value={formatCurrencyKPI(kpis.totalPendingAmount)}
              subtitle={kpis.totalPendingAmountUSD > 0 ? `+ ${formatCurrencyKPI(kpis.totalPendingAmountUSD, 'USD')}` : undefined}
              icon={<DollarSign className="h-5 w-5" />}
              variant="warning"
            />
            <KPICard
              title="Tasa de Cobranza"
              value={`${kpis.collectionRate}%`}
              trend={kpis.collectionRateTrend !== null ? { value: kpis.collectionRateTrend, isPositive: kpis.collectionRateTrend >= 0 } : undefined}
              icon={<TrendingUp className="h-5 w-5" />}
              variant={kpis.collectionRate >= 70 ? 'success' : kpis.collectionRate >= 50 ? 'warning' : 'danger'}
            />
            <KPICard
              title="Días Promedio Cobro"
              value={kpis.avgCollectionDays.toString()}
              subtitle="días promedio"
              icon={<Clock className="h-5 w-5" />}
              variant={kpis.avgCollectionDays <= 30 ? 'success' : 'warning'}
            />
          </div>

          {/* Additional KPIs */}
          <div className="grid gap-4 md:grid-cols-3">
            <KPICard
              title="Facturas Vencidas"
              value={kpis.overdueCount.toString()}
              subtitle="Requieren atención"
              icon={<AlertTriangle className="h-5 w-5" />}
              variant={kpis.overdueCount > 0 ? 'danger' : 'success'}
            />
            <KPICard
              title="Cobrado Este Mes"
              value={formatCurrencyKPI(kpis.collectedThisMonth)}
              subtitle={kpis.collectedThisMonthUSD > 0 ? `+ ${formatCurrencyKPI(kpis.collectedThisMonthUSD, 'USD')}` : `${kpis.paidThisMonth} facturas`}
              icon={<CheckCircle2 className="h-5 w-5" />}
              variant="success"
            />
            <KPICard
              title="Próximas a Vencer"
              value={kpis.dueSoon.toString()}
              subtitle="En los próximos 7 días"
              icon={<Calendar className="h-5 w-5" />}
              variant={kpis.dueSoon > 0 ? 'warning' : 'default'}
            />
          </div>
        </>
      )}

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
  
  // KPIs with real data
  const { data: kpis, isLoading: kpisLoading } = useClientKPIs(
    selectedBranch || undefined,
    selectedSeller || undefined,
    selectedClient || undefined
  );
  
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

  // Company settings for logo
  const { settings: companySettings } = useCompanySettings();
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGeneratePDF = async () => {
    if (!canGeneratePDF || !selectedClientName) return;
    
    setIsGenerating(true);
    try {
      // Get logo as base64 - use company settings or fallback to default Power Tech logo
      let logoBase64: string | undefined;
      const logoUrl = companySettings?.logo_url || '/lovable-uploads/logo-power-tech.png';
      
      try {
        const response = await fetch(logoUrl);
        const blob = await response.blob();
        logoBase64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
      } catch (e) {
        console.warn('Could not load company logo:', e);
      }

      // Generate the PDF
      const fileName = await generateClientAccountStatement(
        selectedClient,
        selectedClientName,
        logoBase64
      );

      // Save to report history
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
      
      toast.success(`Estado de cuenta generado: ${fileName}`);
    } catch (error) {
      console.error('Error generating report:', error);
      toast.error('Error al generar el estado de cuenta');
    } finally {
      setIsGenerating(false);
    }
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
            disabled={!canGeneratePDF || isGenerating}
            onClick={handleGeneratePDF}
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="h-4 w-4" />
            )}
            {isGenerating ? 'Generando...' : 'Generar PDF'}
          </Button>
        </CardContent>
      </Card>

      {/* KPIs - Real Data */}
      {kpisLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24" />)}
        </div>
      ) : kpis && (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <KPICard
              title="Clientes Activos"
              value={kpis.totalActiveClients.toString()}
              subtitle="Con facturas pendientes"
              icon={<Building2 className="h-5 w-5" />}
            />
            <KPICard
              title="Saldo Total Pendiente"
              value={formatCurrencyKPI(kpis.totalPendingBalance)}
              subtitle={kpis.totalPendingBalanceUSD > 0 ? `+ ${formatCurrencyKPI(kpis.totalPendingBalanceUSD, 'USD')}` : undefined}
              icon={<DollarSign className="h-5 w-5" />}
              variant="warning"
            />
            <KPICard
              title="Clientes al Corriente"
              value={kpis.clientsOnTime.toString()}
              subtitle={`${kpis.clientsOnTimePercent}% del total`}
              icon={<CheckCircle2 className="h-5 w-5" />}
              variant="success"
            />
            <KPICard
              title="Clientes con Atraso"
              value={kpis.clientsOverdue.toString()}
              subtitle={`${kpis.clientsOverduePercent}% del total`}
              icon={<AlertTriangle className="h-5 w-5" />}
              variant={kpis.clientsOverdue > 0 ? 'danger' : 'success'}
            />
          </div>

          {/* Additional KPIs */}
          <div className="grid gap-4 md:grid-cols-3">
            <KPICard
              title="Promedio de Días de Pago"
              value={`${kpis.avgPaymentDays} días`}
              trend={kpis.avgPaymentDaysTrend !== null ? { value: kpis.avgPaymentDaysTrend, isPositive: kpis.avgPaymentDaysTrend < 0 } : undefined}
              icon={<Clock className="h-5 w-5" />}
              variant={kpis.avgPaymentDays <= 30 ? 'success' : 'warning'}
            />
            <KPICard
              title="Monto Vencido"
              value={formatCurrencyKPI(kpis.overdueAmount)}
              subtitle={kpis.overdueAmountUSD > 0 ? `+ ${formatCurrencyKPI(kpis.overdueAmountUSD, 'USD')}` : 'Total vencido'}
              icon={<TrendingDown className="h-5 w-5" />}
              variant={kpis.overdueAmount > 0 ? 'danger' : 'success'}
            />
            <KPICard
              title="Por Vencer (7 días)"
              value={formatCurrencyKPI(kpis.dueSoonAmount)}
              subtitle={`${kpis.dueSoonCount} facturas`}
              icon={<Calendar className="h-5 w-5" />}
              variant={kpis.dueSoonCount > 0 ? 'warning' : 'default'}
            />
          </div>
        </>
      )}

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
  const { isAdmin } = useAuth();
  const { settings: companySettings } = useCompanySettings();
  
  // Branch selection dialog for "Reporte por Sucursal"
  const [branchDialogOpen, setBranchDialogOpen] = useState(false);
  const [branchForReport, setBranchForReport] = useState<string>('');
  
  // Loading states
  const [isGeneratingGeneral, setIsGeneratingGeneral] = useState(false);
  const [isGeneratingBranch, setIsGeneratingBranch] = useState(false);
  const [isGeneratingKPIs, setIsGeneratingKPIs] = useState(false);

  // KPIs with real data
  const { data: kpis, isLoading: kpisLoading } = useManagerKPIs(
    selectedBranch || undefined,
    selectedPeriod || 'month'
  );

  const branches = filterData?.branches || [];

  const periodLabels: Record<string, string> = {
    week: 'Esta semana',
    month: 'Este mes',
    quarter: 'Este trimestre',
    year: 'Este año',
  };

  const selectedBranchName = branches.find(b => b.id === selectedBranch)?.name;

  const reports = dbReports.map(dbToUiReport);

  const handleResetFilters = () => {
    setSelectedBranch('');
    setSelectedPeriod('');
  };

  // Get logo as base64
  const getLogoBase64 = async (): Promise<string | undefined> => {
    const logoUrl = companySettings?.logo_url || '/lovable-uploads/logo-power-tech.png';
    try {
      const response = await fetch(logoUrl);
      const blob = await response.blob();
      return new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });
    } catch (e) {
      console.warn('Could not load company logo:', e);
      return undefined;
    }
  };

  // Generate General Report (all sellers from all branches)
  const handleGenerateGeneralReport = async () => {
    setIsGeneratingGeneral(true);
    try {
      const logoBase64 = await getLogoBase64();
      const fileName = await generateGeneralCollectionReport(logoBase64);
      
      await createReport.mutateAsync({
        name: 'Reporte General de Cobranza',
        type: 'manager',
        filters: {
          reportType: 'general',
        },
      });
      
      toast.success(`Reporte generado: ${fileName}`);
    } catch (error) {
      console.error('Error generating general report:', error);
      toast.error('Error al generar el reporte');
    } finally {
      setIsGeneratingGeneral(false);
    }
  };

  // Open dialog to select branch for branch report
  const handleOpenBranchDialog = () => {
    setBranchForReport('');
    setBranchDialogOpen(true);
  };

  // Generate Branch Report (sellers from selected branch only)
  const handleGenerateBranchReport = async () => {
    if (!branchForReport) return;
    
    setBranchDialogOpen(false);
    setIsGeneratingBranch(true);
    
    try {
      const logoBase64 = await getLogoBase64();
      const branchName = branches.find(b => b.id === branchForReport)?.name || 'Sucursal';
      const fileName = await generateGeneralCollectionReport(logoBase64, branchForReport);
      
      await createReport.mutateAsync({
        name: `Reporte por Sucursal - ${branchName}`,
        type: 'manager',
        filters: {
          reportType: 'branch',
          branch: branchName,
        },
      });
      
      toast.success(`Reporte generado: ${fileName}`);
    } catch (error) {
      console.error('Error generating branch report:', error);
      toast.error('Error al generar el reporte');
    } finally {
      setIsGeneratingBranch(false);
      setBranchForReport('');
    }
  };

  // Generate KPIs Report
  const handleGenerateKPIsReport = async () => {
    setIsGeneratingKPIs(true);
    try {
      const logoBase64 = await getLogoBase64();
      const fileName = await generateKPIsCollectionReport(logoBase64);
      
      await createReport.mutateAsync({
        name: 'Reporte KPIs de Cobranza',
        type: 'manager',
        filters: {
          reportType: 'kpis',
        },
      });
      
      toast.success(`Reporte generado: ${fileName}`);
    } catch (error) {
      console.error('Error generating KPIs report:', error);
      toast.error('Error al generar el reporte');
    } finally {
      setIsGeneratingKPIs(false);
    }
  };

  const handleViewReport = (report: ReportHistoryItem) => {
    toast.info(`Abriendo reporte: ${report.name}`);
  };

  const handleDeleteReport = (reportId: string) => {
    deleteReport.mutate(reportId);
  };

  const handleSendEmail = async (reportIds: string[]) => {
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
              disabled={isGeneratingGeneral}
              onClick={handleGenerateGeneralReport}
            >
              {isGeneratingGeneral ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}
              {isGeneratingGeneral ? 'Generando...' : 'Reporte General'}
            </Button>
            <Button 
              variant="outline" 
              className="gap-2"
              disabled={isGeneratingBranch}
              onClick={handleOpenBranchDialog}
            >
              {isGeneratingBranch ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Building2 className="h-4 w-4" />
              )}
              {isGeneratingBranch ? 'Generando...' : 'Reporte por Sucursal'}
            </Button>
            {isAdmin && (
              <Button 
                variant="outline" 
                className="gap-2"
                disabled={isGeneratingKPIs}
                onClick={handleGenerateKPIsReport}
              >
                {isGeneratingKPIs ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <BarChart3 className="h-4 w-4" />
                )}
                {isGeneratingKPIs ? 'Generando...' : 'Reporte KPIs Cobranza'}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Branch Selection Dialog */}
      <Dialog open={branchDialogOpen} onOpenChange={setBranchDialogOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Seleccionar Sucursal</DialogTitle>
            <DialogDescription>
              Selecciona la sucursal para generar el reporte de cobranza
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Select value={branchForReport} onValueChange={setBranchForReport}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Seleccionar sucursal" />
              </SelectTrigger>
              <SelectContent>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBranchDialogOpen(false)}>
              Cancelar
            </Button>
            <Button 
              onClick={handleGenerateBranchReport}
              disabled={!branchForReport}
            >
              Generar Reporte
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Executive KPIs - Real Data */}
      {kpisLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24" />)}
        </div>
      ) : kpis && (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <KPICard
              title="Cobranza del Período"
              value={formatCurrencyKPI(kpis.collectedThisPeriod)}
              subtitle={kpis.collectedThisPeriodUSD > 0 ? `+ ${formatCurrencyKPI(kpis.collectedThisPeriodUSD, 'USD')}` : undefined}
              trend={kpis.collectionTrend !== null ? { value: kpis.collectionTrend, isPositive: kpis.collectionTrend >= 0 } : undefined}
              icon={<DollarSign className="h-5 w-5" />}
              variant="success"
            />
            <KPICard
              title="Facturas Cobradas"
              value={`${kpis.invoicesPaidPercent}%`}
              subtitle={`${kpis.invoicesPaid} de ${kpis.invoicesPaid + kpis.invoicesOverdue} facturas`}
              icon={<BarChart3 className="h-5 w-5" />}
              variant={kpis.invoicesPaidPercent >= 70 ? 'success' : 'warning'}
            />
            <KPICard
              title="Cartera Total"
              value={formatCurrencyKPI(kpis.totalPortfolio)}
              subtitle={kpis.totalPortfolioUSD > 0 ? `+ ${formatCurrencyKPI(kpis.totalPortfolioUSD, 'USD')}` : 'Total por cobrar'}
              icon={<DollarSign className="h-5 w-5" />}
            />
            <KPICard
              title="Eficiencia de Cobranza"
              value={`${kpis.collectionEfficiency}%`}
              subtitle="Pagos a tiempo"
              trend={kpis.efficiencyTrend !== null ? { value: kpis.efficiencyTrend, isPositive: kpis.efficiencyTrend >= 0 } : undefined}
              icon={<TrendingUp className="h-5 w-5" />}
              variant={kpis.collectionEfficiency >= 80 ? 'success' : kpis.collectionEfficiency >= 60 ? 'warning' : 'danger'}
            />
          </div>

          {/* Detailed KPIs */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <KPICard
              title="Facturas Emitidas"
              value={kpis.invoicesIssued.toString()}
              subtitle="Este período"
              icon={<FileText className="h-5 w-5" />}
            />
            <KPICard
              title="Facturas Cobradas"
              value={kpis.invoicesPaid.toString()}
              subtitle={`${kpis.invoicesPaidPercent}% del total`}
              icon={<CheckCircle2 className="h-5 w-5" />}
              variant="success"
            />
            <KPICard
              title="Facturas Vencidas"
              value={kpis.invoicesOverdue.toString()}
              subtitle={formatCurrencyKPI(kpis.overdueAmount)}
              icon={<AlertTriangle className="h-5 w-5" />}
              variant={kpis.invoicesOverdue > 0 ? 'danger' : 'success'}
            />
            <KPICard
              title="Tiempo Promedio Cobro"
              value={`${kpis.avgCollectionDays} días`}
              subtitle="Promedio general"
              icon={<Clock className="h-5 w-5" />}
              variant={kpis.avgCollectionDays <= 30 ? 'success' : 'warning'}
            />
          </div>

          {/* Team Performance */}
          <div className="grid gap-4 md:grid-cols-3">
            <KPICard
              title="Mejor Vendedor"
              value={kpis.topSeller?.name || 'Sin datos'}
              subtitle={kpis.topSeller ? formatFullCurrency(kpis.topSeller.amount) + ' cobrados' : undefined}
              icon={<UserCheck className="h-5 w-5" />}
              variant={kpis.topSeller ? 'success' : 'default'}
            />
            <KPICard
              title="Vendedores Activos"
              value={kpis.activeSellers.toString()}
              subtitle="Con facturas asignadas"
              icon={<Users className="h-5 w-5" />}
            />
            <KPICard
              title="Sucursales Activas"
              value={kpis.activeBranches.toString()}
              subtitle="Con cartera"
              icon={<Building2 className="h-5 w-5" />}
            />
          </div>
        </>
      )}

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
