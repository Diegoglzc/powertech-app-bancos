import { useParams, useNavigate } from "react-router-dom";
import { CobranzaLayout } from "@/components/layout/CobranzaLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useInvoice } from "@/hooks/useInvoices";
import { useInvoiceDocuments, useUploadInvoiceDocument, type InvoiceDocumentType, type InvoiceDocument } from "@/hooks/useInvoiceDocuments";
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
  Eye
} from "lucide-react";
import { useRef, useState } from "react";
import { DocumentViewerDialog } from "@/components/cobranza/DocumentViewerDialog";

// Document type configuration for display
const REQUIRED_DOCUMENTS = [
  { type: 'pdf' as InvoiceDocumentType, label: 'PDF de Factura', icon: FileText },
  { type: 'xml' as InvoiceDocumentType, label: 'XML de Factura', icon: FileCode },
  { type: 'purchase_order' as InvoiceDocumentType, label: 'Orden de Compra', icon: FileCheck },
  { type: 'other' as InvoiceDocumentType, label: 'Evidencia de Entrega / Orden de Servicio', icon: Truck },
];

const FacturaDetalle = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: invoice, isLoading, isError } = useInvoice(id || null);
  const { data: documents = [] } = useInvoiceDocuments(id || null);
  const uploadDocument = useUploadInvoiceDocument();
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [viewingDocument, setViewingDocument] = useState<InvoiceDocument | null>(null);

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

  // Calculate documentation progress
  const uploadedDocTypes = new Set(documents.map(d => d.document_type));
  const docProgress = Math.round((uploadedDocTypes.size / REQUIRED_DOCUMENTS.length) * 100);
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

  // Get line color based on progress (traffic light)
  const getProgressLineColor = () => {
    if (docProgress === 100) return 'bg-accent';
    if (docProgress >= 50) return 'bg-orange-400';
    return 'bg-orange-400';
  };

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
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Proceso Power Tech</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between relative py-4">
              {/* Progress line - centered on circles */}
              <div 
                className={`absolute left-[24px] right-[120px] h-0.5 top-[calc(50%-8px)] ${getProgressLineColor()}`}
              />
              
              {/* Registro step */}
              <div className="relative z-10 flex flex-col items-center">
                <div className="w-12 h-12 rounded-full bg-accent/20 border-2 border-accent flex items-center justify-center">
                  <CheckCircle className="h-6 w-6 text-accent" />
                </div>
                <span className="mt-2 text-sm font-medium">Registro</span>
              </div>

              {/* Documentación step */}
              <div className="relative z-10 flex flex-col items-center">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center border-2 ${
                  isPwtComplete 
                    ? 'bg-accent/20 border-accent' 
                    : 'bg-orange-100 border-orange-400'
                }`}>
                  {isPwtComplete ? (
                    <CheckCircle className="h-6 w-6 text-accent" />
                  ) : (
                    <Circle className="h-6 w-6 text-orange-400" />
                  )}
                </div>
                <span className="mt-2 text-sm font-medium">Documentación</span>
                {!isPwtComplete && daysSinceCreation > 0 && (
                  <span className="text-xs text-orange-500">{daysSinceCreation}d</span>
                )}
              </div>

              {/* Progress percentage */}
              <div className="relative z-10">
                <span className={`text-3xl font-bold ${
                  isPwtComplete ? 'text-accent' : 'text-orange-500'
                }`}>
                  {docProgress}%
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Proceso del Cliente */}
        <Card className={!isPwtComplete ? 'opacity-50' : ''}>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Proceso del Cliente</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-around relative py-4">
              {/* Connecting lines */}
              <div className={`absolute left-[16%] right-[16%] h-0.5 top-[calc(50%-8px)] ${
                isPwtComplete ? 'bg-accent' : 'bg-muted-foreground/30'
              }`} />

              {/* Pendiente */}
              <div className="relative z-10 flex flex-col items-center">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center border-2 ${
                  isPwtComplete && (paymentStatus === 'pending' || paymentStatus === 'overdue' || paymentStatus === 'paid')
                    ? 'bg-accent/20 border-accent'
                    : 'bg-muted border-muted-foreground/30'
                }`}>
                  {isPwtComplete && (paymentStatus === 'pending' || paymentStatus === 'overdue' || paymentStatus === 'paid') ? (
                    <CheckCircle className="h-6 w-6 text-accent" />
                  ) : (
                    <Circle className="h-6 w-6 text-muted-foreground/50" />
                  )}
                </div>
                <span className="mt-2 text-sm font-medium">Pendiente</span>
              </div>

              {/* Vencida */}
              <div className="relative z-10 flex flex-col items-center">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center border-2 ${
                  isPwtComplete && (paymentStatus === 'overdue' || paymentStatus === 'paid')
                    ? 'bg-accent/20 border-accent'
                    : 'bg-muted border-muted-foreground/30'
                }`}>
                  {isPwtComplete && (paymentStatus === 'overdue' || paymentStatus === 'paid') ? (
                    <CheckCircle className="h-6 w-6 text-accent" />
                  ) : (
                    <Circle className="h-6 w-6 text-muted-foreground/50" />
                  )}
                </div>
                <span className="mt-2 text-sm font-medium">Vencida</span>
              </div>

              {/* Pagada */}
              <div className="relative z-10 flex flex-col items-center">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center border-2 ${
                  isPwtComplete && paymentStatus === 'paid'
                    ? 'bg-accent/20 border-accent'
                    : 'bg-muted border-muted-foreground/30'
                }`}>
                  {isPwtComplete && paymentStatus === 'paid' ? (
                    <CheckCircle className="h-6 w-6 text-accent" />
                  ) : (
                    <Circle className="h-6 w-6 text-muted-foreground/50" />
                  )}
                </div>
                <span className="mt-2 text-sm font-medium">Pagada</span>
              </div>
            </div>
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
                {uploadedDocTypes.size} / {REQUIRED_DOCUMENTS.length}
              </span>
            </CardHeader>
            <CardContent className="space-y-3">
              {REQUIRED_DOCUMENTS.map((doc) => {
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
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setViewingDocument(uploadedDoc)}
                        className="gap-2"
                      >
                        <Eye className="h-4 w-4" />
                        Ver
                      </Button>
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
