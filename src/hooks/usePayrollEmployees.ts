import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

interface PayrollEmployee {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function usePayrollEmployees() {
  return useQuery({
    queryKey: ['payroll-employees'],
    queryFn: async (): Promise<PayrollEmployee[]> => {
      const { data, error } = await supabase
        .from('payroll_employees')
        .select('*')
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      return data || [];
    },
  });
}

export function useCreatePayrollEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (name: string): Promise<PayrollEmployee> => {
      // Check if employee already exists (case-insensitive)
      const { data: existing } = await supabase
        .from('payroll_employees')
        .select('id, name')
        .ilike('name', name.trim())
        .maybeSingle();

      if (existing) {
        return existing as PayrollEmployee;
      }

      const { data, error } = await supabase
        .from('payroll_employees')
        .insert({ name: name.trim() })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payroll-employees'] });
    },
  });
}
