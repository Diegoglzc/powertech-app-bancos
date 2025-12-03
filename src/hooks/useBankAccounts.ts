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
      // Check for duplicate account number in the same bank
      const { data: existingByNumber } = await supabase
        .from('bank_accounts')
        .select('id')
        .eq('bank_id', accountData.bank_id)
        .eq('account_number', accountData.account_number.trim())
        .maybeSingle();
      
      if (existingByNumber) {
        throw new Error('Ya existe una cuenta con este número en el mismo banco');
      }

      // Check for duplicate alias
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
