import { useState } from "react";
import { CobranzaLayout } from "@/components/layout/CobranzaLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { useInvoices } from "@/hooks/useInvoices";
import { useBranches } from "@/hooks/useBranches";
import { useVendedores } from "@/hooks/useVendedores";
import { formatCurrency } from "@/types";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Plus, Search, FileText, X, Filter } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceForm } from "@/components/cobranza/InvoiceForm";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const Facturas = () => {
  const {
    data: invoices = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useInvoices();
  const { data: branches = [] } = useBranches();
  const { vendedores } = useVendedores();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [filterBranch, setFilterBranch] = useState("all");
  const [filterSeller, setFilterSeller] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [isFormOpen, setIsFormOpen] = useState(false);

  const hasActiveFilters = filterBranch !== "all" || filterSeller !== "all" || filterStatus !== "all" || searchQuery;

  const clearAllFilters = () => {
    setSearchQuery("");
    setFilterBranch("all");
    setFilterSeller("all");
    setFilterStatus("all");
  };

  const filteredInvoices = (invoices || []).filter((invoice) => {
    // Search filter
    if (searchQuery) {
      const search = searchQuery.toLowerCase();
      const matchesNumber = invoice.invoice_number.toLowerCase().includes(search);
      const matchesClient = invoice.client?.name?.toLowerCase().includes(search) || 
                            invoice.contact?.name?.toLowerCase().includes(search);
      const matchesPO = invoice.purchase_order?.toLowerCase().includes(search);
      if (!matchesNumber && !matchesClient && !matchesPO) return false;
    }

    // Branch filter
    if (filterBranch !== "all" && invoice.branch_id !== filterBranch) return false;

    // Seller filter (using collaborator_id as seller)
    if (filterSeller !== "all" && invoice.collaborator_id !== filterSeller) return false;

    // Status filter
    if (filterStatus !== "all" && invoice.payment_status !== filterStatus) return false;

    return true;
  });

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
      <CobranzaLayout title="Facturas" subtitle="Gestión de facturas de cobranza">
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-48" />
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </CobranzaLayout>
    );
  }

  if (isError) {
    const message =
      (error as any)?.message ||
      "No se pudieron cargar las facturas. Intenta nuevamente.";

    return (
      <CobranzaLayout title="Facturas" subtitle="Gestión de facturas de cobranza">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Facturas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Alert variant="destructive">
              <AlertTitle>Error al cargar</AlertTitle>
              <AlertDescription className="mt-2 flex flex-col gap-3">
                <span className="break-words">{message}</span>
                <div>
                  <Button variant="outline" onClick={() => refetch()}>
                    Reintentar
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          </CardContent>
        </Card>
      </CobranzaLayout>
    );
  }

  return (
    <CobranzaLayout title="Facturas" subtitle="Gestión de facturas de cobranza">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Facturas ({filteredInvoices.length})
          </CardTitle>
          <Button onClick={() => setIsFormOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Nueva Factura
          </Button>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="flex flex-wrap gap-4 mb-6">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por número, cliente u OC..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            <Select value={filterBranch} onValueChange={setFilterBranch}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Sucursal" />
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

            <Select value={filterSeller} onValueChange={setFilterSeller}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Vendedor" />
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

            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="pending">Pendiente</SelectItem>
                <SelectItem value="overdue">Vencida</SelectItem>
                <SelectItem value="paid">Pagada</SelectItem>
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button variant="outline" onClick={clearAllFilters}>
                <X className="h-4 w-4 mr-2" />
                Limpiar
              </Button>
            )}
          </div>

          {/* Table */}
          {filteredInvoices.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              {invoices.length === 0 ? (
                <>
                  <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No hay facturas registradas</p>
                  <Button onClick={() => setIsFormOpen(true)} className="mt-4">
                    <Plus className="h-4 w-4 mr-2" />
                    Registrar primera factura
                  </Button>
                </>
              ) : (
                <>
                  <Filter className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No se encontraron facturas con los filtros seleccionados</p>
                </>
              )}
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Número</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Sucursal</TableHead>
                    <TableHead>Vendedor</TableHead>
                    <TableHead className="text-right">Monto</TableHead>
                    <TableHead>Fecha Emisión</TableHead>
                    <TableHead>Vencimiento</TableHead>
                    <TableHead>Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                {filteredInvoices.map((invoice) => (
                    <TableRow key={invoice.id} className="cursor-pointer hover:bg-muted/50">
                      <TableCell className="font-medium">{invoice.invoice_number}</TableCell>
                      <TableCell>{invoice.client?.name || invoice.contact?.name || "-"}</TableCell>
                      <TableCell>{invoice.branch?.name || "-"}</TableCell>
                      <TableCell>{invoice.collaborator?.name || "-"}</TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(invoice.amount, invoice.currency as any)}
                      </TableCell>
                      <TableCell>
                        {format(new Date(invoice.issue_date), "dd MMM yyyy", { locale: es })}
                      </TableCell>
                      <TableCell>
                        {format(new Date(invoice.due_date), "dd MMM yyyy", { locale: es })}
                      </TableCell>
                      <TableCell>{getStatusBadge(invoice.payment_status || "pending")}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {isFormOpen && <InvoiceForm open={isFormOpen} onOpenChange={setIsFormOpen} />}
    </CobranzaLayout>
  );
};

export default Facturas;
