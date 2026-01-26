import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { InvoiceDocument } from "@/hooks/useInvoiceDocuments";
import * as pdfjsLib from "pdfjs-dist";

// Set worker source
pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

interface DocumentViewerDialogProps {
  document: InvoiceDocument | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// PDF Viewer component using pdfjs-dist
const PdfViewer = ({ url }: { url: string }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load PDF document
  useEffect(() => {
    const loadPdf = async () => {
      setLoading(true);
      setError(null);
      try {
        const loadingTask = pdfjsLib.getDocument(url);
        const pdf = await loadingTask.promise;
        setPdfDoc(pdf);
        setTotalPages(pdf.numPages);
        setCurrentPage(1);
      } catch (err) {
        console.error("Error loading PDF:", err);
        setError("No se pudo cargar el PDF. Intenta descargarlo.");
      } finally {
        setLoading(false);
      }
    };

    loadPdf();
  }, [url]);

  // Render current page
  useEffect(() => {
    const renderPage = async () => {
      if (!pdfDoc || !canvasRef.current) return;

      try {
        const page = await pdfDoc.getPage(currentPage);
        const canvas = canvasRef.current;
        const context = canvas.getContext("2d");
        if (!context) return;

        // Scale to fit container width while maintaining aspect ratio
        const containerWidth = canvas.parentElement?.clientWidth || 800;
        const viewport = page.getViewport({ scale: 1 });
        const scale = (containerWidth - 40) / viewport.width;
        const scaledViewport = page.getViewport({ scale });

        canvas.width = scaledViewport.width;
        canvas.height = scaledViewport.height;

        await page.render({
          canvasContext: context,
          viewport: scaledViewport,
        }).promise;
      } catch (err) {
        console.error("Error rendering page:", err);
      }
    };

    renderPage();
  }, [pdfDoc, currentPage]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[500px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-[500px] text-muted-foreground">
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      {/* Page navigation */}
      {totalPages > 1 && (
        <div className="flex items-center gap-4 mb-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm">
            Página {currentPage} de {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Canvas for PDF rendering */}
      <div className="overflow-auto max-h-[500px] w-full flex justify-center bg-muted/20 rounded-lg p-4">
        <canvas ref={canvasRef} className="shadow-lg" />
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
