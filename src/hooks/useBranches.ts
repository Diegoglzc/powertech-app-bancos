import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface Branch {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function useBranches() {
  return useQuery({
    queryKey: ['branches'],
    queryFn: async (): Promise<Branch[]> => {
      const { data, error } = await supabase
        .from('branches')
        .select('*')
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      return (data || []) as Branch[];
    },
  });
}

export function useAllBranches() {
  return useQuery({
    queryKey: ['branches', 'all'],
    queryFn: async (): Promise<Branch[]> => {
      const { data, error } = await supabase
        .from('branches')
        .select('*')
        .order('name');

      if (error) throw error;
      return (data || []) as Branch[];
    },
  });
}

export function useCreateBranch() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (name: string): Promise<Branch> => {
      // Check for duplicate name
      const { data: existing } = await supabase
        .from('branches')
        .select('id')
        .ilike('name', name.trim())
        .maybeSingle();

      if (existing) {
        throw new Error('Ya existe una sucursal con ese nombre');
      }

      const { data, error } = await supabase
        .from('branches')
        .insert({ name: name.trim() })
        .select()
        .single();

      if (error) throw error;
      return data as Branch;
    },
    onSuccess: (createdBranch) => {
      // Optimistically update cache so the new branch appears immediately in dropdowns
      const insertAndSort = (old: unknown) => {
        const list = Array.isArray(old) ? old : [];
        if (!createdBranch) return list;
        const exists = list.some((b: any) => b?.id === createdBranch.id);
        const next = exists ? list : [...list, createdBranch];
        return [...next].sort((a: any, b: any) =>
          String(a?.name ?? '').localeCompare(String(b?.name ?? ''), 'es', { sensitivity: 'base' })
        );
      };

      queryClient.setQueryData(['branches'], insertAndSort);
      queryClient.setQueryData(['branches', 'all'], insertAndSort);

      queryClient.invalidateQueries({ queryKey: ['branches'] });
      queryClient.invalidateQueries({ queryKey: ['branches', 'all'] });
      toast.success('Sucursal creada correctamente');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Error al crear la sucursal');
    },
  });
}

export function useUpdateBranch() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }): Promise<Branch> => {
      // Check for duplicate name (excluding current)
      const { data: existing } = await supabase
        .from('branches')
        .select('id')
        .ilike('name', name.trim())
        .neq('id', id)
        .maybeSingle();

      if (existing) {
        throw new Error('Ya existe otra sucursal con ese nombre');
      }

      const { data, error } = await supabase
        .from('branches')
        .update({ name: name.trim() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data as Branch;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['branches'] });
      toast.success('Sucursal actualizada correctamente');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Error al actualizar la sucursal');
    },
  });
}

export function useToggleBranchStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase
        .from('branches')
        .update({ is_active })
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['branches'] });
    },
    onError: () => {
      toast.error('Error al actualizar el estado');
    },
  });
}

export function useDeleteBranch() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      // Check if branch is being used by collaborators
      const { data: collaborators } = await supabase
        .from('collaborators')
        .select('id')
        .eq('branch_id', id)
        .limit(1);

      if (collaborators && collaborators.length > 0) {
        throw new Error('No se puede eliminar porque tiene colaboradores asociados');
      }

      const { error } = await supabase
        .from('branches')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['branches'] });
      toast.success('Sucursal eliminada correctamente');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Error al eliminar la sucursal');
    },
  });
}
