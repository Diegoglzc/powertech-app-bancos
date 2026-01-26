import { useState, useMemo } from "react";
import { CobranzaLayout } from "@/components/layout/CobranzaLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useInvoices } from "@/hooks/useInvoices";
import { useBranches } from "@/hooks/useBranches";
import { useVendedores } from "@/hooks/useVendedores";
import { 
  Plus, 
  DollarSign, 
  TrendingUp, 
  Clock, 
  CheckCircle,
  Filter
} from "lucide-react";
import { formatCurrency } from "@/types";
import { Skeleton } from "@/components/ui/skeleton";
import { format, isAfter, startOfMonth, endOfMonth } from "date-fns";
import { es } from "date-fns/locale";
import { InvoiceForm } from "@/components/cobranza/InvoiceForm";

const CobranzaDashboard = () => {
  const { data: invoices = [], isLoading } = useInvoices();
  const { data: branches = [] } = useBranches();
  const { vendedores } = useVendedores();

  const [filterBranch, setFilterBranch] = useState("all");
  const [filterSeller, setFilterSeller] = useState("all");
  const [isFormOpen, setIsFormOpen] = useState(false);

  // Filter invoices based on selected filters
  const filteredInvoices = useMemo(() => {
    return invoices.filter((invoice) => {
      if (filterBranch !== "all" && invoice.branch_id !== filterBranch) return false;
      if (filterSeller !== "all" && invoice.collaborator_id !== filterSeller) return false;
      return true;
    });
  }, [invoices, filterBranch, filterSeller]);

  // Calculate stats from filtered invoices
  const stats = useMemo(() => {
    const now = new Date();
    const monthStart = startOfMonth(now);
    const monthEnd = endOfMonth(now);

    const pendingInvoices = filteredInvoices.filter(
      (i) => i.payment_status !== "paid"
    );
    const overdueInvoices = pendingInvoices.filter(
      (i) => new Date(i.due_date) < now
    );
    const upcomingInvoices = pendingInvoices.filter(
      (i) => new Date(i.due_date) >= now
    );
    const paidInvoices = filteredInvoices.filter(
      (i) => i.payment_status === "paid"
    );

    // Paid this month
    const paidThisMonth = paidInvoices.filter((i) => {
      const paidDate = i.collection_date ? new Date(i.collection_date) : null;
      if (!paidDate) return false;
      return paidDate >= monthStart && paidDate <= monthEnd;
    });
    const paidThisMonthAmount = paidThisMonth.reduce(
      (acc, i) => acc + (i.amount || 0),
      0
    );

    // Total pending amount
    const totalPendingAmount = pendingInvoices.reduce(
      (acc, i) => acc + (i.amount || 0),
      0
    );

    // Collection rate (last 30 days)
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const recentInvoices = filteredInvoices.filter(
      (i) => new Date(i.issue_date) >= thirtyDaysAgo
    );
    const recentPaid = recentInvoices.filter((i) => i.payment_status === "paid");
    const collectionRate =
      recentInvoices.length > 0
        ? Math.round((recentPaid.length / recentInvoices.length) * 100)
        : 0;

    return {
      totalPending: totalPendingAmount,
      paidThisMonth: paidThisMonthAmount,
      overdueCount: overdueInvoices.length,
      collectionRate,
      // For status breakdown
      paidCount: paidInvoices.length,
      upcomingCount: upcomingInvoices.length,
      overdueInvoices,
      inReviewCount: 0, // Simplified - would need to check client flags separately
    };
  }, [filteredInvoices]);

  // Top clients with pending amounts
  const topClients = useMemo(() => {
    const clientMap = new Map<
      string,
      { name: string; count: number; amount: number }
    >();

    filteredInvoices
      .filter((i) => i.payment_status !== "paid")
      .forEach((invoice) => {
        const clientName = invoice.client?.name || invoice.contact?.name || "Sin cliente";
        const clientId = invoice.client_id || invoice.contact_id || "unknown";

        if (clientMap.has(clientId)) {
          const existing = clientMap.get(clientId)!;
          existing.count += 1;
          existing.amount += invoice.amount || 0;
        } else {
          clientMap.set(clientId, {
            name: clientName,
            count: 1,
            amount: invoice.amount || 0,
          });
        }
      });

    return Array.from(clientMap.values())
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }, [filteredInvoices]);

  // Recent invoices
  const recentInvoices = useMemo(() => {
    return [...filteredInvoices]
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      .slice(0, 10);
  }, [filteredInvoices]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "paid":
        return (
          <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">
            <CheckCircle className="h-3 w-3 mr-1" />
            Pagada
          </Badge>
        );
      case "overdue":
        return (
          <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">
            <Clock className="h-3 w-3 mr-1" />
            Vencida
          </Badge>
        );
      default:
        return (
          <Badge className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400">
            <Clock className="h-3 w-3 mr-1" />
            Pendiente
          </Badge>
        );
    }
  };

  // Determine actual status based on due date
  const getActualStatus = (invoice: any) => {
    if (invoice.payment_status === "paid") return "paid";
    const now = new Date();
    if (new Date(invoice.due_date) < now) return "overdue";
    return "pending";
  };

  if (isLoading) {
    return (
      <CobranzaLayout
        title="Dashboard de Cobranza"
        subtitle="Resumen general de cobranza"
      >
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <Card key={i}>
                <CardHeader className="pb-2">
                  <Skeleton className="h-4 w-24" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-8 w-32" />
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </CobranzaLayout>
    );
  }

  const currentMonth = format(new Date(), "MMMM", { locale: es });

  return (
    <CobranzaLayout
      title="Dashboard de Cobranza"
      subtitle="Resumen general de cobranza"
      actions={
        <Button onClick={() => setIsFormOpen(true)} className="bg-accent text-accent-foreground hover:bg-accent/90">
          <Plus className="h-4 w-4 mr-2" />
          Nueva Factura
        </Button>
      }
    >
      <div className="space-y-6">
        {/* Filters */}
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center gap-4">
              <Filter className="h-5 w-5 text-muted-foreground" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
                <div className="space-y-1">
                  <label className="text-sm font-medium">Sucursal</label>
                  <Select value={filterBranch} onValueChange={setFilterBranch}>
                    <SelectTrigger>
                      <SelectValue placeholder="Todas las sucursales" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas las sucursales</SelectItem>
                      {branches.map((branch) => (
                        <SelectItem key={branch.id} value={branch.id}>
                          {branch.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium">Vendedor</label>
                  <Select value={filterSeller} onValueChange={setFilterSeller}>
                    <SelectTrigger>
                      <SelectValue placeholder="Todos los vendedores" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos los vendedores</SelectItem>
                      {vendedores.map((vendedor) => (
                        <SelectItem key={vendedor.id} value={vendedor.id}>
                          {vendedor.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Main Stats - 4 cards */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Pendiente
              </CardTitle>
              <div className="p-2 rounded-full bg-primary/10">
                <DollarSign className="h-4 w-4 text-primary" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(stats.totalPending, "MXN")}
              </div>
              <p className="text-xs text-muted-foreground">Facturas por cobrar</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Cobrado Este Mes
              </CardTitle>
              <div className="p-2 rounded-full bg-blue-100">
                <TrendingUp className="h-4 w-4 text-blue-600" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(stats.paidThisMonth, "MXN")}
              </div>
              <p className="text-xs text-muted-foreground capitalize">
                Cobrado en {currentMonth}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Facturas Vencidas
              </CardTitle>
              <div className="p-2 rounded-full bg-orange-100">
                <Clock className="h-4 w-4 text-orange-600" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.overdueCount}</div>
              <p className="text-xs text-muted-foreground">Requieren atención</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Tasa de Cobranza
              </CardTitle>
              <div className="p-2 rounded-full bg-green-100">
                <CheckCircle className="h-4 w-4 text-green-600" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.collectionRate}%</div>
              <p className="text-xs text-muted-foreground">Últimos 30 días</p>
            </CardContent>
          </Card>
        </div>

        {/* Status breakdown + Top clients */}
        <div className="grid gap-6 md:grid-cols-2">
          {/* Facturas por Estado */}
          <Card>
            <CardHeader>
              <CardTitle>Facturas por Estado</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-green-500" />
                  <span>Cobradas</span>
                </div>
                <span className="font-medium">{stats.paidCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-yellow-500" />
                  <span>Por vencer</span>
                </div>
                <span className="font-medium">{stats.upcomingCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-red-500" />
                  <span>Vencidas</span>
                </div>
                <span className="font-medium">{stats.overdueCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-orange-400" />
                  <span>En revisión</span>
                </div>
                <span className="font-medium">{stats.inReviewCount}</span>
              </div>
            </CardContent>
          </Card>

          {/* Top Clientes - Pendientes */}
          <Card>
            <CardHeader>
              <CardTitle>Top Clientes - Pendientes</CardTitle>
            </CardHeader>
            <CardContent>
              {topClients.length > 0 ? (
                <div className="space-y-4">
                  {topClients.map((client, index) => (
                    <div key={index} className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{client.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {client.count} factura{client.count !== 1 ? "s" : ""}
                        </p>
                      </div>
                      <span className="font-medium">
                        {formatCurrency(client.amount, "MXN")}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-4">
                  No hay facturas pendientes
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Recent Invoices Table */}
        <Card>
          <CardHeader>
            <CardTitle>Facturas Recientes</CardTitle>
          </CardHeader>
          <CardContent>
            {recentInvoices.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-left text-sm text-muted-foreground border-b">
                      <th className="pb-3 pr-4 font-medium">Factura</th>
                      <th className="pb-3 px-4 font-medium">Cliente</th>
                      <th className="pb-3 px-4 font-medium text-right">Monto</th>
                      <th className="pb-3 px-4 font-medium">Vencimiento</th>
                      <th className="pb-3 pl-4 font-medium text-right">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentInvoices.map((invoice) => (
                      <tr
                        key={invoice.id}
                        className="border-b last:border-0 hover:bg-muted/50"
                      >
                        <td className="py-3 pr-4 font-medium">
                          {invoice.invoice_number}
                        </td>
                        <td className="py-3 px-4">
                          {invoice.client?.name || invoice.contact?.name || "Sin cliente"}
                        </td>
                        <td className="py-3 px-4 text-right font-medium">
                          {formatCurrency(invoice.amount, invoice.currency)}
                        </td>
                        <td className="py-3 px-4">
                          {format(new Date(invoice.due_date), "dd MMM yyyy", {
                            locale: es,
                          })}
                        </td>
                        <td className="py-3 pl-4 text-right">
                          {getStatusBadge(getActualStatus(invoice))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">
                No hay facturas registradas aún
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Invoice Form Dialog */}
      {isFormOpen && (
        <InvoiceForm open={isFormOpen} onOpenChange={setIsFormOpen} />
      )}
    </CobranzaLayout>
  );
};

export default CobranzaDashboard;
