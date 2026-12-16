import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { Database } from '@/integrations/supabase/types';

type MovementType = Database['public']['Enums']['movement_type'];

type InputMode = 'reference' | 'description';

interface CreateCategoryData {
  name: string;
  type: MovementType;
  description?: string | null;
  input_mode?: InputMode;
  tax_suppliers_only?: boolean;
}

interface UpdateCategoryData {
  id: string;
  name: string;
  description?: string | null;
  input_mode?: InputMode;
  tax_suppliers_only?: boolean;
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
      // Check for duplicate name within same type
      const { data: existing } = await supabase
        .from('movement_categories')
        .select('id')
        .eq('type', categoryData.type)
        .ilike('name', categoryData.name.trim())
        .maybeSingle();
      
      if (existing) {
        throw new Error('Ya existe una categoría con ese nombre para este tipo de movimiento');
      }

      const { data, error } = await supabase
        .from('movement_categories')
        .insert({
          name: categoryData.name.trim(),
          type: categoryData.type,
          description: categoryData.description,
          input_mode: categoryData.input_mode || 'description',
          tax_suppliers_only: categoryData.type === 'expense' && (categoryData.tax_suppliers_only ?? false),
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

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (categoryData: UpdateCategoryData) => {
      // Get current category to check type
      const { data: current } = await supabase
        .from('movement_categories')
        .select('type')
        .eq('id', categoryData.id)
        .single();

      if (!current) throw new Error('Categoría no encontrada');

      // Check for duplicate name (excluding current)
      const { data: existing } = await supabase
        .from('movement_categories')
        .select('id')
        .eq('type', current.type)
        .ilike('name', categoryData.name.trim())
        .neq('id', categoryData.id)
        .maybeSingle();
      
      if (existing) {
        throw new Error('Ya existe una categoría con ese nombre para este tipo de movimiento');
      }

      const { data, error } = await supabase
        .from('movement_categories')
        .update({
          name: categoryData.name.trim(),
          description: categoryData.description,
          input_mode: categoryData.input_mode,
          ...(categoryData.tax_suppliers_only === undefined ? {} : { tax_suppliers_only: current.type === 'expense' && categoryData.tax_suppliers_only }),
        })
        .eq('id', categoryData.id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['movement_categories'] });
      toast.success('Categoría actualizada correctamente');
    },
    onError: (error) => {
      toast.error('Error al actualizar: ' + error.message);
    },
  });
}

export function useToggleCategoryStatus() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const { data, error } = await supabase
        .from('movement_categories')
        .update({ is_active: isActive })
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['movement_categories'] });
      toast.success(`Categoría ${variables.isActive ? 'activada' : 'desactivada'} correctamente`);
    },
    onError: (error) => {
      toast.error('Error al cambiar estado: ' + error.message);
    },
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (id: string) => {
      // Check if category has movements
      const { data: movements } = await supabase
        .from('bank_movements')
        .select('id')
        .eq('category_id', id)
        .limit(1);
      
      if (movements && movements.length > 0) {
        throw new Error('No se puede eliminar porque tiene movimientos asociados');
      }

      // Check if category has cash flow entries
      const { data: cashFlow } = await supabase
        .from('cash_flow_entries')
        .select('id')
        .eq('category_id', id)
        .limit(1);
      
      if (cashFlow && cashFlow.length > 0) {
        throw new Error('No se puede eliminar porque tiene entradas de flujo de efectivo asociadas');
      }

      const { error } = await supabase
        .from('movement_categories')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['movement_categories'] });
      toast.success('Categoría eliminada correctamente');
    },
    onError: (error) => {
      toast.error('Error al eliminar: ' + error.message);
    },
  });
}

export function useCategoryHasMovements(categoryId: string | null) {
  return useQuery({
    queryKey: ['category-has-movements', categoryId],
    queryFn: async () => {
      if (!categoryId) return false;
      
      const { data: movements } = await supabase
        .from('bank_movements')
        .select('id')
        .eq('category_id', categoryId)
        .limit(1);
      
      if (movements && movements.length > 0) return true;

      const { data: cashFlow } = await supabase
        .from('cash_flow_entries')
        .select('id')
        .eq('category_id', categoryId)
        .limit(1);
      
      return cashFlow && cashFlow.length > 0;
    },
    enabled: !!categoryId,
  });
}
