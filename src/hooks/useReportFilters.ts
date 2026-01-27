import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface ReportFilterData {
  branches: { id: string; name: string }[];
  sellers: { id: string; name: string; branch_id: string }[];
  clients: { id: string; name: string; seller_id: string | null }[];
}

/**
 * Returns only branches, sellers, and clients that have pending invoices (not paid)
 */
export function useReportFilters() {
  return useQuery({
    queryKey: ['report-filters-with-pending-invoices'],
    queryFn: async (): Promise<ReportFilterData> => {
      // Get all invoices that are not paid
      const { data: pendingInvoices, error: invoicesError } = await supabase
        .from('invoices')
        .select('branch_id, seller_id, collaborator_id, client_id')
        .neq('payment_status', 'paid');

      if (invoicesError) throw invoicesError;

      // Extract unique IDs
      const uniqueBranchIds = new Set<string>();
      const uniqueSellerIds = new Set<string>();
      const uniqueClientIds = new Set<string>();
      const clientToSeller: Record<string, string | null> = {};

      (pendingInvoices || []).forEach((inv: any) => {
        if (inv.branch_id) uniqueBranchIds.add(inv.branch_id);
        // Check both seller_id and collaborator_id (seller_id is the preferred field, collaborator_id is legacy)
        const sellerId = inv.seller_id || inv.collaborator_id;
        if (sellerId) uniqueSellerIds.add(sellerId);
        if (inv.client_id) {
          uniqueClientIds.add(inv.client_id);
          // Track which seller has invoices with this client
          if (sellerId) {
            clientToSeller[inv.client_id] = sellerId;
          }
        }
      });

      // Fetch branch details
      let branches: { id: string; name: string }[] = [];
      if (uniqueBranchIds.size > 0) {
        const { data: branchData, error: branchError } = await supabase
          .from('branches')
          .select('id, name')
          .in('id', Array.from(uniqueBranchIds))
          .eq('is_active', true)
          .order('name');

        if (branchError) throw branchError;
        branches = (branchData || []).map((b: any) => ({ id: b.id, name: b.name }));
      }

      // Fetch seller details (collaborators with is_seller = true)
      let sellers: { id: string; name: string; branch_id: string }[] = [];
      if (uniqueSellerIds.size > 0) {
        const { data: sellerData, error: sellerError } = await supabase
          .from('collaborators')
          .select('id, name, branch_id')
          .in('id', Array.from(uniqueSellerIds))
          .eq('is_active', true)
          .eq('is_seller', true)
          .order('name');

        if (sellerError) throw sellerError;
        sellers = (sellerData || []).map((s: any) => ({ 
          id: s.id, 
          name: s.name, 
          branch_id: s.branch_id 
        }));
      }

      // Fetch client details
      let clients: { id: string; name: string; seller_id: string | null }[] = [];
      if (uniqueClientIds.size > 0) {
        const { data: clientData, error: clientError } = await supabase
          .from('clients')
          .select('id, name')
          .in('id', Array.from(uniqueClientIds))
          .eq('is_active', true)
          .order('name');

        if (clientError) throw clientError;
        clients = (clientData || []).map((c: any) => ({ 
          id: c.id, 
          name: c.name,
          seller_id: clientToSeller[c.id] || null
        }));
      }

      return { branches, sellers, clients };
    },
  });
}
