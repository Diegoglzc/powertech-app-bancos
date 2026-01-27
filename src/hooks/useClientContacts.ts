import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface ClientContact {
  id: string;
  client_id: string;
  name: string;
  position: string | null;
  department: string | null;
  plant: string | null;
  email: string | null;
  phone: string | null;
  is_primary: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateClientContactData {
  client_id: string;
  name: string;
  position?: string | null;
  department?: string | null;
  plant?: string | null;
  email?: string | null;
  phone?: string | null;
  is_primary?: boolean;
}

export function useClientContacts(clientId: string | null) {
  return useQuery({
    queryKey: ['client-contacts', clientId],
    queryFn: async (): Promise<ClientContact[]> => {
      if (!clientId) return [];
      
      const { data, error } = await supabase
        .from('client_contacts')
        .select('*')
        .eq('client_id', clientId)
        .eq('is_active', true)
        .order('is_primary', { ascending: false })
        .order('name');

      if (error) throw error;
      return data || [];
    },
    enabled: !!clientId,
  });
}

export function useCreateClientContacts() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (contacts: CreateClientContactData[]): Promise<ClientContact[]> => {
      if (contacts.length === 0) return [];

      const { data, error } = await supabase
        .from('client_contacts')
        .insert(contacts.map((c, index) => ({
          client_id: c.client_id,
          name: c.name.trim().toUpperCase(),
          position: c.position?.trim() || null,
          department: c.department?.trim() || null,
          plant: c.plant?.trim() || null,
          email: c.email?.trim().toLowerCase() || null,
          phone: c.phone?.trim() || null,
          is_primary: index === 0, // First contact is primary
        })))
        .select();

      if (error) throw error;
      return data || [];
    },
    onSuccess: (_, variables) => {
      if (variables.length > 0) {
        queryClient.invalidateQueries({ queryKey: ['client-contacts', variables[0].client_id] });
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Error al crear contactos');
    },
  });
}

export function useUpdateClientContact() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, clientId, ...data }: { id: string; clientId: string } & Partial<Omit<CreateClientContactData, 'client_id'>>) => {
      const { error } = await supabase
        .from('client_contacts')
        .update({
          name: data.name?.trim().toUpperCase(),
          position: data.position?.trim() || null,
          department: data.department?.trim() || null,
          plant: data.plant?.trim() || null,
          email: data.email?.trim().toLowerCase() || null,
          phone: data.phone?.trim() || null,
        })
        .eq('id', id);

      if (error) throw error;
      return clientId;
    },
    onSuccess: (clientId) => {
      queryClient.invalidateQueries({ queryKey: ['client-contacts', clientId] });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Error al actualizar contacto');
    },
  });
}

export function useDeleteClientContact() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, clientId }: { id: string; clientId: string }) => {
      const { error } = await supabase
        .from('client_contacts')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return clientId;
    },
    onSuccess: (clientId) => {
      queryClient.invalidateQueries({ queryKey: ['client-contacts', clientId] });
      toast.success('Contacto eliminado');
    },
    onError: () => {
      toast.error('Error al eliminar contacto');
    },
  });
}
