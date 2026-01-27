import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type InvoiceDocumentType = 
  | 'xml' 
  | 'pdf' 
  | 'payment_proof' 
  | 'credit_note' 
  | 'contract' 
  | 'purchase_order' 
  | 'other';

export interface InvoiceDocument {
  id: string;
  invoice_id: string;
  document_type: InvoiceDocumentType;
  file_name: string;
  file_url: string;
  file_size: number | null;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

export const DOCUMENT_TYPE_LABELS: Record<InvoiceDocumentType, string> = {
  xml: 'XML (CFDI)',
  pdf: 'PDF',
  payment_proof: 'Comprobante de Pago',
  credit_note: 'Nota de Crédito',
  contract: 'Contrato',
  purchase_order: 'Orden de Compra',
  other: 'Otro',
};

// Type-safe wrapper for invoice_documents table queries
const invoiceDocumentsTable = () => supabase.from('invoice_documents' as any);

export function useInvoiceDocuments(invoiceId: string | null) {
  return useQuery({
    queryKey: ['invoice-documents', invoiceId],
    queryFn: async (): Promise<InvoiceDocument[]> => {
      if (!invoiceId) return [];

      const { data, error } = await invoiceDocumentsTable()
        .select('*')
        .eq('invoice_id', invoiceId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data || []) as unknown as InvoiceDocument[];
    },
    enabled: !!invoiceId,
  });
}

export function useUploadInvoiceDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      invoiceId,
      file,
      documentType,
    }: {
      invoiceId: string;
      file: File;
      documentType: InvoiceDocumentType;
    }): Promise<InvoiceDocument> => {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      
      // Sanitize file name - remove special characters that Supabase doesn't accept
      const sanitizedFileName = file.name
        .replace(/[[\]{}()]/g, '') // Remove brackets and parentheses
        .replace(/[^a-zA-Z0-9._-]/g, '_') // Replace other special chars with underscore
        .replace(/_+/g, '_'); // Replace multiple underscores with single
      
      // Generate unique file path with sanitized name
      const fileName = `${invoiceId}/${Date.now()}_${sanitizedFileName}`;
      
      // Upload to storage
      const { error: uploadError } = await supabase.storage
        .from('invoice-documents')
        .upload(fileName, file, {
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: urlData } = supabase.storage
        .from('invoice-documents')
        .getPublicUrl(fileName);

      // Create document record
      const { data: result, error } = await invoiceDocumentsTable()
        .insert({
          invoice_id: invoiceId,
          document_type: documentType,
          file_name: file.name,
          file_url: urlData.publicUrl,
          file_size: file.size,
          uploaded_by: user?.id || null,
        })
        .select()
        .single();

      if (error) throw error;
      return result as unknown as InvoiceDocument;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['invoice-documents', variables.invoiceId] });
      toast.success('Documento subido correctamente');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Error al subir el documento');
    },
  });
}

export function useDeleteInvoiceDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, invoiceId, fileUrl }: { id: string; invoiceId: string; fileUrl: string }) => {
      // Extract file path from URL
      const bucketUrl = supabase.storage.from('invoice-documents').getPublicUrl('').data.publicUrl;
      const filePath = fileUrl.replace(bucketUrl, '');

      // Delete from storage
      if (filePath) {
        await supabase.storage
          .from('invoice-documents')
          .remove([filePath]);
      }

      // Delete record
      const { error } = await invoiceDocumentsTable()
        .delete()
        .eq('id', id);

      if (error) throw error;
      
      return invoiceId;
    },
    onSuccess: (invoiceId) => {
      queryClient.invalidateQueries({ queryKey: ['invoice-documents', invoiceId] });
      toast.success('Documento eliminado correctamente');
    },
    onError: () => {
      toast.error('Error al eliminar el documento');
    },
  });
}
