import { CobranzaLayout } from "@/components/layout/CobranzaLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useInvoices } from "@/hooks/useInvoices";
import { FileText, AlertTriangle, CheckCircle, Clock, DollarSign } from "lucide-react";
import { formatCurrency } from "@/types";
import { Skeleton } from "@/components/ui/skeleton";

const CobranzaDashboard = () => {
  const { data: invoices, isLoading } = useInvoices();

  const stats = {
    total: invoices?.length || 0,
    pending: invoices?.filter(i => i.payment_status === 'pending').length || 0,
    partial: invoices?.filter(i => i.payment_status === 'partial').length || 0,
    paid: invoices?.filter(i => i.payment_status === 'paid').length || 0,
    overdue: invoices?.filter(i => i.payment_status === 'overdue').length || 0,
    totalAmount: invoices?.reduce((acc, i) => acc + (i.amount || 0), 0) || 0,
    pendingAmount: invoices?.filter(i => i.payment_status !== 'paid').reduce((acc, i) => acc + (i.amount || 0), 0) || 0,
  };

  const statCards = [
    {
      title: "Total Facturas",
      value: stats.total,
      icon: FileText,
      color: "text-blue-600",
      bgColor: "bg-blue-100",
    },
    {
      title: "Pendientes",
      value: stats.pending,
      icon: Clock,
      color: "text-yellow-600",
      bgColor: "bg-yellow-100",
    },
    {
      title: "Vencidas",
      value: stats.overdue,
      icon: AlertTriangle,
      color: "text-red-600",
      bgColor: "bg-red-100",
    },
    {
      title: "Pagadas",
      value: stats.paid,
      icon: CheckCircle,
      color: "text-green-600",
      bgColor: "bg-green-100",
    },
  ];

  if (isLoading) {
    return (
      <CobranzaLayout title="Dashboard" subtitle="Resumen del sistema de cobranza">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-8 rounded-full" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
      </CobranzaLayout>
    );
  }

  return (
    <CobranzaLayout title="Dashboard" subtitle="Resumen del sistema de cobranza">
      <div className="space-y-6">
        {/* Stats Cards */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {statCards.map((stat) => (
            <Card key={stat.title}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {stat.title}
                </CardTitle>
                <div className={`p-2 rounded-full ${stat.bgColor}`}>
                  <stat.icon className={`h-4 w-4 ${stat.color}`} />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stat.value}</div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Amount Cards */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Monto Total Facturado
              </CardTitle>
              <div className="p-2 rounded-full bg-primary/10">
                <DollarSign className="h-4 w-4 text-primary" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(stats.totalAmount, "MXN")}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Monto Por Cobrar
              </CardTitle>
              <div className="p-2 rounded-full bg-orange-100">
                <DollarSign className="h-4 w-4 text-orange-600" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">
                {formatCurrency(stats.pendingAmount, "MXN")}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Recent Invoices Placeholder */}
        <Card>
          <CardHeader>
            <CardTitle>Facturas Recientes</CardTitle>
          </CardHeader>
          <CardContent>
            {invoices && invoices.length > 0 ? (
              <div className="space-y-2">
                {invoices.slice(0, 5).map((invoice) => (
                  <div 
                    key={invoice.id} 
                    className="flex items-center justify-between p-3 rounded-lg border"
                  >
                    <div>
                      <p className="font-medium">{invoice.invoice_number}</p>
                      <p className="text-sm text-muted-foreground">
                        {invoice.contact?.business_name || invoice.contact?.name || "Sin cliente"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium">{formatCurrency(invoice.amount, invoice.currency)}</p>
                      <span className={`text-xs px-2 py-1 rounded-full ${
                        invoice.payment_status === 'paid' 
                          ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400'
                          : invoice.payment_status === 'overdue'
                          ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400'
                          : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400'
                      }`}>
                        {invoice.payment_status === 'paid' ? 'Pagada' : 
                         invoice.payment_status === 'overdue' ? 'Vencida' : 'Pendiente'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">
                No hay facturas registradas aún
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </CobranzaLayout>
  );
};

export default CobranzaDashboard;
