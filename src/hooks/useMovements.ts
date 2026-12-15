import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { Database } from '@/integrations/supabase/types';
import { balanceAfterMovementEdit } from '@/lib/movementBalance';

type BankMovement = Database['public']['Tables']['bank_movements']['Row'];
type BankMovementInsert = Database['public']['Tables']['bank_movements']['Insert'];

export interface MovementWithRelations extends BankMovement {
  account?: {
    id: string;
    account_alias: string;
    currency: string;
    bank?: {
      name: string;
    };
  };
  category?: {
    id: string;
    name: string;
    type: string;
  };
  contact?: {
    id: string;
    name: string;
    type: string;
  };
  client?: {
    id: string;
    name: string;
    rfc: string | null;
  };
}

export const useMovements = (filters?: {
  accountId?: string;
  type?: string;
  startDate?: string;
  endDate?: string;
}) => {
  return useQuery({
    queryKey: ['bank-movements', filters],
    queryFn: async () => {
      let query = supabase
        .from('bank_movements')
        .select(`
          *,
          account:bank_accounts(
            id,
            account_alias,
            currency,
            bank:banks(name)
          ),
          category:movement_categories(
            id,
            name,
            type
          ),
          contact:contacts(
            id,
            name,
            type
          ),
          client:clients(
            id,
            name,
            rfc
          )
        `)
        .order('movement_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (filters?.accountId && filters.accountId !== 'all') {
        query = query.eq('account_id', filters.accountId);
      }
      if (filters?.type && filters.type !== 'all') {
        query = query.eq('type', filters.type as 'income' | 'expense' | 'transfer');
      }
      if (filters?.startDate) {
        query = query.gte('movement_date', filters.startDate);
      }
      if (filters?.endDate) {
        query = query.lte('movement_date', filters.endDate);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as MovementWithRelations[];
    },
  });
};

export const useRecentMovements = (limit: number = 10) => {
  return useQuery({
    queryKey: ['recent-movements', limit],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_movements')
        .select(`
          *,
          account:bank_accounts(
            id,
            account_alias,
            currency,
            bank:banks(name)
          ),
          category:movement_categories(
            id,
            name,
            type
          ),
          contact:contacts(
            id,
            name,
            type
          ),
          client:clients(
            id,
            name,
            rfc
          )
        `)
        .order('movement_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw error;
      return data as MovementWithRelations[];
    },
  });
};

export const useCreateMovement = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (movement: Omit<BankMovementInsert, 'id' | 'created_at' | 'updated_at' | 'balance_after'>) => {
      // Get current account balance and type
      const { data: account, error: accountError } = await supabase
        .from('bank_accounts')
        .select('current_balance, account_alias, account_type, credit_limit')
        .eq('id', movement.account_id)
        .single();

      if (accountError) throw accountError;

      const currentBalance = Number(account.current_balance);
      const amount = Number(movement.amount);
      const isCreditAccount = account.account_type === 'credit';
      
      // Calculate new balance
      let balanceAfter: number;
      if (movement.type === 'income') {
        balanceAfter = currentBalance + amount;
      } else {
        balanceAfter = currentBalance - amount;
      }

      // Validate balance won't go negative (except for credit accounts)
      if (balanceAfter < 0 && !isCreditAccount) {
        throw new Error(`Saldo insuficiente en la cuenta "${account.account_alias}". Saldo actual: ${currentBalance.toLocaleString('es-MX', { minimumFractionDigits: 2 })}, Monto del movimiento: ${amount.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`);
      }

      // For credit accounts, validate against credit limit
      if (isCreditAccount && balanceAfter < 0) {
        const creditLimit = Number(account.credit_limit || 0);
        const usedCredit = Math.abs(balanceAfter);
        if (usedCredit > creditLimit) {
          throw new Error(`Excede el límite de crédito de la cuenta "${account.account_alias}". Límite: ${creditLimit.toLocaleString('es-MX', { minimumFractionDigits: 2 })}, Uso intentado: ${usedCredit.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`);
        }
      }

      // Insert movement
      const { data, error } = await supabase
        .from('bank_movements')
        .insert({
          ...movement,
          balance_after: balanceAfter,
        })
        .select()
        .single();

      if (error) throw error;

      // Update account balance
      const { error: updateError } = await supabase
        .from('bank_accounts')
        .update({ current_balance: balanceAfter })
        .eq('id', movement.account_id);

      if (updateError) throw updateError;

      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-movements'] });
      queryClient.invalidateQueries({ queryKey: ['recent-movements'] });
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      toast.success('Movimiento registrado correctamente');
    },
    onError: (error) => {
      toast.error('Error al registrar el movimiento: ' + error.message);
    },
  });
};

export const useCreateTransfer = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      sourceAccountId,
      destinationAccountId,
      sourceAmount,
      destinationAmount,
      date,
      sourceDescription,
      destinationDescription,
      reference,
    }: {
      sourceAccountId: string;
      destinationAccountId: string;
      sourceAmount: number;
      destinationAmount: number;
      date: string;
      sourceDescription: string;
      destinationDescription: string;
      reference?: string;
    }) => {
      // Get source account balance and type
      const { data: sourceAccount, error: sourceError } = await supabase
        .from('bank_accounts')
        .select('current_balance, account_alias, account_type, credit_limit')
        .eq('id', sourceAccountId)
        .single();

      if (sourceError) throw sourceError;

      // Get destination account balance
      const { data: destAccount, error: destError } = await supabase
        .from('bank_accounts')
        .select('current_balance')
        .eq('id', destinationAccountId)
        .single();

      if (destError) throw destError;

      const sourceBalanceAfter = Number(sourceAccount.current_balance) - sourceAmount;
      const destBalanceAfter = Number(destAccount.current_balance) + destinationAmount;
      const isSourceCreditAccount = sourceAccount.account_type === 'credit';

      // Validate source balance won't go negative (except for credit accounts)
      if (sourceBalanceAfter < 0 && !isSourceCreditAccount) {
        throw new Error(`Saldo insuficiente en la cuenta "${sourceAccount.account_alias}". Saldo actual: ${Number(sourceAccount.current_balance).toLocaleString('es-MX', { minimumFractionDigits: 2 })}, Monto del traspaso: ${sourceAmount.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`);
      }

      // For credit accounts, validate against credit limit
      if (isSourceCreditAccount && sourceBalanceAfter < 0) {
        const creditLimit = Number(sourceAccount.credit_limit || 0);
        const usedCredit = Math.abs(sourceBalanceAfter);
        if (usedCredit > creditLimit) {
          throw new Error(`Excede el límite de crédito de la cuenta "${sourceAccount.account_alias}". Límite: ${creditLimit.toLocaleString('es-MX', { minimumFractionDigits: 2 })}, Uso intentado: ${usedCredit.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`);
        }
      }

      // Insert expense movement (source)
      const { error: expenseError } = await supabase
        .from('bank_movements')
        .insert({
          account_id: sourceAccountId,
          type: 'expense',
          amount: sourceAmount,
          movement_date: date,
          description: sourceDescription,
          reference,
          balance_after: sourceBalanceAfter,
        });

      if (expenseError) throw expenseError;

      // Insert income movement (destination)
      const { error: incomeError } = await supabase
        .from('bank_movements')
        .insert({
          account_id: destinationAccountId,
          type: 'income',
          amount: destinationAmount,
          movement_date: date,
          description: destinationDescription,
          reference,
          balance_after: destBalanceAfter,
        });

      if (incomeError) throw incomeError;

      // Update source account balance
      const { error: updateSourceError } = await supabase
        .from('bank_accounts')
        .update({ current_balance: sourceBalanceAfter })
        .eq('id', sourceAccountId);

      if (updateSourceError) throw updateSourceError;

      // Update destination account balance
      const { error: updateDestError } = await supabase
        .from('bank_accounts')
        .update({ current_balance: destBalanceAfter })
        .eq('id', destinationAccountId);

      if (updateDestError) throw updateDestError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-movements'] });
      queryClient.invalidateQueries({ queryKey: ['recent-movements'] });
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      toast.success('Traspaso registrado correctamente');
    },
    onError: (error) => {
      toast.error('Error al registrar el traspaso: ' + error.message);
    },
  });
};

export const useDeleteMovement = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (movementId: string) => {
      // Get movement details first
      const { data: movement, error: getError } = await supabase
        .from('bank_movements')
        .select('*')
        .eq('id', movementId)
        .single();

      if (getError) throw getError;

      // Get current account balance, alias and type
      const { data: account, error: accountError } = await supabase
        .from('bank_accounts')
        .select('current_balance, account_alias, account_type, credit_limit')
        .eq('id', movement.account_id)
        .single();

      if (accountError) throw accountError;

      const isCreditAccount = account.account_type === 'credit';

      // Calculate new balance (reverse the movement)
      let newBalance: number;
      if (movement.type === 'income') {
        newBalance = Number(account.current_balance) - Number(movement.amount);
      } else {
        newBalance = Number(account.current_balance) + Number(movement.amount);
      }

      // Validate balance won't go negative when deleting an income (except for credit accounts)
      if (newBalance < 0 && !isCreditAccount) {
        throw new Error(`No se puede eliminar este movimiento. La cuenta "${account.account_alias}" quedaría con saldo negativo.`);
      }

      // For credit accounts, validate against credit limit
      if (isCreditAccount && newBalance < 0) {
        const creditLimit = Number(account.credit_limit || 0);
        const usedCredit = Math.abs(newBalance);
        if (usedCredit > creditLimit) {
          throw new Error(`No se puede eliminar este movimiento. Excedería el límite de crédito de la cuenta "${account.account_alias}".`);
        }
      }

      // Delete movement
      const { error: deleteError } = await supabase
        .from('bank_movements')
        .delete()
        .eq('id', movementId);

      if (deleteError) throw deleteError;

      // Update account balance
      const { error: updateError } = await supabase
        .from('bank_accounts')
        .update({ current_balance: newBalance })
        .eq('id', movement.account_id);

      if (updateError) throw updateError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-movements'] });
      queryClient.invalidateQueries({ queryKey: ['recent-movements'] });
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      toast.success('Movimiento eliminado correctamente');
    },
    onError: (error) => {
      toast.error('Error al eliminar el movimiento: ' + error.message);
    },
  });
};

export const useUpdateMovement = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      movement_date,
      amount,
      description,
      reference,
    }: {
      id: string;
      movement_date: string;
      amount: number;
      description: string | null;
      reference: string | null;
    }) => {
      const { data: movement, error: getError } = await supabase
        .from('bank_movements')
        .select('id, account_id, type, amount, balance_after')
        .eq('id', id)
        .single();

      if (getError) throw getError;

      const { data: account, error: accountError } = await supabase
        .from('bank_accounts')
        .select('current_balance, account_alias, account_type, credit_limit')
        .eq('id', movement.account_id)
        .single();

      if (accountError) throw accountError;

      const result = balanceAfterMovementEdit({
        currentBalance: Number(account.current_balance),
        type: movement.type,
        oldAmount: Number(movement.amount),
        newAmount: amount,
        accountType: account.account_type,
        creditLimit: account.credit_limit,
      });

      if (result.ok === false) {
        throw new Error(
          result.reason === 'credit_limit'
            ? `Excedería el límite de crédito de la cuenta "${account.account_alias}".`
            : `La cuenta "${account.account_alias}" quedaría con saldo negativo.`,
        );
      }

      const { data: updated, error: updateError } = await supabase
        .from('bank_movements')
        .update({
          movement_date,
          amount,
          description,
          reference,
          balance_after: Math.round((Number(movement.balance_after) + result.delta) * 100) / 100,
        })
        .eq('id', id)
        .select('id');

      if (updateError) throw updateError;
      if (!updated || updated.length === 0) {
        throw new Error('No tienes permiso para editar este movimiento.');
      }

      if (result.delta !== 0) {
        const { data: updatedAccount, error: balanceError } = await supabase
          .from('bank_accounts')
          .update({ current_balance: result.newBalance })
          .eq('id', movement.account_id)
          .select('id');

        if (balanceError) throw balanceError;
        if (!updatedAccount || updatedAccount.length === 0) {
          throw new Error('No se pudo actualizar el saldo de la cuenta.');
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-movements'] });
      queryClient.invalidateQueries({ queryKey: ['recent-movements'] });
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      toast.success('Movimiento actualizado correctamente');
    },
    onError: (error) => {
      toast.error('Error al actualizar el movimiento: ' + error.message);
    },
  });
};
