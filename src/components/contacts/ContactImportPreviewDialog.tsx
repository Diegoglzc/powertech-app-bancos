import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Loader2, AlertTriangle, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';

export interface ImportContact {
  name: string;
  type: 'client' | 'supplier';
  rfc: string | null;
  email: string | null;
  phone: string | null;
}

export interface ContactImportPreviewData {
  validContacts: ImportContact[];
  duplicates: ImportContact[];
}

interface ContactImportPreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  previewData: ContactImportPreviewData | null;
  onImportComplete: () => void;
  contactType: 'client' | 'supplier';
}

export function ContactImportPreviewDialog({
  open,
  onOpenChange,
  previewData,
  onImportComplete,
  contactType,
}: ContactImportPreviewDialogProps) {
  const [isImporting, setIsImporting] = useState(false);
  const queryClient = useQueryClient();

  if (!previewData) return null;

  const { validContacts, duplicates } = previewData;
  const typeLabel = contactType === 'client' ? 'clientes' : 'proveedores';
  const typeLabelSingular = contactType === 'client' ? 'cliente' : 'proveedor';

  const executeImport = async () => {
    setIsImporting(true);

    try {
      if (validContacts.length === 0) {
        toast.warning(`No hay ${typeLabel} para importar`);
        onOpenChange(false);
        return;
      }

      const { error } = await supabase
        .from('contacts')
        .insert(validContacts);

      if (error) throw error;

      let message = `${validContacts.length} ${typeLabel} importados`;
      if (duplicates.length > 0) {
        message += ` - ${duplicates.length} duplicados ignorados`;
      }

      toast.success(message);
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      onOpenChange(false);
      onImportComplete();
    } catch (error) {
      console.error('Error importing:', error);
      toast.error(`Error al importar ${typeLabel}`);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>Vista previa de importación de {typeLabel}</DialogTitle>
          <DialogDescription>
            Revisa los {typeLabel} que se importarán
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Summary */}
          <div className="flex flex-wrap gap-3">
            <Badge variant="default" className="text-sm">
              <Check className="h-3 w-3 mr-1" />
              {validContacts.length} para importar
            </Badge>
            {duplicates.length > 0 && (
              <Badge variant="destructive" className="text-sm">
                <X className="h-3 w-3 mr-1" />
                {duplicates.length} duplicados (se omitirán)
              </Badge>
            )}
          </div>

          {/* Duplicates warning */}
          {duplicates.length > 0 && (
            <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-sm">
              <div className="flex items-center gap-2 text-destructive font-medium mb-2">
                <AlertTriangle className="h-4 w-4" />
                {typeLabelSingular.charAt(0).toUpperCase() + typeLabelSingular.slice(1)}s duplicados (no se importarán)
              </div>
              <div className="flex flex-wrap gap-1">
                {duplicates.map((d, i) => (
                  <Badge key={i} variant="outline" className="text-xs">
                    {d.name}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Contacts table */}
          <ScrollArea className="h-[300px] rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre / Razón Social</TableHead>
                  <TableHead>RFC</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Teléfono</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {validContacts.map((c, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="font-mono text-sm">{c.rfc || '-'}</TableCell>
                    <TableCell>{c.email || '-'}</TableCell>
                    <TableCell>{c.phone || '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={executeImport}
            disabled={validContacts.length === 0 || isImporting}
          >
            {isImporting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Importar {validContacts.length} {typeLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
