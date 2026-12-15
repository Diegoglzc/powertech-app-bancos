import { useState } from 'react';
import { CobranzaLayout } from '@/components/layout/CobranzaLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Bell, Mail, AlertTriangle, Clock, X, Plus } from 'lucide-react';
import { useCollectionNotificationSettings } from '@/hooks/useCollectionNotificationSettings';
import { useAuth } from '@/contexts/AuthContext';
import { Navigate } from 'react-router-dom';

export default function CobranzaConfiguracion() {
  const { isAdmin } = useAuth();
  const { 
    profiles, 
    isLoading, 
    getEmailCC, 
    isUserEnabledForType, 
    updateEmailCC, 
    toggleUserNotification,
    isUpdating
  } = useCollectionNotificationSettings();
  
  const [emailInput, setEmailInput] = useState('');
  const [ccEmails, setCcEmails] = useState<string[]>([]);
  const [isInitialized, setIsInitialized] = useState(false);

  // Initialize ccEmails from settings
  if (!isInitialized && !isLoading) {
    setCcEmails(getEmailCC());
    setIsInitialized(true);
  }

  // Redirect non-admins
  if (!isAdmin) {
    return <Navigate to="/cobranza/dashboard" replace />;
  }

  const handleAddEmail = () => {
    const email = emailInput.trim();
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !ccEmails.includes(email)) {
      const newEmails = [...ccEmails, email];
      setCcEmails(newEmails);
      updateEmailCC(newEmails);
      setEmailInput('');
    }
  };

  const handleRemoveEmail = (email: string) => {
    const newEmails = ccEmails.filter(e => e !== email);
    setCcEmails(newEmails);
    updateEmailCC(newEmails);
  };

  const handleToggleUser = (userId: string, settingType: string, currentEnabled: boolean) => {
    toggleUserNotification({ userId, settingType, enabled: !currentEnabled });
  };

  if (isLoading) {
    return (
      <CobranzaLayout title="Configuración" subtitle="Configura notificaciones y alertas">
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      </CobranzaLayout>
    );
  }

  return (
    <CobranzaLayout title="Configuración" subtitle="Configura notificaciones y alertas">
      <div className="space-y-6">
        {/* Email CC Configuration */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <Mail className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle>Notificaciones por Correo</CardTitle>
                <CardDescription>
                  Correos que recibirán copia en los envíos a clientes
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input
                placeholder="correo@ejemplo.com"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddEmail()}
                className="max-w-md"
              />
              <Button onClick={handleAddEmail} disabled={isUpdating}>
                <Plus className="h-4 w-4 mr-1" />
                Agregar
              </Button>
            </div>
            
            {ccEmails.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {ccEmails.map((email) => (
                  <Badge key={email} variant="secondary" className="gap-1 px-3 py-1">
                    {email}
                    <button 
                      onClick={() => handleRemoveEmail(email)}
                      className="ml-1 hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
            
            {ccEmails.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No hay correos configurados para recibir copia
              </p>
            )}
          </CardContent>
        </Card>

        {/* Alert Upcoming Invoices */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-500/10 rounded-lg">
                <Clock className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <CardTitle>Alerta Facturas por Vencer</CardTitle>
                <CardDescription>
                  Selecciona los usuarios que recibirán alertas de facturas próximas a vencer
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {profiles.map((profile) => {
                const enabled = isUserEnabledForType(profile.id, 'alert_upcoming');
                return (
                  <div key={profile.id} className="flex items-start space-x-3">
                    <Checkbox
                      id={`upcoming-${profile.id}`}
                      checked={enabled}
                      onCheckedChange={() => handleToggleUser(profile.id, 'alert_upcoming', enabled)}
                    />
                    <Label 
                      htmlFor={`upcoming-${profile.id}`} 
                      className="flex min-w-0 flex-1 items-start gap-2 cursor-pointer"
                    >
                      <span className="font-medium">{profile.full_name || 'Sin nombre'}</span>
                      <span className="break-all text-sm text-muted-foreground">({profile.email})</span>
                    </Label>
                  </div>
                );
              })}
              
              {profiles.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No hay usuarios activos disponibles
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Alert Overdue Invoices */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-destructive/10 rounded-lg">
                <AlertTriangle className="h-5 w-5 text-destructive" />
              </div>
              <div>
                <CardTitle>Alerta Facturas Vencidas</CardTitle>
                <CardDescription>
                  Selecciona los usuarios que recibirán alertas de facturas vencidas
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {profiles.map((profile) => {
                const enabled = isUserEnabledForType(profile.id, 'alert_overdue');
                return (
                  <div key={profile.id} className="flex items-start space-x-3">
                    <Checkbox
                      id={`overdue-${profile.id}`}
                      checked={enabled}
                      onCheckedChange={() => handleToggleUser(profile.id, 'alert_overdue', enabled)}
                    />
                    <Label 
                      htmlFor={`overdue-${profile.id}`} 
                      className="flex min-w-0 flex-1 items-start gap-2 cursor-pointer"
                    >
                      <span className="font-medium">{profile.full_name || 'Sin nombre'}</span>
                      <span className="break-all text-sm text-muted-foreground">({profile.email})</span>
                    </Label>
                  </div>
                );
              })}
              
              {profiles.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No hay usuarios activos disponibles
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </CobranzaLayout>
  );
}
