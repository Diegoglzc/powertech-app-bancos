import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { PayrollItem, PayrollType } from '@/components/movements/PayrollBreakdownPanel';

const payrollTypeLabels: Record<PayrollType, string> = {
  nomina: 'Nómina',
  aguinaldo: 'Aguinaldo',
  ptu: 'PTU',
};

interface CreatePayrollMovementsParams {
  accountId: string;
  date: string;
  categoryId: string;
  categoryName: string;
  payrollType: PayrollType;
  items: PayrollItem[];
  contactId?: string | null;
}

export const useCreatePayrollMovements = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      accountId,
      date,
      categoryId,
      categoryName,
      payrollType,
      items,
      contactId,
    }: CreatePayrollMovementsParams) => {
      // Get current account balance
      const { data: account, error: accountError } = await supabase
        .from('bank_accounts')
        .select('current_balance')
        .eq('id', accountId)
        .single();

      if (accountError) throw accountError;

      let currentBalance = Number(account.current_balance);
      const payrollLabel = payrollTypeLabels[payrollType];
      const movements = [];

      // Create one movement per employee
      for (const item of items) {
        const amount = parseFloat(item.amount);
        const balanceAfter = currentBalance - amount;
        
        const description = `${categoryName} - ${payrollLabel} - ${item.employeeName}`;
        
        movements.push({
          account_id: accountId,
          movement_date: date,
          type: 'expense' as const,
          category_id: categoryId,
          amount: amount,
          description: description,
          reference: null,
          contact_id: contactId || null,
          balance_after: balanceAfter,
        });

        currentBalance = balanceAfter;
      }

      // Insert all movements
      const { error: insertError } = await supabase
        .from('bank_movements')
        .insert(movements);

      if (insertError) throw insertError;

      // Update account balance with final balance
      const { error: updateError } = await supabase
        .from('bank_accounts')
        .update({ current_balance: currentBalance })
        .eq('id', accountId);

      if (updateError) throw updateError;

      return { count: movements.length };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['bank-movements'] });
      queryClient.invalidateQueries({ queryKey: ['recent-movements'] });
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      toast.success(`${data.count} movimientos de nómina registrados correctamente`);
    },
    onError: (error) => {
      toast.error('Error al registrar los movimientos de nómina: ' + error.message);
    },
  });
};
