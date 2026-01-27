import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface Collaborator {
  id: string;
  name: string;
  branch_id: string;
  payment_scheme: string;
  manages_petty_cash: boolean;
  uses_travel_expenses: boolean;
  receives_loans: boolean;
  is_seller: boolean;
  is_active: boolean;
  deactivated_at: string | null;
  created_at: string;
  updated_at: string;
  email: string | null;
  phone: string | null;
  position: string | null;
  department: string | null;
  // Joined from branches table
  branches?: {
    id: string;
    name: string;
  };
}

export interface CreateCollaboratorData {
  name: string;
  branch_id: string;
  payment_scheme: 'semanal' | 'quincenal';
  manages_petty_cash: boolean;
  uses_travel_expenses: boolean;
  is_seller: boolean;
  email?: string;
  phone?: string;
  position?: string;
  department?: string;
}

export interface UpdateCollaboratorData extends CreateCollaboratorData {
  id: string;
}

export function useCollaborators(filter?: { petty_cash?: boolean; travel_expenses?: boolean }) {
  return useQuery({
    queryKey: ['collaborators', filter],
    queryFn: async (): Promise<Collaborator[]> => {
      let query = supabase
        .from('collaborators')
        .select('*, branches(id, name)')
        .eq('is_active', true)
        .order('name');

      if (filter?.petty_cash) {
        query = query.eq('manages_petty_cash', true);
      }
      if (filter?.travel_expenses) {
        query = query.eq('uses_travel_expenses', true);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as unknown as Collaborator[];
    },
  });
}

export function useAllCollaborators() {
  return useQuery({
    queryKey: ['collaborators', 'all'],
    queryFn: async (): Promise<Collaborator[]> => {
      const { data, error } = await supabase
        .from('collaborators')
        .select('*, branches(id, name)')
        .order('name');

      if (error) throw error;
      return (data || []) as unknown as Collaborator[];
    },
  });
}

export function useCreateCollaborator() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateCollaboratorData): Promise<Collaborator> => {
      // Check for duplicate name
      const { data: existing } = await supabase
        .from('collaborators')
        .select('id')
        .ilike('name', data.name.trim())
        .maybeSingle();

      if (existing) {
        throw new Error('Ya existe un colaborador con ese nombre');
      }

      const { data: result, error } = await supabase
        .from('collaborators')
        .insert({
          name: data.name.trim(),
          branch_id: data.branch_id,
          payment_scheme: data.payment_scheme,
          manages_petty_cash: data.manages_petty_cash,
          uses_travel_expenses: data.uses_travel_expenses,
          is_seller: data.is_seller,
          email: data.email?.trim() || null,
          phone: data.phone?.trim() || null,
          position: data.position?.trim() || null,
          department: data.department?.trim() || null,
        } as any)
        .select('*, branches(id, name)')
        .single();

      if (error) throw error;
      return result as unknown as Collaborator;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collaborators'] });
      toast.success('Colaborador creado correctamente');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Error al crear el colaborador');
    },
  });
}

export function useUpdateCollaborator() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: UpdateCollaboratorData): Promise<Collaborator> => {
      // Check for duplicate name (excluding current)
      const { data: existing } = await supabase
        .from('collaborators')
        .select('id')
        .ilike('name', data.name.trim())
        .neq('id', data.id)
        .maybeSingle();

      if (existing) {
        throw new Error('Ya existe otro colaborador con ese nombre');
      }

      const { data: result, error } = await supabase
        .from('collaborators')
        .update({
          name: data.name.trim(),
          branch_id: data.branch_id,
          payment_scheme: data.payment_scheme,
          manages_petty_cash: data.manages_petty_cash,
          uses_travel_expenses: data.uses_travel_expenses,
          is_seller: data.is_seller,
          email: data.email?.trim() || null,
          phone: data.phone?.trim() || null,
          position: data.position?.trim() || null,
          department: data.department?.trim() || null,
        } as any)
        .eq('id', data.id)
        .select('*, branches(id, name)')
        .single();

      if (error) throw error;
      return result as unknown as Collaborator;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collaborators'] });
      toast.success('Colaborador actualizado correctamente');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Error al actualizar el colaborador');
    },
  });
}

export function useToggleCollaboratorStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const updateData: { is_active: boolean; deactivated_at: string | null } = {
        is_active,
        deactivated_at: is_active ? null : new Date().toISOString(),
      };

      const { error } = await supabase
        .from('collaborators')
        .update(updateData)
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collaborators'] });
    },
    onError: () => {
      toast.error('Error al actualizar el estado');
    },
  });
}

export function useDeleteCollaborator() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('collaborators')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collaborators'] });
      toast.success('Colaborador eliminado correctamente');
    },
    onError: () => {
      toast.error('Error al eliminar el colaborador');
    },
  });
}
