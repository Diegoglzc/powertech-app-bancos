import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type InvoiceStatus = 'pending' | 'partial' | 'paid' | 'cancelled';
export type Currency = 'MXN' | 'USD' | 'EUR';

export interface Invoice {
  id: string;
  contact_id: string;
  invoice_number: string;
  uuid_sat: string | null;
  issue_date: string;
  due_date: string;
  currency: Currency;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  status: InvoiceStatus;
  paid_amount: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
  // Joined data
  contacts?: {
    id: string;
    name: string;
    type: string;
    rfc: string | null;
  };
}

export interface CreateInvoiceData {
  contact_id: string;
  invoice_number: string;
  uuid_sat?: string | null;
  issue_date: string;
  due_date: string;
  currency?: Currency;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  notes?: string | null;
}

export interface UpdateInvoiceData extends Partial<CreateInvoiceData> {
  id: string;
  status?: InvoiceStatus;
  paid_amount?: number;
}

// Type-safe wrapper for invoices table queries
const invoicesTable = () => supabase.from('invoices' as any);

export function useInvoices(filters?: {
  status?: InvoiceStatus;
  contact_id?: string;
  from_date?: string;
  to_date?: string;
}) {
  return useQuery({
    queryKey: ['invoices', filters],
    queryFn: async (): Promise<Invoice[]> => {
      let query = invoicesTable()
        .select('*, contacts(id, name, type, rfc)')
        .order('due_date', { ascending: true });

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }
      if (filters?.contact_id) {
        query = query.eq('contact_id', filters.contact_id);
      }
      if (filters?.from_date) {
        query = query.gte('issue_date', filters.from_date);
      }
      if (filters?.to_date) {
        query = query.lte('issue_date', filters.to_date);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as unknown as Invoice[];
    },
  });
}

export function useInvoice(id: string | null) {
  return useQuery({
    queryKey: ['invoices', id],
    queryFn: async (): Promise<Invoice | null> => {
      if (!id) return null;

      const { data, error } = await invoicesTable()
        .select('*, contacts(id, name, type, rfc)')
        .eq('id', id)
        .single();

      if (error) throw error;
      return data as unknown as Invoice;
    },
    enabled: !!id,
  });
}

export function useCreateInvoice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateInvoiceData): Promise<Invoice> => {
      // Check for duplicate invoice number
      const { data: existing } = await invoicesTable()
        .select('id')
        .eq('invoice_number', data.invoice_number.trim())
        .maybeSingle();

      if (existing) {
        throw new Error('Ya existe una factura con ese número');
      }

      const { data: result, error } = await invoicesTable()
        .insert({
          contact_id: data.contact_id,
          invoice_number: data.invoice_number.trim(),
          uuid_sat: data.uuid_sat?.trim() || null,
          issue_date: data.issue_date,
          due_date: data.due_date,
          currency: data.currency || 'MXN',
          subtotal: data.subtotal,
          tax_amount: data.tax_amount,
          total_amount: data.total_amount,
          notes: data.notes?.trim() || null,
        })
        .select('*, contacts(id, name, type, rfc)')
        .single();

      if (error) throw error;
      return result as unknown as Invoice;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Factura registrada correctamente');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Error al registrar la factura');
    },
  });
}

export function useUpdateInvoice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: UpdateInvoiceData): Promise<Invoice> => {
      // Check for duplicate invoice number (excluding current)
      if (data.invoice_number) {
        const { data: existing } = await invoicesTable()
          .select('id')
          .eq('invoice_number', data.invoice_number.trim())
          .neq('id', data.id)
          .maybeSingle();

        if (existing) {
          throw new Error('Ya existe otra factura con ese número');
        }
      }

      const updateData: Record<string, unknown> = {};
      
      if (data.contact_id !== undefined) updateData.contact_id = data.contact_id;
      if (data.invoice_number !== undefined) updateData.invoice_number = data.invoice_number.trim();
      if (data.uuid_sat !== undefined) updateData.uuid_sat = data.uuid_sat?.trim() || null;
      if (data.issue_date !== undefined) updateData.issue_date = data.issue_date;
      if (data.due_date !== undefined) updateData.due_date = data.due_date;
      if (data.currency !== undefined) updateData.currency = data.currency;
      if (data.subtotal !== undefined) updateData.subtotal = data.subtotal;
      if (data.tax_amount !== undefined) updateData.tax_amount = data.tax_amount;
      if (data.total_amount !== undefined) updateData.total_amount = data.total_amount;
      if (data.status !== undefined) updateData.status = data.status;
      if (data.paid_amount !== undefined) updateData.paid_amount = data.paid_amount;
      if (data.notes !== undefined) updateData.notes = data.notes?.trim() || null;

      const { data: result, error } = await invoicesTable()
        .update(updateData)
        .eq('id', data.id)
        .select('*, contacts(id, name, type, rfc)')
        .single();

      if (error) throw error;
      return result as unknown as Invoice;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Factura actualizada correctamente');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Error al actualizar la factura');
    },
  });
}

export function useDeleteInvoice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await invoicesTable()
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Factura eliminada correctamente');
    },
    onError: () => {
      toast.error('Error al eliminar la factura');
    },
  });
}
