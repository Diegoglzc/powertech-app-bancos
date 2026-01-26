import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";
import { InvoiceDocument } from "@/hooks/useInvoiceDocuments";

interface DocumentViewerDialogProps {
  document: InvoiceDocument | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// XML Viewer component that fetches and displays XML content
const XmlViewer = ({ url }: { url: string }) => {
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchXml = async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Failed to fetch XML');
        const text = await response.text();
        setContent(text);
      } catch (err) {
        setError('No se pudo cargar el archivo XML');
      } finally {
        setLoading(false);
      }
    };
    fetchXml();
  }, [url]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">Cargando...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-destructive">{error}</p>
      </div>
    );
  }

  return (
    <pre className="p-4 text-xs font-mono whitespace-pre-wrap break-all overflow-auto max-h-[600px]">
      {content}
    </pre>
  );
};

export const DocumentViewerDialog = ({ document, open, onOpenChange }: DocumentViewerDialogProps) => {
  if (!document) return null;

  const isXml = document.document_type === 'xml' || document.file_name.endsWith('.xml');
  const isPdf = document.document_type === 'pdf' || document.file_name.endsWith('.pdf');

  const handleDownload = () => {
    window.open(document.file_url, '_blank');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">{document.file_name}</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Vista previa integrada. Si no carga correctamente, descarga el archivo.
          </p>
        </DialogHeader>
        
        <div className="mb-4">
          <Button variant="outline" onClick={handleDownload}>
            <Download className="h-4 w-4 mr-2" />
            Descargar
          </Button>
        </div>

        <div className="flex-1 overflow-auto min-h-[400px] bg-muted/30 rounded-lg">
          {isPdf ? (
            <iframe
              src={`${document.file_url}#toolbar=0`}
              className="w-full h-[600px] rounded-lg"
              title={document.file_name}
            />
          ) : isXml ? (
            <XmlViewer url={document.file_url} />
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              <p>Vista previa no disponible para este tipo de archivo.</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
