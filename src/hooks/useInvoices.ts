import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type InvoiceStatus = 'pending' | 'partial' | 'paid' | 'cancelled';
export type PaymentStatus = 'pending' | 'partial' | 'paid' | 'overdue';
export type Currency = 'MXN' | 'USD' | 'EUR';

export interface Invoice {
  id: string;
  client_id: string | null;
  contact_id: string;
  invoice_number: string;
  uuid_sat: string | null;
  purchase_order: string | null;
  issue_date: string;
  due_date: string;
  collection_date: string | null;
  currency: Currency;
  amount: number;
  status: InvoiceStatus;
  payment_status: PaymentStatus;
  paid_amount: number;
  notes: string | null;
  collaborator_id: string | null;
  branch_id: string | null;
  created_by: string | null;
  documentation_complete: boolean;
  review_complete: boolean;
  counterreceipt_complete: boolean;
  portal_complete: boolean;
  created_at: string;
  updated_at: string;
  // Joined data - now from clients table with special conditions
  client?: {
    id: string;
    name: string;
    rfc: string | null;
    requires_review: boolean;
    requires_counterreceipt: boolean;
    requires_portal_entry: boolean;
  } | null;
  // Legacy contact reference (for backwards compatibility)
  contact?: {
    id: string;
    name: string;
    business_name: string | null;
    type: string;
    rfc: string | null;
  };
  collaborator?: {
    id: string;
    name: string;
  } | null;
  branch?: {
    id: string;
    name: string;
  } | null;
}

export interface CreateInvoiceData {
  client_id: string;
  invoice_number: string;
  uuid_sat?: string | null;
  purchase_order?: string | null;
  issue_date: string;
  due_date: string;
  collection_date?: string | null;
  currency?: Currency;
  amount: number;
  collaborator_id?: string | null;
  branch_id?: string | null;
  notes?: string | null;
}

export interface UpdateInvoiceData extends Partial<CreateInvoiceData> {
  id: string;
  status?: InvoiceStatus;
  payment_status?: PaymentStatus;
  paid_amount?: number;
  documentation_complete?: boolean;
  review_complete?: boolean;
  counterreceipt_complete?: boolean;
  portal_complete?: boolean;
}

// Type-safe wrapper for invoices table queries
const invoicesTable = () => supabase.from('invoices' as any);

export function useInvoices(filters?: {
  status?: InvoiceStatus;
  payment_status?: PaymentStatus;
  client_id?: string;
  from_date?: string;
  to_date?: string;
}) {
  return useQuery({
    queryKey: ['invoices', filters],
    queryFn: async (): Promise<Invoice[]> => {
      let query = invoicesTable()
        .select(`
          *,
          client:clients(id, name, rfc, requires_review, requires_counterreceipt, requires_portal_entry),
          contact:contacts(id, name, type, rfc),
          collaborator:collaborators!invoices_collaborator_id_fkey(id, name),
          branch:branches(id, name)
        `)
        .order('due_date', { ascending: true });

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }
      if (filters?.payment_status) {
        query = query.eq('payment_status', filters.payment_status);
      }
      if (filters?.client_id) {
        query = query.eq('client_id', filters.client_id);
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
        .select(`
          *,
          client:clients(id, name, rfc, requires_review, requires_counterreceipt, requires_portal_entry),
          contact:contacts(id, name, type, rfc),
          collaborator:collaborators!invoices_collaborator_id_fkey(id, name),
          branch:branches(id, name)
        `)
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
          client_id: data.client_id,
          // contact_id is now nullable and not required
          invoice_number: data.invoice_number.trim(),
          uuid_sat: data.uuid_sat?.trim() || null,
          purchase_order: data.purchase_order?.trim() || null,
          issue_date: data.issue_date,
          due_date: data.due_date,
          collection_date: data.collection_date || null,
          currency: data.currency || 'MXN',
          amount: data.amount,
          collaborator_id: data.collaborator_id || null,
          branch_id: data.branch_id || null,
          notes: data.notes?.trim() || null,
        })
        .select(`
          *,
          client:clients(id, name, rfc, requires_review, requires_counterreceipt, requires_portal_entry),
          contact:contacts(id, name, type, rfc),
          collaborator:collaborators!invoices_collaborator_id_fkey(id, name),
          branch:branches(id, name)
        `)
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
      
      if (data.client_id !== undefined) {
        updateData.client_id = data.client_id;
        // Don't update contact_id - it's legacy and nullable now
      }
      if (data.invoice_number !== undefined) updateData.invoice_number = data.invoice_number.trim();
      if (data.uuid_sat !== undefined) updateData.uuid_sat = data.uuid_sat?.trim() || null;
      if (data.purchase_order !== undefined) updateData.purchase_order = data.purchase_order?.trim() || null;
      if (data.issue_date !== undefined) updateData.issue_date = data.issue_date;
      if (data.due_date !== undefined) updateData.due_date = data.due_date;
      if (data.collection_date !== undefined) updateData.collection_date = data.collection_date;
      if (data.currency !== undefined) updateData.currency = data.currency;
      if (data.amount !== undefined) updateData.amount = data.amount;
      if (data.status !== undefined) updateData.status = data.status;
      if (data.payment_status !== undefined) updateData.payment_status = data.payment_status;
      if (data.paid_amount !== undefined) updateData.paid_amount = data.paid_amount;
      if (data.collaborator_id !== undefined) updateData.collaborator_id = data.collaborator_id;
      if (data.branch_id !== undefined) updateData.branch_id = data.branch_id;
      if (data.notes !== undefined) updateData.notes = data.notes?.trim() || null;
      if (data.documentation_complete !== undefined) updateData.documentation_complete = data.documentation_complete;
      if (data.review_complete !== undefined) updateData.review_complete = data.review_complete;
      if (data.counterreceipt_complete !== undefined) updateData.counterreceipt_complete = data.counterreceipt_complete;
      if (data.portal_complete !== undefined) updateData.portal_complete = data.portal_complete;

      const { data: result, error } = await invoicesTable()
        .update(updateData)
        .eq('id', data.id)
        .select(`
          *,
          client:clients(id, name, rfc, requires_review, requires_counterreceipt, requires_portal_entry),
          contact:contacts(id, name, type, rfc),
          collaborator:collaborators!invoices_collaborator_id_fkey(id, name),
          branch:branches(id, name)
        `)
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

// Helper functions
export function isInvoiceOverdue(invoice: Invoice): boolean {
  if (invoice.payment_status === 'paid') return false;
  return new Date(invoice.due_date) < new Date();
}

export function getDaysUntilDue(invoice: Invoice): number {
  const today = new Date();
  const dueDate = new Date(invoice.due_date);
  const diffTime = dueDate.getTime() - today.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}
