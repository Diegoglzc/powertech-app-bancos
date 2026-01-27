import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface ReportHistoryRecord {
  id: string;
  name: string;
  type: 'seller' | 'client' | 'manager';
  filters: {
    branch?: string;
    seller?: string;
    client?: string;
    period?: string;
  };
  file_path: string | null;
  file_url: string | null;
  seller_id: string | null;
  client_id: string | null;
  sent_at: string | null;
  sent_to_email: string | null;
  created_at: string;
  expires_at: string;
}

export function useReportHistory(type?: 'seller' | 'client' | 'manager') {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['report-history', type],
    queryFn: async () => {
      let queryBuilder = supabase
        .from('report_history')
        .select('*')
        .order('created_at', { ascending: false });

      if (type) {
        queryBuilder = queryBuilder.eq('type', type);
      }

      const { data, error } = await queryBuilder;

      if (error) throw error;
      return data as ReportHistoryRecord[];
    },
  });

  const createReport = useMutation({
    mutationFn: async (report: {
      name: string;
      type: 'seller' | 'client' | 'manager';
      filters: Record<string, string | undefined>;
      file_path?: string;
      file_url?: string;
      seller_id?: string;
      client_id?: string;
    }) => {
      const { data, error } = await supabase
        .from('report_history')
        .insert({
          name: report.name,
          type: report.type,
          filters: report.filters,
          file_path: report.file_path || null,
          file_url: report.file_url || null,
          seller_id: report.seller_id || null,
          client_id: report.client_id || null,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['report-history'] });
    },
  });

  const deleteReport = useMutation({
    mutationFn: async (reportId: string) => {
      // Get the report to find file path
      const { data: report } = await supabase
        .from('report_history')
        .select('file_path')
        .eq('id', reportId)
        .single();

      // Delete file from storage if exists
      if (report?.file_path) {
        await supabase.storage
          .from('report-pdfs')
          .remove([report.file_path]);
      }

      // Delete report record
      const { error } = await supabase
        .from('report_history')
        .delete()
        .eq('id', reportId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['report-history'] });
      toast.success("Reporte eliminado");
    },
    onError: () => {
      toast.error("Error al eliminar el reporte");
    },
  });

  const markAsSent = useMutation({
    mutationFn: async ({ reportId, email }: { reportId: string; email: string }) => {
      const { error } = await supabase
        .from('report_history')
        .update({
          sent_at: new Date().toISOString(),
          sent_to_email: email,
        })
        .eq('id', reportId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['report-history'] });
    },
  });

  return {
    reports: query.data || [],
    isLoading: query.isLoading,
    createReport,
    deleteReport,
    markAsSent,
  };
}
