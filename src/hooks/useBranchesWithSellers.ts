import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface BranchWithSellers {
  id: string;
  name: string;
  seller_count: number;
}

/**
 * Returns only branches that have at least one active seller (is_seller=true)
 */
export function useBranchesWithSellers() {
  return useQuery({
    queryKey: ['branches-with-sellers'],
    queryFn: async (): Promise<BranchWithSellers[]> => {
      // Get all active branches
      const { data: branches, error: branchError } = await supabase
        .from('branches')
        .select('id, name')
        .eq('is_active', true)
        .order('name');

      if (branchError) throw branchError;

      // Get count of active sellers per branch
      const { data: sellers, error: sellerError } = await supabase
        .from('collaborators')
        .select('branch_id')
        .eq('is_active', true)
        .eq('is_seller', true);

      if (sellerError) throw sellerError;

      // Count sellers per branch
      const sellerCountByBranch: Record<string, number> = {};
      (sellers || []).forEach((s: any) => {
        if (s.branch_id) {
          sellerCountByBranch[s.branch_id] = (sellerCountByBranch[s.branch_id] || 0) + 1;
        }
      });

      // Filter branches to only include those with at least one seller
      const branchesWithSellers = (branches || [])
        .filter((b: any) => sellerCountByBranch[b.id] > 0)
        .map((b: any) => ({
          id: b.id,
          name: b.name,
          seller_count: sellerCountByBranch[b.id] || 0,
        }));

      return branchesWithSellers;
    },
  });
}
