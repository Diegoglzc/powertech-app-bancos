import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface CreateContactData {
  name: string;
  type: 'client' | 'supplier';
  rfc?: string | null;
  email?: string | null;
  phone?: string | null;
  requires_review?: boolean;
  requires_counterreceipt?: boolean;
  requires_portal_entry?: boolean;
  is_tax_entity?: boolean;
}

interface UpdateContactData {
  id: string;
  name: string;
  rfc?: string | null;
  email?: string | null;
  phone?: string | null;
  requires_review?: boolean;
  requires_counterreceipt?: boolean;
  requires_portal_entry?: boolean;
  is_tax_entity?: boolean;
}

export function useContacts() {
  return useQuery({
    queryKey: ['contacts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contacts')
        .select('*')
        .order('name');
      
      if (error) throw error;
      return data;
    },
  });
}

export function useCreateContact() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (contactData: CreateContactData) => {
      // Check for duplicate name within the same type
      const { data: existingName } = await supabase
        .from('contacts')
        .select('id')
        .eq('type', contactData.type)
        .ilike('name', contactData.name.trim())
        .maybeSingle();
      
      if (existingName) {
        throw new Error(`Ya existe un ${contactData.type === 'client' ? 'cliente' : 'proveedor'} con ese nombre`);
      }

      // Check for duplicate RFC if provided
      if (contactData.rfc?.trim()) {
        const { data: existingRfc } = await supabase
          .from('contacts')
          .select('id')
          .ilike('rfc', contactData.rfc.trim())
          .maybeSingle();
        
        if (existingRfc) {
          throw new Error('Ya existe un contacto con ese RFC');
        }
      }

      const { data, error } = await supabase
        .from('contacts')
        .insert({
          name: contactData.name.trim(),
          type: contactData.type,
          rfc: contactData.rfc?.trim() || null,
          email: contactData.email?.trim() || null,
          phone: contactData.phone?.trim() || null,
          requires_review: contactData.requires_review ?? false,
          requires_counterreceipt: contactData.requires_counterreceipt ?? false,
          requires_portal_entry: contactData.requires_portal_entry ?? false,
          is_tax_entity: contactData.type === 'supplier' && (contactData.is_tax_entity ?? false),
        } as any)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: (createdContact, variables) => {
      // Optimistically update cache so the new contact appears immediately in dropdowns
      queryClient.setQueryData(['contacts'], (old) => {
        const list = Array.isArray(old) ? old : [];
        if (!createdContact) return list;
        const exists = list.some((c: any) => c?.id === (createdContact as any).id);
        const next = exists ? list : [...list, createdContact];
        return [...next].sort((a: any, b: any) =>
          String(a?.name ?? '').localeCompare(String(b?.name ?? ''), 'es', { sensitivity: 'base' })
        );
      });

      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      toast.success(`${variables.type === 'client' ? 'Cliente' : 'Proveedor'} registrado correctamente`);
    },
    onError: (error) => {
      toast.error('Error al registrar: ' + error.message);
    },
  });
}

export function useUpdateContact() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (contactData: UpdateContactData) => {
      // Get current contact to check type
      const { data: current } = await supabase
        .from('contacts')
        .select('type')
        .eq('id', contactData.id)
        .single();

      if (!current) throw new Error('Contacto no encontrado');

      // Check for duplicate name (excluding current)
      const { data: existingName } = await supabase
        .from('contacts')
        .select('id')
        .eq('type', current.type)
        .ilike('name', contactData.name.trim())
        .neq('id', contactData.id)
        .maybeSingle();
      
      if (existingName) {
        throw new Error(`Ya existe un ${current.type === 'client' ? 'cliente' : 'proveedor'} con ese nombre`);
      }

      // Check for duplicate RFC if provided (excluding current)
      if (contactData.rfc?.trim()) {
        const { data: existingRfc } = await supabase
          .from('contacts')
          .select('id')
          .ilike('rfc', contactData.rfc.trim())
          .neq('id', contactData.id)
          .maybeSingle();
        
        if (existingRfc) {
          throw new Error('Ya existe un contacto con ese RFC');
        }
      }

      const { data, error } = await supabase
        .from('contacts')
        .update({
          name: contactData.name.trim(),
          rfc: contactData.rfc?.trim() || null,
          email: contactData.email?.trim() || null,
          phone: contactData.phone?.trim() || null,
          requires_review: contactData.requires_review ?? false,
          requires_counterreceipt: contactData.requires_counterreceipt ?? false,
          requires_portal_entry: contactData.requires_portal_entry ?? false,
          ...(contactData.is_tax_entity === undefined ? {} : { is_tax_entity: contactData.is_tax_entity }),
        } as any)
        .eq('id', contactData.id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      toast.success('Contacto actualizado correctamente');
    },
    onError: (error) => {
      toast.error('Error al actualizar: ' + error.message);
    },
  });
}

export function useToggleContactStatus() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const updateData: { is_active: boolean; deactivated_at: string | null } = {
        is_active: isActive,
        deactivated_at: isActive ? null : new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from('contacts')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
    },
    onError: (error) => {
      toast.error('Error al cambiar estado: ' + error.message);
    },
  });
}

export function useDeleteContact() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (id: string) => {
      // Check if contact has movements
      const { data: movements } = await supabase
        .from('bank_movements')
        .select('id')
        .eq('contact_id', id)
        .limit(1);
      
      if (movements && movements.length > 0) {
        throw new Error('No se puede eliminar porque tiene movimientos asociados');
      }

      // Check if contact has cash flow entries
      const { data: cashFlow } = await supabase
        .from('cash_flow_entries')
        .select('id')
        .eq('contact_id', id)
        .limit(1);
      
      if (cashFlow && cashFlow.length > 0) {
        throw new Error('No se puede eliminar porque tiene entradas de flujo de efectivo asociadas');
      }

      const { error } = await supabase
        .from('contacts')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      toast.success('Contacto eliminado correctamente');
    },
    onError: (error) => {
      toast.error('Error al eliminar: ' + error.message);
    },
  });
}

export function useContactHasMovements(contactId: string | null) {
  return useQuery({
    queryKey: ['contact-has-movements', contactId],
    queryFn: async () => {
      if (!contactId) return false;
      
      const { data: movements } = await supabase
        .from('bank_movements')
        .select('id')
        .eq('contact_id', contactId)
        .limit(1);
      
      if (movements && movements.length > 0) return true;

      const { data: cashFlow } = await supabase
        .from('cash_flow_entries')
        .select('id')
        .eq('contact_id', contactId)
        .limit(1);
      
      return cashFlow && cashFlow.length > 0;
    },
    enabled: !!contactId,
  });
}
