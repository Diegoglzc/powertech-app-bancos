import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface CompanySettings {
  id: string;
  logo_url: string | null;
  primary_color: string | null;
  secondary_color: string | null;
  accent_color: string | null;
}

export function useCompanySettings() {
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery({
    queryKey: ['company-settings'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('company_settings')
        .select('*')
        .limit(1)
        .single();
      
      if (error) throw error;
      return data as CompanySettings;
    },
  });

  const updateSettings = useMutation({
    mutationFn: async (updates: Partial<CompanySettings>) => {
      if (!settings?.id) throw new Error('No settings found');
      
      const { data, error } = await supabase
        .from('company_settings')
        .update(updates)
        .eq('id', settings.id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company-settings'] });
      toast.success('Configuración guardada');
    },
    onError: (error: any) => {
      toast.error(error.message || 'Error al guardar configuración');
    },
  });

  const uploadLogo = async (file: File): Promise<string | null> => {
    const fileExt = file.name.split('.').pop();
    const fileName = `logo-${Date.now()}.${fileExt}`;
    
    const { error: uploadError } = await supabase.storage
      .from('company-logos')
      .upload(fileName, file, { upsert: true });
    
    if (uploadError) {
      toast.error('Error al subir el logo');
      return null;
    }
    
    const { data: { publicUrl } } = supabase.storage
      .from('company-logos')
      .getPublicUrl(fileName);
    
    return publicUrl;
  };

  const resetSettings = async () => {
    if (!settings?.id) return;
    
    // Delete old logo if exists
    if (settings.logo_url) {
      const fileName = settings.logo_url.split('/').pop();
      if (fileName) {
        await supabase.storage.from('company-logos').remove([fileName]);
      }
    }
    
    await supabase
      .from('company_settings')
      .update({
        logo_url: null,
        primary_color: '#bfce4d',
        secondary_color: '#1d363c',
        accent_color: '#2a8a6e',
      })
      .eq('id', settings.id);
    
    queryClient.invalidateQueries({ queryKey: ['company-settings'] });
  };

  return {
    settings,
    isLoading,
    updateSettings,
    uploadLogo,
    resetSettings,
  };
}
