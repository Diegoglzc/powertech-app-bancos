import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { Database } from '@/integrations/supabase/types';

type MovementType = Database['public']['Enums']['movement_type'];

export interface CashFlowEntry {
  id: string;
  account_id: string;
  category_id: string | null;
  contact_id: string | null;
  scheduled_date: string;
  type: MovementType;
  amount: number;
  description: string | null;
  is_executed: boolean;
  executed_date: string | null;
  movement_id: string | null;
  created_at: string;
  updated_at: string;
  account?: { account_alias: string; currency: string };
  category?: { name: string };
  contact?: { name: string };
}

export interface CreateCashFlowEntryData {
  account_id: string;
  category_id?: string;
  contact_id?: string;
  scheduled_date: string;
  type: MovementType;
  amount: number;
  description?: string;
}

export function useCashFlowEntries(startDate?: string, endDate?: string) {
  return useQuery({
    queryKey: ['cash_flow_entries', startDate, endDate],
    queryFn: async () => {
      let query = supabase
        .from('cash_flow_entries')
        .select(`
          *,
          account:bank_accounts(account_alias, currency),
          category:movement_categories(name),
          contact:contacts(name)
        `)
        .order('scheduled_date', { ascending: true });

      if (startDate) {
        query = query.gte('scheduled_date', startDate);
      }
      if (endDate) {
        query = query.lte('scheduled_date', endDate);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as CashFlowEntry[];
    },
  });
}

export function useCreateCashFlowEntry() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateCashFlowEntryData) => {
      const { data: entry, error } = await supabase
        .from('cash_flow_entries')
        .insert(data)
        .select()
        .single();

      if (error) throw error;
      return entry;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash_flow_entries'] });
      toast.success('Proyección registrada correctamente');
    },
    onError: (error: Error) => {
      toast.error('Error al registrar: ' + error.message);
    },
  });
}

export function useUpdateCashFlowEntry() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...data }: Partial<CreateCashFlowEntryData> & { id: string; is_executed?: boolean; executed_date?: string; movement_id?: string }) => {
      const { error } = await supabase
        .from('cash_flow_entries')
        .update(data)
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash_flow_entries'] });
      toast.success('Proyección actualizada');
    },
    onError: (error: Error) => {
      toast.error('Error al actualizar: ' + error.message);
    },
  });
}

export function useDeleteCashFlowEntry() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('cash_flow_entries')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash_flow_entries'] });
      toast.success('Proyección eliminada');
    },
    onError: (error: Error) => {
      toast.error('Error al eliminar: ' + error.message);
    },
  });
}

export function useExecuteCashFlowEntry() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ entryId, movementId, executedDate }: { entryId: string; movementId: string; executedDate: string }) => {
      const { error } = await supabase
        .from('cash_flow_entries')
        .update({
          is_executed: true,
          executed_date: executedDate,
          movement_id: movementId,
        })
        .eq('id', entryId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash_flow_entries'] });
      queryClient.invalidateQueries({ queryKey: ['bank_movements'] });
      queryClient.invalidateQueries({ queryKey: ['bank_accounts'] });
      toast.success('Movimiento confirmado');
    },
    onError: (error: Error) => {
      toast.error('Error al confirmar: ' + error.message);
    },
  });
}
