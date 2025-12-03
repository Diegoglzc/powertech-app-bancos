import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export function useBanks() {
  return useQuery({
    queryKey: ['banks'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('banks')
        .select('*')
        .order('name');
      
      if (error) throw error;
      return data;
    },
  });
}

export function useCreateBank() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (name: string) => {
      // Check for duplicate bank name
      const { data: existing } = await supabase
        .from('banks')
        .select('id')
        .ilike('name', name.trim())
        .maybeSingle();
      
      if (existing) {
        throw new Error('Ya existe un banco con este nombre');
      }

      const { data, error } = await supabase
        .from('banks')
        .insert({ name: name.trim() })
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['banks'] });
      toast.success('Banco registrado correctamente');
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
