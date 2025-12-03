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

export function useUpdateBank() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { data: existing } = await supabase
        .from('banks')
        .select('id')
        .ilike('name', name.trim())
        .neq('id', id)
        .maybeSingle();
      
      if (existing) {
        throw new Error('Ya existe un banco con este nombre');
      }

      const { data, error } = await supabase
        .from('banks')
        .update({ name: name.trim() })
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['banks'] });
      queryClient.invalidateQueries({ queryKey: ['bank_accounts'] });
      toast.success('Banco actualizado correctamente');
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}

export function useDeleteBank() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (id: string) => {
      // Check if bank has accounts
      const { data: accounts } = await supabase
        .from('bank_accounts')
        .select('id')
        .eq('bank_id', id)
        .limit(1);
      
      if (accounts && accounts.length > 0) {
        throw new Error('No se puede eliminar un banco que tiene cuentas registradas');
      }

      const { error } = await supabase
        .from('banks')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['banks'] });
      toast.success('Banco eliminado correctamente');
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
