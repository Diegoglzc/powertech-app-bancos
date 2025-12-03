import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { Database } from '@/integrations/supabase/types';

type AccountType = Database['public']['Enums']['account_type'];
type CurrencyType = Database['public']['Enums']['currency_type'];

interface CreateAccountData {
  bank_id: string;
  account_number: string;
  account_alias: string;
  currency: CurrencyType;
  account_type: AccountType;
  initial_balance: number;
  credit_limit?: number | null;
}

interface UpdateAccountData {
  id: string;
  account_alias: string;
  account_type: AccountType;
  credit_limit?: number | null;
  is_active: boolean;
}

export function useBankAccounts() {
  return useQuery({
    queryKey: ['bank_accounts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_accounts')
        .select(`
          *,
          banks (name)
        `)
        .order('account_alias');
      
      if (error) throw error;
      return data;
    },
  });
}

export function useCreateBankAccount() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (accountData: CreateAccountData) => {
      const { data: existingByNumber } = await supabase
        .from('bank_accounts')
        .select('id')
        .eq('bank_id', accountData.bank_id)
        .eq('account_number', accountData.account_number.trim())
        .maybeSingle();
      
      if (existingByNumber) {
        throw new Error('Ya existe una cuenta con este número en el mismo banco');
      }

      const { data: existingByAlias } = await supabase
        .from('bank_accounts')
        .select('id')
        .ilike('account_alias', accountData.account_alias.trim())
        .maybeSingle();
      
      if (existingByAlias) {
        throw new Error('Ya existe una cuenta con este alias');
      }

      const { data, error } = await supabase
        .from('bank_accounts')
        .insert({
          bank_id: accountData.bank_id,
          account_number: accountData.account_number.trim(),
          account_alias: accountData.account_alias.trim(),
          currency: accountData.currency,
          account_type: accountData.account_type,
          initial_balance: accountData.initial_balance,
          current_balance: accountData.initial_balance,
          credit_limit: accountData.credit_limit,
        })
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank_accounts'] });
      toast.success('Cuenta registrada correctamente');
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}

export function useUpdateBankAccount() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (accountData: UpdateAccountData) => {
      const { data: existingByAlias } = await supabase
        .from('bank_accounts')
        .select('id')
        .ilike('account_alias', accountData.account_alias.trim())
        .neq('id', accountData.id)
        .maybeSingle();
      
      if (existingByAlias) {
        throw new Error('Ya existe una cuenta con este alias');
      }

      const { data, error } = await supabase
        .from('bank_accounts')
        .update({
          account_alias: accountData.account_alias.trim(),
          account_type: accountData.account_type,
          credit_limit: accountData.credit_limit,
          is_active: accountData.is_active,
        })
        .eq('id', accountData.id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank_accounts'] });
      toast.success('Cuenta actualizada correctamente');
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}

export function useToggleAccountStatus() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { data, error } = await supabase
        .from('bank_accounts')
        .update({ is_active })
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['bank_accounts'] });
      toast.success(data.is_active ? 'Cuenta activada' : 'Cuenta desactivada');
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}

export function useDeleteBankAccount() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (id: string) => {
      // Check if account has movements
      const { data: movements } = await supabase
        .from('bank_movements')
        .select('id')
        .eq('account_id', id)
        .limit(1);
      
      if (movements && movements.length > 0) {
        throw new Error('No se puede eliminar una cuenta que tiene movimientos registrados');
      }

      const { error } = await supabase
        .from('bank_accounts')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank_accounts'] });
      toast.success('Cuenta eliminada correctamente');
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}

export function useAccountHasMovements(accountId: string | null) {
  return useQuery({
    queryKey: ['account_movements_check', accountId],
    queryFn: async () => {
      if (!accountId) return false;
      
      const { data } = await supabase
        .from('bank_movements')
        .select('id')
        .eq('account_id', accountId)
        .limit(1);
      
      return data && data.length > 0;
    },
    enabled: !!accountId,
  });
}
