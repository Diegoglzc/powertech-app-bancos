import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface Vendedor {
  id: string;
  name: string;
  branch_id: string;
  branch_name: string;
}

export function useVendedores() {
  const { data: vendedores = [], isLoading, error } = useQuery({
    queryKey: ['vendedores'],
    queryFn: async (): Promise<Vendedor[]> => {
      const { data, error } = await (supabase as any)
        .from('collaborators')
        .select('id, name, branch_id, branches(name)')
        .eq('is_active', true)
        .eq('is_seller', true)
        .order('name');

      if (error) throw error;
      
      return (data || []).map((v: any) => ({
        id: v.id,
        name: v.name,
        branch_id: v.branch_id,
        branch_name: v.branches?.name || '',
      }));
    },
  });

  return {
    vendedores,
    isLoading,
    error,
  };
}
