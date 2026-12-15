import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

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
  is_approved: boolean;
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
      
      const { data, error } = await supabase
        .from('recurring_charge_instances')
        .select(`
          *,
          recurring_charge:recurring_charges(
            *,
            contact:contacts(name),
            account:bank_accounts(account_alias)
          )
        `)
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

      // Un cargo pendiente de aprobación no genera pagos hasta que el administrador lo aprueba
      if (charge.is_approved) {
        const instances = generateInstances(charge, 12);
        if (instances.length > 0) {
          const { error: instanceError } = await supabase
            .from('recurring_charge_instances')
            .insert(instances);
          if (instanceError) throw instanceError;
        }
      }

      return charge;
    },
    onSuccess: (charge) => {
      queryClient.invalidateQueries({ queryKey: ['recurring-charges'] });
      queryClient.invalidateQueries({ queryKey: ['recurring-charge-instances'] });
      queryClient.invalidateQueries({ queryKey: ['pending-payments'] });
      toast(
        charge.is_approved
          ? { title: 'Cargo recurrente creado exitosamente' }
          : {
              title: 'Cargo registrado, pendiente de aprobación',
              description: 'Comenzará a funcionar cuando el administrador lo apruebe.',
            },
      );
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

export function useApproveRecurringCharge() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data: approved, error } = await supabase
        .from('recurring_charges')
        .update({ is_approved: true })
        .eq('id', id)
        .select();

      if (error) throw error;
      const charge = approved?.[0];
      if (!charge || !charge.is_approved) {
        throw new Error('Solo el administrador puede aprobar un cargo recurrente.');
      }

      // Al aprobarse, el cargo comienza a funcionar: se generan sus pagos programados
      const { count, error: countError } = await supabase
        .from('recurring_charge_instances')
        .select('id', { count: 'exact', head: true })
        .eq('recurring_charge_id', id);

      if (countError) throw countError;

      if (!count) {
        const instances = generateInstances(charge, 12);
        if (instances.length > 0) {
          const { error: instanceError } = await supabase
            .from('recurring_charge_instances')
            .insert(instances);
          if (instanceError) throw instanceError;
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-charges'] });
      queryClient.invalidateQueries({ queryKey: ['recurring-charge-instances'] });
      queryClient.invalidateQueries({ queryKey: ['pending-payments'] });
      toast({ title: 'Cargo aprobado', description: 'Ya comenzó a funcionar.' });
    },
    onError: (error: Error) => {
      toast({ title: 'Error al aprobar', description: error.message, variant: 'destructive' });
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
      toast({ title: is_active ? 'Cargo activado' : 'Cargo desactivado' });
    },
    onError: (error: Error) => {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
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

function generateInstances(charge: any, monthsAhead: number) {
  const instances: any[] = [];
  const startDate = new Date(charge.start_date);
  const endDate = charge.end_date ? new Date(charge.end_date) : null;
  const maxDate = new Date();
  maxDate.setMonth(maxDate.getMonth() + monthsAhead);

  let currentDate = new Date(startDate);
  currentDate.setDate(Math.min(charge.payment_day, getDaysInMonth(currentDate)));

  while (currentDate <= maxDate && (!endDate || currentDate <= endDate)) {
    instances.push({
      recurring_charge_id: charge.id,
      due_date: currentDate.toISOString().split('T')[0],
      expected_amount: charge.amount,
      status: currentDate < new Date() ? 'overdue' : 'pending',
    });

    currentDate = getNextDate(currentDate, charge.periodicity, charge.payment_day);
  }

  return instances;
}

function getDaysInMonth(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

function getNextDate(date: Date, periodicity: string, paymentDay: number): Date {
  const next = new Date(date);
  
  switch (periodicity) {
    case 'weekly':
      next.setDate(next.getDate() + 7);
      break;
    case 'biweekly':
      next.setDate(next.getDate() + 14);
      break;
    case 'monthly':
      next.setMonth(next.getMonth() + 1);
      next.setDate(Math.min(paymentDay, getDaysInMonth(next)));
      break;
    case 'bimonthly':
      next.setMonth(next.getMonth() + 2);
      next.setDate(Math.min(paymentDay, getDaysInMonth(next)));
      break;
    case 'quarterly':
      next.setMonth(next.getMonth() + 3);
      next.setDate(Math.min(paymentDay, getDaysInMonth(next)));
      break;
    case 'semiannual':
      next.setMonth(next.getMonth() + 6);
      next.setDate(Math.min(paymentDay, getDaysInMonth(next)));
      break;
    case 'annual':
      next.setFullYear(next.getFullYear() + 1);
      next.setDate(Math.min(paymentDay, getDaysInMonth(next)));
      break;
  }
  
  return next;
}
