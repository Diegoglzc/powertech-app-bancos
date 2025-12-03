import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { Database } from '@/integrations/supabase/types';

type MovementType = Database['public']['Enums']['movement_type'];

interface CreateCategoryData {
  name: string;
  type: MovementType;
  description?: string | null;
}

export function useCategories() {
  return useQuery({
    queryKey: ['movement_categories'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('movement_categories')
        .select('*')
        .order('name');
      
      if (error) throw error;
      return data;
    },
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (categoryData: CreateCategoryData) => {
      const { data, error } = await supabase
        .from('movement_categories')
        .insert({
          name: categoryData.name,
          type: categoryData.type,
          description: categoryData.description,
        })
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['movement_categories'] });
      toast.success('Categoría registrada correctamente');
    },
    onError: (error) => {
      toast.error('Error al registrar la categoría: ' + error.message);
    },
  });
}
