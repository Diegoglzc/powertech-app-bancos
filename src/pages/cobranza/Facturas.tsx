import { useState } from "react";
import { useNavigate } from "react-router-dom";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useInvoices, useDeleteInvoice } from "@/hooks/useInvoices";
import { useBranches } from "@/hooks/useBranches";
import { useVendedores } from "@/hooks/useVendedores";
import { formatCurrency } from "@/types";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Plus, Search, FileText, X, Filter, Upload, Eye, Trash2, Download } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { InvoiceForm } from "@/components/cobranza/InvoiceForm";
import { InvoiceImportDialog } from "@/components/cobranza/InvoiceImportDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { toast } from "sonner";
import * as XLSX from 'xlsx';

const Facturas = () => {
  const navigate = useNavigate();
  const {
    data: invoices = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useInvoices();
  const deleteInvoice = useDeleteInvoice();
  const { data: branches = [] } = useBranches();
  const { vendedores } = useVendedores();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [filterBranch, setFilterBranch] = useState("all");
  const [filterSeller, setFilterSeller] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterCurrency, setFilterCurrency] = useState("all");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState<string | null>(null);

  const hasActiveFilters = filterBranch !== "all" || filterSeller !== "all" || filterStatus !== "all" || filterCurrency !== "all" || searchQuery;

  const clearAllFilters = () => {
    setSearchQuery("");
    setFilterBranch("all");
    setFilterSeller("all");
    setFilterStatus("all");
    setFilterCurrency("all");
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

    // Currency filter
    if (filterCurrency !== "all" && invoice.currency !== filterCurrency) return false;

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

  const handleDelete = async () => {
    if (!invoiceToDelete) return;
    
    try {
      await deleteInvoice.mutateAsync(invoiceToDelete);
      toast.success("Factura eliminada correctamente");
    } catch (err) {
      toast.error("Error al eliminar la factura");
    } finally {
      setDeleteDialogOpen(false);
      setInvoiceToDelete(null);
    }
  };

  const openDeleteDialog = (e: React.MouseEvent, invoiceId: string) => {
    e.stopPropagation();
    setInvoiceToDelete(invoiceId);
    setDeleteDialogOpen(true);
  };

  const handleView = (e: React.MouseEvent, invoiceId: string) => {
    e.stopPropagation();
    navigate(`/cobranza/facturas/${invoiceId}`);
  };

  const downloadInvoiceTemplate = () => {
    const templateData = [
      {
        'Número de Factura': 'A0001',
        'Cliente': 'NOMBRE DEL CLIENTE',
        'Sucursal': 'MONTERREY',
        'Vendedor': 'NOMBRE DEL VENDEDOR',
        'Monto': 15000.00,
        'Moneda': 'MXN',
        'Fecha Emisión': '01/01/2025',
        'Fecha Vencimiento': '31/01/2025',
        'Orden de Compra': 'OC-12345',
        'UUID SAT': '12345678-1234-1234-1234-123456789012',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    worksheet['!cols'] = [
      { wch: 20 }, { wch: 30 }, { wch: 20 }, { wch: 25 }, 
      { wch: 15 }, { wch: 10 }, { wch: 15 }, { wch: 18 },
      { wch: 20 }, { wch: 40 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Facturas');
    XLSX.writeFile(workbook, 'plantilla_facturas.xlsx');
    toast.success('Plantilla descargada');
  };

  if (isLoading) {
    return (
      <CobranzaLayout title="Gestión de Facturas" subtitle="Administra todas las facturas de cobranza">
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
      <CobranzaLayout title="Gestión de Facturas" subtitle="Administra todas las facturas de cobranza">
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
    <CobranzaLayout 
      title="Gestión de Facturas" 
      subtitle="Administra todas las facturas de cobranza"
      actions={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={downloadInvoiceTemplate}>
            <Download className="h-4 w-4 mr-1" />
            Plantilla
          </Button>
          <Button variant="outline" onClick={() => setIsImportDialogOpen(true)}>
            <Upload className="h-4 w-4 mr-2" />
            Carga Masiva
          </Button>
          <Button onClick={() => setIsFormOpen(true)} className="bg-accent text-accent-foreground hover:bg-accent/90">
            <Plus className="h-4 w-4 mr-2" />
            Nueva Factura
          </Button>
        </div>
      }
    >
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Listado de Facturas
          </CardTitle>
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

            <ToggleGroup 
              type="single" 
              value={filterCurrency} 
              onValueChange={(value) => value && setFilterCurrency(value)}
              className="border rounded-md"
            >
              <ToggleGroupItem value="all" className="px-3">
                Todas
              </ToggleGroupItem>
              <ToggleGroupItem value="MXN" className="px-3">
                MXN
              </ToggleGroupItem>
              <ToggleGroupItem value="USD" className="px-3">
                USD
              </ToggleGroupItem>
            </ToggleGroup>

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
                    <TableHead>Factura</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Vendedor</TableHead>
                    <TableHead>Sucursal</TableHead>
                    <TableHead className="text-right">Monto</TableHead>
                    <TableHead>Vencimiento</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                {filteredInvoices.map((invoice) => (
                    <TableRow key={invoice.id} className="hover:bg-muted/50">
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-muted-foreground" />
                          {invoice.invoice_number}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate">
                        {invoice.client?.name || invoice.contact?.name || "-"}
                      </TableCell>
                      <TableCell>{invoice.collaborator?.name || "-"}</TableCell>
                      <TableCell>{invoice.branch?.name || "-"}</TableCell>
                      <TableCell className="text-right font-medium">
                        <span>{formatCurrency(invoice.amount, invoice.currency as any)}</span>
                        <span className="ml-1 text-xs text-muted-foreground">{invoice.currency}</span>
                      </TableCell>
                      <TableCell>
                        {format(new Date(invoice.due_date), "dd/MM/yyyy", { locale: es })}
                      </TableCell>
                      <TableCell>{getStatusBadge(invoice.payment_status || "pending")}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={(e) => handleView(e, invoice.id)}
                          >
                            Ver
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="icon"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={(e) => openDeleteDialog(e, invoice.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {isFormOpen && <InvoiceForm open={isFormOpen} onOpenChange={setIsFormOpen} />}
      
      <InvoiceImportDialog 
        open={isImportDialogOpen} 
        onOpenChange={setIsImportDialogOpen} 
      />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar factura?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. La factura será eliminada permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </CobranzaLayout>
  );
};

export default Facturas;
