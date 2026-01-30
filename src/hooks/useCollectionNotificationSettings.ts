import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface CollectionNotificationSetting {
  id: string;
  setting_type: string;
  user_id: string | null;
  email_addresses: string[] | null;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export function useCollectionNotificationSettings() {
  const queryClient = useQueryClient();

  const { data: settings = [], isLoading } = useQuery({
    queryKey: ['collection-notification-settings'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('collection_notification_settings')
        .select('*')
        .order('created_at', { ascending: true });
      
      if (error) throw error;
      return data as CollectionNotificationSetting[];
    },
  });

  const { data: profiles = [] } = useQuery({
    queryKey: ['profiles-for-notifications'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, is_approved')
        .eq('is_approved', true)
        .order('full_name');
      
      if (error) throw error;
      return data;
    },
  });

  const updateEmailCCMutation = useMutation({
    mutationFn: async (emails: string[]) => {
      // Check if email_cc setting exists
      const existing = settings.find(s => s.setting_type === 'email_cc');
      
      if (existing) {
        const { error } = await supabase
          .from('collection_notification_settings')
          .update({ email_addresses: emails })
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('collection_notification_settings')
          .insert({
            setting_type: 'email_cc',
            email_addresses: emails,
          });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collection-notification-settings'] });
      toast.success('Correos CC guardados correctamente');
    },
    onError: () => {
      toast.error('Error al guardar los correos CC');
    },
  });

  const toggleUserNotificationMutation = useMutation({
    mutationFn: async ({ userId, settingType, enabled }: { userId: string; settingType: string; enabled: boolean }) => {
      // Check if setting exists for this user and type
      const existing = settings.find(s => s.setting_type === settingType && s.user_id === userId);
      
      if (enabled && !existing) {
        // Create setting
        const { error } = await supabase
          .from('collection_notification_settings')
          .insert({
            setting_type: settingType,
            user_id: userId,
            is_enabled: true,
          });
        if (error) throw error;
      } else if (!enabled && existing) {
        // Delete setting
        const { error } = await supabase
          .from('collection_notification_settings')
          .delete()
          .eq('id', existing.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collection-notification-settings'] });
    },
    onError: () => {
      toast.error('Error al actualizar la configuración');
    },
  });

  const getEmailCC = () => {
    const setting = settings.find(s => s.setting_type === 'email_cc');
    return setting?.email_addresses || [];
  };

  const isUserEnabledForType = (userId: string, settingType: string) => {
    return settings.some(s => s.setting_type === settingType && s.user_id === userId && s.is_enabled);
  };

  return {
    settings,
    profiles,
    isLoading,
    getEmailCC,
    isUserEnabledForType,
    updateEmailCC: updateEmailCCMutation.mutate,
    toggleUserNotification: toggleUserNotificationMutation.mutate,
    isUpdating: updateEmailCCMutation.isPending || toggleUserNotificationMutation.isPending,
  };
}
