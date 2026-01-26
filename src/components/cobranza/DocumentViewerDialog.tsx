import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { InvoiceDocument } from "@/hooks/useInvoiceDocuments";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/esm/Page/AnnotationLayer.css";
import "react-pdf/dist/esm/Page/TextLayer.css";

// Set worker source
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface DocumentViewerDialogProps {
  document: InvoiceDocument | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// PDF Viewer component using react-pdf
const PdfViewer = ({ url }: { url: string }) => {
  const [numPages, setNumPages] = useState<number>(0);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
    setPageNumber(1);
    setLoading(false);
  };

  const onDocumentLoadError = () => {
    setError("No se pudo cargar el PDF. Intenta descargarlo.");
    setLoading(false);
  };

  return (
    <div className="flex flex-col items-center">
      {/* Page navigation */}
      {numPages > 1 && (
        <div className="flex items-center gap-4 mb-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            disabled={pageNumber <= 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm">
            Página {pageNumber} de {numPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
            disabled={pageNumber >= numPages}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* PDF Document */}
      <div className="overflow-auto max-h-[500px] w-full flex justify-center bg-muted/20 rounded-lg p-4">
        {loading && (
          <div className="flex items-center justify-center h-[400px]">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        )}
        {error && (
          <div className="flex items-center justify-center h-[400px] text-muted-foreground">
            <p>{error}</p>
          </div>
        )}
        <Document
          file={url}
          onLoadSuccess={onDocumentLoadSuccess}
          onLoadError={onDocumentLoadError}
          loading={null}
          error={null}
        >
          <Page
            pageNumber={pageNumber}
            renderTextLayer={false}
            renderAnnotationLayer={false}
            className="shadow-lg"
            width={700}
          />
        </Document>
      </div>
    </div>
  );
};

// XML Viewer component that fetches and displays XML content
const XmlViewer = ({ url }: { url: string }) => {
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchXml = async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error("Failed to fetch XML");
        const text = await response.text();
        setContent(text);
      } catch (err) {
        setError("No se pudo cargar el archivo XML");
      } finally {
        setLoading(false);
      }
    };
    fetchXml();
  }, [url]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-[400px]">
        <p className="text-destructive">{error}</p>
      </div>
    );
  }

  return (
    <pre className="p-4 text-xs font-mono whitespace-pre-wrap break-all overflow-auto max-h-[500px] bg-muted/20 rounded-lg">
      {content}
    </pre>
  );
};

export const DocumentViewerDialog = ({
  document,
  open,
  onOpenChange,
}: DocumentViewerDialogProps) => {
  if (!document) return null;

  const isXml =
    document.document_type === "xml" || document.file_name.endsWith(".xml");
  const isPdf =
    document.document_type === "pdf" || document.file_name.endsWith(".pdf");

  const handleDownload = () => {
    window.open(document.file_url, "_blank");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">
            {document.file_name}
          </DialogTitle>
          <p className="text-sm text-muted-foreground">
            Vista previa integrada. Si no carga correctamente, descarga el
            archivo.
          </p>
        </DialogHeader>

        <div className="mb-4">
          <Button variant="outline" onClick={handleDownload}>
            <Download className="h-4 w-4 mr-2" />
            Descargar
          </Button>
        </div>

        <div className="flex-1 overflow-auto">
          {isPdf ? (
            <PdfViewer url={document.file_url} />
          ) : isXml ? (
            <XmlViewer url={document.file_url} />
          ) : (
            <div className="flex items-center justify-center h-[400px] text-muted-foreground">
              <p>Vista previa no disponible para este tipo de archivo.</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
