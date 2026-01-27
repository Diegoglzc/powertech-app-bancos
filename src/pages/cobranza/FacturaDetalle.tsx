import { useParams, useNavigate } from "react-router-dom";
import { CobranzaLayout } from "@/components/layout/CobranzaLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useInvoice } from "@/hooks/useInvoices";
import { useInvoiceDocuments, useUploadInvoiceDocument, useDeleteInvoiceDocument, type InvoiceDocumentType, type InvoiceDocument } from "@/hooks/useInvoiceDocuments";
import { formatCurrency } from "@/types";
import { format, differenceInDays } from "date-fns";
import { 
  ArrowLeft, 
  CheckCircle, 
  Circle, 
  Upload, 
  FileText,
  FileCode,
  FileCheck,
  Truck,
  Eye,
  Trash2,
  RefreshCw,
  ClipboardCheck,
  Globe,
  Search
} from "lucide-react";
import { useRef, useState, useMemo } from "react";
import { DocumentViewerDialog } from "@/components/cobranza/DocumentViewerDialog";
import { InvoiceTimeline } from "@/components/cobranza/InvoiceTimeline";

// Document types will be computed dynamically based on client conditions
type DocumentConfig = {
  type: InvoiceDocumentType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

const FacturaDetalle = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: invoice, isLoading, isError } = useInvoice(id || null);
  const { data: documents = [] } = useInvoiceDocuments(id || null);
  const uploadDocument = useUploadInvoiceDocument();
  const deleteDocument = useDeleteInvoiceDocument();
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [viewingDocument, setViewingDocument] = useState<InvoiceDocument | null>(null);

  // Compute required documents dynamically based on invoice and client conditions
  const requiredDocuments = useMemo((): DocumentConfig[] => {
    const docs: DocumentConfig[] = [
      // Always required
      { type: 'pdf' as InvoiceDocumentType, label: 'PDF de Factura', icon: FileText },
      { type: 'xml' as InvoiceDocumentType, label: 'XML de Factura', icon: FileCode },
      { type: 'other' as InvoiceDocumentType, label: 'Evidencia de Entrega / Orden de Servicio', icon: Truck },
    ];

    // Orden de Compra: only if purchase_order exists and is not "NA"
    const hasOC = invoice?.purchase_order && invoice.purchase_order.toUpperCase() !== 'NA';
    if (hasOC) {
      docs.push({ type: 'purchase_order' as InvoiceDocumentType, label: 'Orden de Compra', icon: FileCheck });
    }

    // Contrarrecibo: only if client requires it
    if (invoice?.client?.requires_counterreceipt) {
      docs.push({ type: 'payment_proof' as InvoiceDocumentType, label: 'Contrarrecibo', icon: ClipboardCheck });
    }

    // Portal: only if client requires it
    if (invoice?.client?.requires_portal_entry) {
      docs.push({ type: 'contract' as InvoiceDocumentType, label: 'Comprobante de Carga a Portal', icon: Globe });
    }

    // Revisión: only if client requires it
    if (invoice?.client?.requires_review) {
      docs.push({ type: 'credit_note' as InvoiceDocumentType, label: 'Evidencia de Revisión', icon: Search });
    }

    return docs;
  }, [invoice]);

  // Handle document deletion
  const handleDeleteDocument = async (doc: InvoiceDocument) => {
    if (!id) return;
    if (window.confirm(`¿Estás seguro de eliminar "${doc.file_name}"?`)) {
      await deleteDocument.mutateAsync({
        id: doc.id,
        invoiceId: id,
        fileUrl: doc.file_url,
      });
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "paid":
        return <Badge variant="outline" className="border-green-500 text-green-600 dark:text-green-400">Pagada</Badge>;
      case "overdue":
        return <Badge variant="outline" className="border-destructive text-destructive">Vencida</Badge>;
      case "pending":
      default:
        return <Badge variant="outline" className="border-yellow-500 text-yellow-600 dark:text-yellow-400">Pendiente</Badge>;
    }
  };

  // Calculate documentation progress based on dynamic required documents
  const uploadedDocTypes = new Set(documents.map(d => d.document_type));
  const requiredDocTypes = requiredDocuments.map(d => d.type);
  const uploadedRequiredCount = requiredDocTypes.filter(t => uploadedDocTypes.has(t)).length;
  const docProgress = requiredDocuments.length > 0 
    ? Math.round((uploadedRequiredCount / requiredDocuments.length) * 100) 
    : 0;
  const isPwtComplete = docProgress === 100;

  // Calculate days since registration
  const daysSinceCreation = invoice ? differenceInDays(new Date(), new Date(invoice.created_at)) : 0;

  // Handle file upload
  const handleFileUpload = async (documentType: InvoiceDocumentType, file: File) => {
    if (!id) return;
    await uploadDocument.mutateAsync({
      invoiceId: id,
      file,
      documentType,
    });
  };

  const triggerFileInput = (docType: string) => {
    fileInputRefs.current[docType]?.click();
  };

  // Get document by type
  const getDocumentByType = (docType: InvoiceDocumentType): InvoiceDocument | undefined => {
    return documents.find(d => d.document_type === docType);
  };

  // Determine payment timeline status
  const getPaymentStatus = () => {
    if (!invoice) return 'pending';
    if (invoice.payment_status === 'paid') return 'paid';
    const now = new Date();
    if (new Date(invoice.due_date) < now) return 'overdue';
    return 'pending';
  };

  const paymentStatus = getPaymentStatus();

  // Power Tech timeline steps
  const pwtSteps = [
    { label: "Registro", completed: true },
    { 
      label: "Documentación", 
      completed: isPwtComplete,
      daysInProgress: !isPwtComplete ? daysSinceCreation : undefined
    },
  ];

  // Client process timeline steps - only active when PWT is complete
  const clientSteps = [
    { label: "Pendiente", completed: isPwtComplete && (paymentStatus === 'pending' || paymentStatus === 'overdue' || paymentStatus === 'paid') },
    { label: "Vencida", completed: isPwtComplete && (paymentStatus === 'overdue' || paymentStatus === 'paid') },
    { label: "Pagada", completed: isPwtComplete && paymentStatus === 'paid' },
  ];

  if (isLoading) {
    return (
      <CobranzaLayout title="Cargando..." subtitle="Detalles y documentación">
        <div className="space-y-6">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardContent className="py-8">
                <Skeleton className="h-32 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      </CobranzaLayout>
    );
  }

  if (isError || !invoice) {
    return (
      <CobranzaLayout title="Error" subtitle="No se encontró la factura">
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-muted-foreground mb-4">No se encontró la factura solicitada</p>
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
      subtitle="Detalles y documentación"
      actions={getStatusBadge(invoice.payment_status || "pending")}
    >
      <div className="space-y-6">
        {/* Back button */}
        <Button 
          variant="ghost" 
          onClick={() => navigate("/cobranza/facturas")}
          className="mb-2"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Volver
        </Button>

        {/* Proceso Power Tech */}
        <Card>
          <CardContent className="pt-6 pb-10">
            <InvoiceTimeline
              title="Proceso Power Tech"
              steps={pwtSteps}
              showPercentage={true}
            />
          </CardContent>
        </Card>

        {/* Proceso del Cliente */}
        <Card className={!isPwtComplete ? 'opacity-50' : ''}>
          <CardContent className="pt-6 pb-10">
            <InvoiceTimeline
              title="Proceso del Cliente"
              steps={clientSteps}
              disabled={!isPwtComplete}
              colorScheme={
                paymentStatus === 'paid' 
                  ? 'green' 
                  : paymentStatus === 'overdue' 
                    ? 'red' 
                    : 'yellow'
              }
            />
          </CardContent>
        </Card>

        {/* Información General y Documentos */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Información General */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Información General</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <span className="text-sm text-accent">Cliente</span>
                <p className="font-medium">{invoice.client?.name || invoice.contact?.name || "-"}</p>
                <p className="text-sm text-accent">{invoice.branch?.name || ""}</p>
              </div>

              <div>
                <span className="text-sm text-accent">Vendedor</span>
                <p className="font-medium">{invoice.collaborator?.name || "-"}</p>
              </div>

              {invoice.uuid_sat && (
                <div>
                  <span className="text-sm text-accent">UUID</span>
                  <p className="font-mono text-sm break-all">{invoice.uuid_sat}</p>
                </div>
              )}

              <div>
                <span className="text-sm text-accent">Orden de Compra</span>
                <p className="font-medium">{invoice.purchase_order || "NA"}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-sm text-accent">Monto</span>
                  <p className="font-medium">{formatCurrency(invoice.amount, invoice.currency)}</p>
                </div>
                <div>
                  <span className="text-sm text-accent">Moneda</span>
                  <p className="font-medium">{invoice.currency}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-sm text-accent">Fecha de Emisión</span>
                  <p className="font-medium">
                    {format(new Date(invoice.issue_date), "dd/MM/yyyy")}
                  </p>
                </div>
                <div>
                  <span className="text-sm text-accent">Fecha de Vencimiento</span>
                  <p className="font-medium">
                    {format(new Date(invoice.due_date), "dd/MM/yyyy")}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Documentos */}
          <Card>
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-lg">Documentos</CardTitle>
              <span className="text-sm text-muted-foreground">
                {uploadedRequiredCount} / {requiredDocuments.length}
              </span>
            </CardHeader>
            <CardContent className="space-y-3">
              {requiredDocuments.map((doc) => {
                const uploadedDoc = getDocumentByType(doc.type);
                const isUploaded = !!uploadedDoc;

                return (
                  <div 
                    key={doc.type}
                    className="flex items-center justify-between p-3 rounded-lg border bg-muted/30"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        isUploaded 
                          ? 'bg-accent/20 text-accent' 
                          : 'bg-muted text-muted-foreground'
                      }`}>
                        {isUploaded ? (
                          <CheckCircle className="h-4 w-4" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <p className="font-medium text-sm">{doc.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {isUploaded ? 'Subido' : 'Pendiente'}
                        </p>
                      </div>
                    </div>
                    
                    <input
                      type="file"
                      ref={el => fileInputRefs.current[doc.type] = el}
                      className="hidden"
                      accept={doc.type === 'xml' ? '.xml' : doc.type === 'pdf' ? '.pdf' : '*'}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          handleFileUpload(doc.type, file);
                          e.target.value = '';
                        }
                      }}
                    />
                    
                    {isUploaded ? (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setViewingDocument(uploadedDoc)}
                          className="gap-2"
                        >
                          <Eye className="h-4 w-4" />
                          Ver
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => triggerFileInput(doc.type)}
                          disabled={uploadDocument.isPending}
                          title="Reemplazar documento"
                        >
                          <RefreshCw className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteDocument(uploadedDoc)}
                          disabled={deleteDocument.isPending}
                          className="text-destructive hover:text-destructive"
                          title="Eliminar documento"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => triggerFileInput(doc.type)}
                        disabled={uploadDocument.isPending}
                      >
                        <Upload className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Notas */}
        {invoice.notes && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Notas</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">{invoice.notes}</p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Document Viewer Dialog */}
      <DocumentViewerDialog
        document={viewingDocument}
        open={!!viewingDocument}
        onOpenChange={(open) => !open && setViewingDocument(null)}
      />
    </CobranzaLayout>
  );
};

export default FacturaDetalle;
