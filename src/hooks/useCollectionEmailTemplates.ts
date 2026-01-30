import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface CollectionEmailTemplate {
  id: string;
  template_type: string;
  subject: string;
  body: string;
  created_at: string;
  updated_at: string;
}

export const TEMPLATE_LABELS: Record<string, { title: string; description: string; placeholders: string[] }> = {
  reminder: {
    title: 'Recordatorio de Pago Automático',
    description: 'Se envía a clientes como recordatorio antes del vencimiento',
    placeholders: ['[Cliente]', '[Número]', '[Monto]', '[Moneda]', '[Fecha]', '[DiasVencer]', '[Empresa]'],
  },
  account_statement: {
    title: 'Estado de Cuenta Cliente',
    description: 'Se envía junto con el PDF de estado de cuenta',
    placeholders: ['[Cliente]', '[Fecha]', '[Empresa]'],
  },
  seller_report: {
    title: 'Reporte de Cobranza por Vendedor',
    description: 'Se envía a vendedores con su reporte de cobranza',
    placeholders: ['[Vendedor]', '[Fecha]'],
  },
  kpis_report: {
    title: 'Reporte KPIs de Cobranza',
    description: 'Se envía a directivos con métricas de rendimiento',
    placeholders: ['[Fecha]', '[Periodo]'],
  },
};

export function useCollectionEmailTemplates() {
  const queryClient = useQueryClient();

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['collection-email-templates'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('collection_email_templates')
        .select('*')
        .order('template_type');
      
      if (error) throw error;
      return data as CollectionEmailTemplate[];
    },
  });

  const updateTemplateMutation = useMutation({
    mutationFn: async ({ id, subject, body }: { id: string; subject: string; body: string }) => {
      const { error } = await supabase
        .from('collection_email_templates')
        .update({ subject, body })
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collection-email-templates'] });
      toast.success('Plantilla guardada correctamente');
    },
    onError: () => {
      toast.error('Error al guardar la plantilla');
    },
  });

  const getTemplateByType = (type: string) => {
    return templates.find(t => t.template_type === type);
  };

  return {
    templates,
    isLoading,
    getTemplateByType,
    updateTemplate: updateTemplateMutation.mutate,
    isUpdating: updateTemplateMutation.isPending,
  };
}
