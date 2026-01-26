import { useParams, useNavigate } from "react-router-dom";
import { CobranzaLayout } from "@/components/layout/CobranzaLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useInvoice } from "@/hooks/useInvoices";
import { formatCurrency } from "@/types";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ArrowLeft, FileText, Calendar, Building2, User, DollarSign } from "lucide-react";

const FacturaDetalle = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: invoice, isLoading, isError } = useInvoice(id || null);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "paid":
        return <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">Pagada</Badge>;
      case "overdue":
        return <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">Vencida</Badge>;
      case "pending":
      default:
        return <Badge className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400">Pendiente</Badge>;
    }
  };

  if (isLoading) {
    return (
      <CobranzaLayout title="Detalle de Factura" subtitle="Cargando...">
        <Card>
          <CardContent className="py-8">
            <div className="space-y-4">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </CobranzaLayout>
    );
  }

  if (isError || !invoice) {
    return (
      <CobranzaLayout title="Detalle de Factura" subtitle="Error">
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-muted-foreground mb-4">No se encontró la factura</p>
            <Button onClick={() => navigate("/cobranza/facturas")}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Facturas
            </Button>
          </CardContent>
        </Card>
      </CobranzaLayout>
    );
  }

  return (
    <CobranzaLayout 
      title={`Factura ${invoice.invoice_number}`}
      subtitle="Detalle de la factura"
      actions={
        <Button variant="outline" onClick={() => navigate("/cobranza/facturas")}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Volver
        </Button>
      }
    >
      <div className="grid gap-6 md:grid-cols-2">
        {/* Información General */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Información General
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Número de Factura</span>
              <span className="font-medium">{invoice.invoice_number}</span>
            </div>
            {invoice.uuid_sat && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">UUID SAT</span>
                <span className="font-mono text-sm">{invoice.uuid_sat}</span>
              </div>
            )}
            {invoice.purchase_order && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Orden de Compra</span>
                <span className="font-medium">{invoice.purchase_order}</span>
              </div>
            )}
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Estado</span>
              {getStatusBadge(invoice.payment_status || "pending")}
            </div>
          </CardContent>
        </Card>

        {/* Monto */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              Monto
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Monto Total</span>
              <span className="text-2xl font-bold">
                {formatCurrency(invoice.amount, invoice.currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Moneda</span>
              <span className="font-medium">{invoice.currency}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Monto Pagado</span>
              <span className="font-medium">
                {formatCurrency(invoice.paid_amount || 0, invoice.currency)}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Cliente */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Cliente
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Nombre</span>
              <span className="font-medium">
                {invoice.client?.name || invoice.contact?.name || "-"}
              </span>
            </div>
            {(invoice.client?.rfc || invoice.contact?.rfc) && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">RFC</span>
                <span className="font-mono">{invoice.client?.rfc || invoice.contact?.rfc}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Fechas */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Fechas
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Fecha de Emisión</span>
              <span className="font-medium">
                {format(new Date(invoice.issue_date), "dd MMMM yyyy", { locale: es })}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Fecha de Vencimiento</span>
              <span className="font-medium">
                {format(new Date(invoice.due_date), "dd MMMM yyyy", { locale: es })}
              </span>
            </div>
            {invoice.collection_date && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Fecha de Cobro</span>
                <span className="font-medium">
                  {format(new Date(invoice.collection_date), "dd MMMM yyyy", { locale: es })}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Asignación */}
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" />
              Asignación
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Sucursal</span>
                <span className="font-medium">{invoice.branch?.name || "-"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Vendedor</span>
                <span className="font-medium">{invoice.collaborator?.name || "-"}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Notas */}
        {invoice.notes && (
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle>Notas</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">{invoice.notes}</p>
            </CardContent>
          </Card>
        )}
      </div>
    </CobranzaLayout>
  );
};

export default FacturaDetalle;
