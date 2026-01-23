import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type PersonType = 'fisica' | 'moral';

export interface Client {
  id: string;
  name: string;
  branch: string | null;
  rfc: string | null;
  email: string | null;
  phone: string | null;
  person_type: PersonType | null;
  tax_regime: string | null;
  street: string | null;
  exterior_number: string | null;
  interior_number: string | null;
  neighborhood: string | null;
  postal_code: string | null;
  city: string | null;
  state: string | null;
  requires_review: boolean;
  requires_counterreceipt: boolean;
  requires_portal_entry: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateClientData {
  name: string;
  branch?: string | null;
  rfc?: string | null;
  person_type?: PersonType | null;
  tax_regime?: string | null;
  street?: string | null;
  exterior_number?: string | null;
  interior_number?: string | null;
  neighborhood?: string | null;
  postal_code?: string | null;
  city?: string | null;
  state?: string | null;
  requires_review?: boolean;
  requires_counterreceipt?: boolean;
  requires_portal_entry?: boolean;
}

export interface UpdateClientData extends CreateClientData {
  id: string;
}

export function useClients() {
  const queryClient = useQueryClient();

  const { data: clients = [], isLoading, error } = useQuery({
    queryKey: ['clients'],
    queryFn: async (): Promise<Client[]> => {
      const { data, error } = await (supabase as any)
        .from('clients')
        .select('*')
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      return (data || []) as Client[];
    },
  });

  const createClient = useMutation({
    mutationFn: async (data: CreateClientData): Promise<Client> => {
      // Check for duplicate name
      const { data: existing } = await (supabase as any)
        .from('clients')
        .select('id')
        .ilike('name', data.name.trim())
        .maybeSingle();

      if (existing) {
        throw new Error('Ya existe un cliente con ese nombre');
      }

      const { data: result, error } = await (supabase as any)
        .from('clients')
        .insert({
          name: data.name.trim().toUpperCase(),
          branch: data.branch?.trim().toUpperCase() || null,
          rfc: data.rfc?.trim().toUpperCase() || null,
          person_type: data.person_type || 'moral',
          tax_regime: data.tax_regime || null,
          street: data.street?.trim() || null,
          exterior_number: data.exterior_number?.trim() || null,
          interior_number: data.interior_number?.trim() || null,
          neighborhood: data.neighborhood?.trim() || null,
          postal_code: data.postal_code?.trim() || null,
          city: data.city?.trim() || null,
          state: data.state?.trim() || null,
          requires_review: data.requires_review || false,
          requires_counterreceipt: data.requires_counterreceipt || false,
          requires_portal_entry: data.requires_portal_entry || false,
        })
        .select()
        .single();

      if (error) throw error;
      return result as Client;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Cliente creado correctamente');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Error al crear el cliente');
    },
  });

  const updateClient = useMutation({
    mutationFn: async (data: UpdateClientData): Promise<Client> => {
      // Check for duplicate name (excluding current)
      const { data: existing } = await (supabase as any)
        .from('clients')
        .select('id')
        .ilike('name', data.name.trim())
        .neq('id', data.id)
        .maybeSingle();

      if (existing) {
        throw new Error('Ya existe otro cliente con ese nombre');
      }

      const { data: result, error } = await (supabase as any)
        .from('clients')
        .update({
          name: data.name.trim().toUpperCase(),
          branch: data.branch?.trim().toUpperCase() || null,
          rfc: data.rfc?.trim().toUpperCase() || null,
          person_type: data.person_type || 'moral',
          tax_regime: data.tax_regime || null,
          street: data.street?.trim() || null,
          exterior_number: data.exterior_number?.trim() || null,
          interior_number: data.interior_number?.trim() || null,
          neighborhood: data.neighborhood?.trim() || null,
          postal_code: data.postal_code?.trim() || null,
          city: data.city?.trim() || null,
          state: data.state?.trim() || null,
          requires_review: data.requires_review || false,
          requires_counterreceipt: data.requires_counterreceipt || false,
          requires_portal_entry: data.requires_portal_entry || false,
        })
        .eq('id', data.id)
        .select()
        .single();

      if (error) throw error;
      return result as Client;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Cliente actualizado correctamente');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Error al actualizar el cliente');
    },
  });

  const deleteClient = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any)
        .from('clients')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success('Cliente eliminado correctamente');
    },
    onError: () => {
      toast.error('Error al eliminar el cliente');
    },
  });

  return {
    clients,
    isLoading,
    error,
    createClient,
    updateClient,
    deleteClient,
  };
}
