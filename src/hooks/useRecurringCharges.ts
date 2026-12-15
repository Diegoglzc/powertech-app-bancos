import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import type { RecurringChargeStatus } from '@/lib/recurringChargeStatus';

export interface RecurringCharge {
  id: string;
  contact_id: string;
  account_id: string;
  category_id: string | null;
  description: string;
  amount: number;
  currency: 'MXN' | 'USD' | 'EUR';
  periodicity: 'weekly' | 'biweekly' | 'monthly' | 'bimonthly' | 'quarterly' | 'semiannual' | 'annual';
  payment_day: number;
  start_date: string;
  end_date: string | null;
  is_automatic: boolean;
  is_active: boolean;
  status: RecurringChargeStatus;
  status_changed_at: string | null;
  created_at: string;
  updated_at: string;
  contact?: { name: string };
  account?: { account_alias: string };
  category?: { name: string };
}

export interface RecurringChargeInstance {
  id: string;
  recurring_charge_id: string;
  due_date: string;
  expected_amount: number;
  actual_amount: number | null;
  status: 'pending' | 'paid' | 'skipped' | 'overdue';
  movement_id: string | null;
  paid_date: string | null;
  notes: string | null;
  created_at: string;
  recurring_charge?: RecurringCharge;
}

export interface CreateRecurringChargeData {
  contact_id: string;
  account_id: string;
  category_id?: string;
  description: string;
  amount: number;
  currency: 'MXN' | 'USD' | 'EUR';
  periodicity: 'weekly' | 'biweekly' | 'monthly' | 'bimonthly' | 'quarterly' | 'semiannual' | 'annual';
  payment_day: number;
  start_date: string;
  end_date?: string;
  is_automatic: boolean;
}

// Scheduled payments are created by the database (see AGENTS.md). This asks it,
// once per day and browser session, to top up the 12-month window.
let scheduledPaymentsCheckedOn: string | null = null;

async function ensureScheduledPayments(force = false): Promise<number> {
  const today = new Date().toDateString();
  if (!force && scheduledPaymentsCheckedOn === today) return 0;
  const { data, error } = await supabase.rpc('sync_recurring_charge_instances');
  if (error) throw error;
  scheduledPaymentsCheckedOn = today;
  return data ?? 0;
}

async function ensureScheduledPaymentsQuietly() {
  try {
    await ensureScheduledPayments();
  } catch (error) {
    // Never hide the existing payments because the top-up failed.
    console.error('No se pudieron revisar los pagos programados:', error);
  }
}

export function useRecurringCharges() {
  return useQuery({
    queryKey: ['recurring-charges'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recurring_charges')
        .select(`
          *,
          contact:contacts(name),
          account:bank_accounts(account_alias),
          category:movement_categories(name)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data as RecurringCharge[];
    },
  });
}

export function useRecurringChargeInstances(chargeId?: string) {
  return useQuery({
    queryKey: ['recurring-charge-instances', chargeId],
    queryFn: async () => {
      await ensureScheduledPaymentsQuietly();

      let query = supabase
        .from('recurring_charge_instances')
        .select(`
          *,
          recurring_charge:recurring_charges(
            *,
            contact:contacts(name),
            account:bank_accounts(account_alias),
            category:movement_categories(name)
          )
        `)
        .order('due_date', { ascending: true });

      if (chargeId) {
        query = query.eq('recurring_charge_id', chargeId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as RecurringChargeInstance[];
    },
  });
}

export function usePendingPayments() {
  return useQuery({
    queryKey: ['pending-payments'],
    queryFn: async () => {
      const today = new Date().toISOString().split('T')[0];
      const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      await ensureScheduledPaymentsQuietly();

      // Paused charges do not alert.
      const { data, error } = await supabase
        .from('recurring_charge_instances')
        .select(`
          *,
          recurring_charge:recurring_charges!inner(
            *,
            contact:contacts(name),
            account:bank_accounts(account_alias)
          )
        `)
        .eq('recurring_charge.is_active', true)
        .eq('recurring_charge.status', 'active')
        .in('status', ['pending', 'overdue'])
        .lte('due_date', nextWeek)
        .order('due_date', { ascending: true });

      if (error) throw error;
      return data as RecurringChargeInstance[];
    },
  });
}

export function useCreateRecurringCharge() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (data: CreateRecurringChargeData) => {
      const { data: charge, error } = await supabase
        .from('recurring_charges')
        .insert(data)
        .select()
        .single();

      if (error) throw error;

      // The database schedules the payments of the new charge.
      return charge;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-charges'] });
      queryClient.invalidateQueries({ queryKey: ['recurring-charge-instances'] });
      queryClient.invalidateQueries({ queryKey: ['pending-payments'] });
      toast({ title: 'Cargo recurrente creado exitosamente' });
    },
    onError: (error: Error) => {
      toast({ title: 'Error al crear cargo recurrente', description: error.message, variant: 'destructive' });
    },
  });
}

export function useUpdateRecurringCharge() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, ...data }: Partial<CreateRecurringChargeData> & { id: string }) => {
      const { error } = await supabase
        .from('recurring_charges')
        .update(data)
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-charges'] });
      queryClient.invalidateQueries({ queryKey: ['recurring-charge-instances'] });
      queryClient.invalidateQueries({ queryKey: ['pending-payments'] });
      toast({ title: 'Cargo recurrente actualizado' });
    },
    onError: (error: Error) => {
      toast({ title: 'Error al actualizar', description: error.message, variant: 'destructive' });
    },
  });
}

export function useToggleRecurringChargeStatus() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase
        .from('recurring_charges')
        .update({ is_active })
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: (_, { is_active }) => {
      queryClient.invalidateQueries({ queryKey: ['recurring-charges'] });
      queryClient.invalidateQueries({ queryKey: ['recurring-charge-instances'] });
      queryClient.invalidateQueries({ queryKey: ['pending-payments'] });
      toast({ title: is_active ? 'Cargo activado' : 'Cargo desactivado' });
    },
    onError: (error: Error) => {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    },
  });
}

const STATUS_TOASTS: Record<RecurringChargeStatus, string> = {
  active: 'Cargo reactivado: sus pagos se programaron de nuevo',
  settled: 'Cargo marcado como liquidado',
  cancelled: 'Cargo cancelado',
};

export function useSetRecurringChargeStatus() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: RecurringChargeStatus }) => {
      const { error } = await supabase
        .from('recurring_charges')
        .update({ status })
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: (_, { status }) => {
      queryClient.invalidateQueries({ queryKey: ['recurring-charges'] });
      queryClient.invalidateQueries({ queryKey: ['recurring-charge-instances'] });
      queryClient.invalidateQueries({ queryKey: ['pending-payments'] });
      toast({ title: STATUS_TOASTS[status] });
    },
    onError: (error: Error) => {
      toast({ title: 'No se pudo cambiar el estatus', description: error.message, variant: 'destructive' });
    },
  });
}

export function useDeleteRecurringCharge() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('recurring_charges')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-charges'] });
      queryClient.invalidateQueries({ queryKey: ['recurring-charge-instances'] });
      queryClient.invalidateQueries({ queryKey: ['pending-payments'] });
      toast({ title: 'Cargo eliminado' });
    },
    onError: (error: Error) => {
      toast({ title: 'Error al eliminar', description: error.message, variant: 'destructive' });
    },
  });
}

export function useUpdateChargeInstance() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string; status?: string; actual_amount?: number; paid_date?: string; notes?: string; movement_id?: string }) => {
      const { error } = await supabase
        .from('recurring_charge_instances')
        .update(data)
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-charge-instances'] });
      queryClient.invalidateQueries({ queryKey: ['pending-payments'] });
      toast({ title: 'Pago actualizado' });
    },
    onError: (error: Error) => {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    },
  });
}

export function useSyncScheduledPayments() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: () => ensureScheduledPayments(true),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['recurring-charges'] });
      queryClient.invalidateQueries({ queryKey: ['recurring-charge-instances'] });
      queryClient.invalidateQueries({ queryKey: ['pending-payments'] });
      toast({
        title: created > 0 ? `Se programaron ${created} pagos faltantes` : 'Los pagos programados están al día',
      });
    },
    onError: (error: Error) => {
      toast({ title: 'Error al revisar los pagos', description: error.message, variant: 'destructive' });
    },
  });
}
