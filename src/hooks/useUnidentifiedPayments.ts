import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { TablesUpdate } from '@/integrations/supabase/types';

export const useUnidentifiedPayments = (categoryId: string | null) => {
  return useQuery({
    queryKey: ['unidentified-payments', categoryId],
    queryFn: async () => {
      if (!categoryId) return [];
      
      const { data, error } = await supabase
        .from('bank_movements')
        .select(`
          *,
          account:bank_accounts(
            id,
            account_alias,
            currency,
            bank:banks(name)
          )
        `)
        .eq('category_id', categoryId)
        .eq('is_identified', false)
        .order('movement_date', { ascending: false });
      
      if (error) throw error;
      return data;
    },
    enabled: !!categoryId,
  });
};

export const useUnidentifiedPaymentCategory = () => {
  return useQuery({
    queryKey: ['unidentified-payment-category'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('movement_categories')
        .select('*')
        .eq('type', 'income')
        .ilike('name', '%pago no identificado%')
        .single();
      
      if (error && error.code !== 'PGRST116') throw error;
      return data;
    },
  });
};

export const useMarkAsIdentified = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ 
      movementId, 
      contactId, 
      description,
      categoryId 
    }: { 
      movementId: string; 
      contactId?: string;
      description?: string;
      categoryId?: string;
    }) => {
      const updateData: TablesUpdate<'bank_movements'> = { is_identified: true };
      if (contactId) updateData.contact_id = contactId;
      if (description) updateData.description = description;
      if (categoryId) updateData.category_id = categoryId;
      
      const { error } = await supabase
        .from('bank_movements')
        .update(updateData)
        .eq('id', movementId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['unidentified-payments'] });
      toast.success('Pago marcado como identificado');
    },
    onError: (error) => {
      toast.error('Error al marcar el pago: ' + error.message);
    },
  });
};
