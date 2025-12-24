import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface AccountAllowedCategory {
  id: string;
  account_id: string;
  category_id: string;
  created_at: string;
}

export function useAccountAllowedCategories(accountId: string | null) {
  return useQuery({
    queryKey: ['account_allowed_categories', accountId],
    queryFn: async () => {
      if (!accountId) return [];
      
      const { data, error } = await supabase
        .from('account_allowed_categories')
        .select('*')
        .eq('account_id', accountId);
      
      if (error) throw error;
      return data as AccountAllowedCategory[];
    },
    enabled: !!accountId,
  });
}

export function useAllAccountAllowedCategories() {
  return useQuery({
    queryKey: ['all_account_allowed_categories'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('account_allowed_categories')
        .select('*');
      
      if (error) throw error;
      return data as AccountAllowedCategory[];
    },
  });
}

export function useUpdateAccountCategories() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ accountId, categoryIds }: { accountId: string; categoryIds: string[] }) => {
      // First delete all existing categories for this account
      const { error: deleteError } = await supabase
        .from('account_allowed_categories')
        .delete()
        .eq('account_id', accountId);
      
      if (deleteError) throw deleteError;
      
      // If no categories selected, we're done (account allows all categories)
      if (categoryIds.length === 0) {
        return [];
      }
      
      // Insert new category associations
      const inserts = categoryIds.map(categoryId => ({
        account_id: accountId,
        category_id: categoryId,
      }));
      
      const { data, error } = await supabase
        .from('account_allowed_categories')
        .insert(inserts)
        .select();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['account_allowed_categories'] });
      queryClient.invalidateQueries({ queryKey: ['all_account_allowed_categories'] });
      toast.success('Categorías de la cuenta actualizadas correctamente');
    },
    onError: (error) => {
      toast.error('Error al actualizar categorías: ' + error.message);
    },
  });
}
