import { useState, useRef, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Settings as SettingsIcon, AlertTriangle, Trash2, RefreshCw, Upload, Palette, Image } from 'lucide-react';
import { UserManagement } from '@/components/settings/UserManagement';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { useCompanySettings } from '@/hooks/useCompanySettings';

type ResetType = 'complete' | 'partial';

// Helper to convert hex to HSL
function hexToHsl(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return '0 0% 0%';
  
  let r = parseInt(result[1], 16) / 255;
  let g = parseInt(result[2], 16) / 255;
  let b = parseInt(result[3], 16) / 255;
  
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

export default function Settings() {
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();
  const { settings, isLoading, updateSettings, uploadLogo, resetSettings } = useCompanySettings();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [resetType, setResetType] = useState<ResetType>('partial');
  const [confirmText, setConfirmText] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [showInitialBalances, setShowInitialBalances] = useState(false);
  const [initialBalances, setInitialBalances] = useState<Record<string, string>>({});
  const [initialBalanceDate, setInitialBalanceDate] = useState(new Date().toISOString().split('T')[0]);
  const [accounts, setAccounts] = useState<any[]>([]);
  
  // Local color state
  const [primaryColor, setPrimaryColor] = useState('#bfce4d');
  const [secondaryColor, setSecondaryColor] = useState('#1d363c');
  const [accentColor, setAccentColor] = useState('#2a8a6e');
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  // Sync colors from settings
  useEffect(() => {
    if (settings) {
      setPrimaryColor(settings.primary_color || '#bfce4d');
      setSecondaryColor(settings.secondary_color || '#1d363c');
      setAccentColor(settings.accent_color || '#2a8a6e');
    }
  }, [settings]);

  // Apply colors to CSS variables
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--primary', hexToHsl(primaryColor));
    root.style.setProperty('--sidebar-primary', hexToHsl(primaryColor));
    root.style.setProperty('--ring', hexToHsl(primaryColor));
    root.style.setProperty('--sidebar-background', hexToHsl(secondaryColor));
    root.style.setProperty('--foreground', hexToHsl(secondaryColor));
    root.style.setProperty('--card-foreground', hexToHsl(secondaryColor));
    root.style.setProperty('--popover-foreground', hexToHsl(secondaryColor));
    root.style.setProperty('--primary-foreground', hexToHsl(secondaryColor));
    root.style.setProperty('--secondary', hexToHsl(accentColor));
    root.style.setProperty('--accent', hexToHsl(accentColor));
  }, [primaryColor, secondaryColor, accentColor]);

  const fetchAccounts = async () => {
    const { data, error } = await supabase
      .from('bank_accounts')
      .select('id, account_alias, currency, bank_id, initial_balance, initial_balance_date, banks(name)')
      .eq('is_active', true)
      .order('account_alias');

    if (error) {
      console.error('fetchAccounts error:', error);
      toast.error('No se pudieron cargar las cuentas bancarias');
      setAccounts([]);
      return [] as any[];
    }

    const rows = data ?? [];
    setAccounts(rows);

    const balances: Record<string, string> = {};
    let hasDate = false;
    rows.forEach((acc) => {
      balances[acc.id] = (acc.initial_balance || 0).toString();
      if (acc.initial_balance_date && !hasDate) {
        setInitialBalanceDate(acc.initial_balance_date);
        hasDate = true;
      }
    });
    setInitialBalances(balances);

    return rows;
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    if (!file.type.startsWith('image/')) {
      toast.error('Por favor selecciona una imagen válida');
      return;
    }
    
    if (file.size > 5 * 1024 * 1024) {
      toast.error('El archivo es muy grande. Máximo 5MB');
      return;
    }
    
    setIsUploadingLogo(true);
    const url = await uploadLogo(file);
    if (url) {
      updateSettings.mutate({ logo_url: url });
    }
    setIsUploadingLogo(false);
    
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveLogo = () => {
    updateSettings.mutate({ logo_url: null });
  };

  const handleSaveColors = () => {
    updateSettings.mutate({
      primary_color: primaryColor,
      secondary_color: secondaryColor,
      accent_color: accentColor,
    });
  };

  const handleOpenResetDialog = () => {
    if (!isAdmin) {
      toast.error('Solo los administradores pueden realizar esta acción');
      return;
    }
    setResetDialogOpen(true);
  };

  const handleProceedToConfirm = () => {
    setResetDialogOpen(false);
    setConfirmDialogOpen(true);
    setConfirmText('');
  };

  const executeReset = async () => {
    if (confirmText !== 'CONFIRMAR') {
      toast.error('Debes escribir CONFIRMAR para proceder');
      return;
    }

    setIsResetting(true);
    try {
      if (resetType === 'complete') {
        // Complete reset: delete everything in order (due to foreign keys)
        await supabase.from('recurring_charge_instances').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        await supabase.from('recurring_charges').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        await supabase.from('cash_flow_entries').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        await supabase.from('bank_movements').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        await supabase.from('bank_statement_imports').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        await supabase.from('bank_accounts').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        await supabase.from('banks').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        await supabase.from('contacts').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        await supabase.from('payroll_employees').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        
        // Reset branding
        await resetSettings();
        
        // Reset local color state
        setPrimaryColor('#bfce4d');
        setSecondaryColor('#1d363c');
        setAccentColor('#2a8a6e');

        toast.success('Reseteo completo realizado correctamente. La aplicación está lista para una nueva configuración.');
        setConfirmDialogOpen(false);
      } else {
        // Partial reset: only reset balances and delete movements
        await supabase.from('recurring_charge_instances').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        await supabase.from('cash_flow_entries').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        await supabase.from('bank_movements').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        await supabase.from('bank_statement_imports').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        await supabase
          .from('bank_accounts')
          .update({ current_balance: 0, initial_balance: 0, initial_balance_date: null })
          .neq('id', '00000000-0000-0000-0000-000000000000');

        // Recurring charges survive a partial reset: schedule their payments again from today.
        const { error: scheduleError } = await supabase.rpc('sync_recurring_charge_instances');
        if (scheduleError) throw scheduleError;
        queryClient.invalidateQueries({ queryKey: ['recurring-charge-instances'] });
        queryClient.invalidateQueries({ queryKey: ['pending-payments'] });

        toast.success('Reseteo parcial realizado. Ahora captura los saldos iniciales.');
        setConfirmDialogOpen(false);

        const rows = await fetchAccounts();
        setShowInitialBalances(true);
        requestAnimationFrame(() => {
          document
            .getElementById('initial-balances-form')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        if (!rows.length) toast.info('No hay cuentas activas para configurar.');
      }
    } catch (error: any) {
      console.error('Reset error:', error);
      toast.error(error.message || 'Error al realizar el reseteo');
    } finally {
      setIsResetting(false);
    }
  };

  const handleSaveInitialBalances = async () => {
    setIsResetting(true);
    try {
      for (const [accountId, balanceStr] of Object.entries(initialBalances)) {
        const balance = parseFloat(balanceStr) || 0;
        await supabase
          .from('bank_accounts')
          .update({ 
            current_balance: balance,
            initial_balance: balance,
            initial_balance_date: initialBalanceDate
          })
          .eq('id', accountId);
      }
      
      toast.success('Saldos iniciales guardados correctamente');
      setShowInitialBalances(false);
    } catch (error: any) {
      toast.error(error.message || 'Error al guardar saldos iniciales');
    } finally {
      setIsResetting(false);
    }
  };

  if (isLoading) {
    return (
      <MainLayout title="Configuración">
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout title="Configuración">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Logo Configuration */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Image className="h-5 w-5" />
              Logo de la Empresa
            </CardTitle>
            <CardDescription>
              Sube el logo de tu empresa. Se usará en la aplicación y en los reportes PDF.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-6">
              {/* Logo Preview */}
              <div className="w-40 h-24 border-2 border-dashed border-border rounded-lg flex items-center justify-center bg-muted/30 overflow-hidden">
                {settings?.logo_url ? (
                  <img 
                    src={settings.logo_url} 
                    alt="Logo" 
                    className="max-w-full max-h-full object-contain"
                  />
                ) : (
                  <span className="text-sm text-muted-foreground">Sin logo</span>
                )}
              </div>
              
              {/* Upload Controls */}
              <div className="flex flex-col gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
                <Button 
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingLogo}
                  variant="outline"
                >
                  <Upload className="h-4 w-4 mr-2" />
                  {isUploadingLogo ? 'Subiendo...' : 'Subir Logo'}
                </Button>
                {settings?.logo_url && (
                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={handleRemoveLogo}
                    className="text-destructive hover:text-destructive"
                  >
                    Eliminar logo
                  </Button>
                )}
                <p className="text-xs text-muted-foreground">
                  Formatos: PNG, JPG. Máximo 5MB.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Color Configuration */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Palette className="h-5 w-5" />
              Colores de la Aplicación
            </CardTitle>
            <CardDescription>
              Personaliza los colores de tu aplicación.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-6">
              {/* Primary Color */}
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <Label>Color Primario</Label>
                  <p className="text-xs text-muted-foreground">
                    Botones, acentos y elementos destacados
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="w-12 h-10 rounded border border-border cursor-pointer"
                  />
                  <Input 
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="w-28 font-mono text-sm"
                  />
                </div>
              </div>

              {/* Secondary Color */}
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <Label>Color Secundario</Label>
                  <p className="text-xs text-muted-foreground">
                    Barra lateral, textos principales y encabezados
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={secondaryColor}
                    onChange={(e) => setSecondaryColor(e.target.value)}
                    className="w-12 h-10 rounded border border-border cursor-pointer"
                  />
                  <Input 
                    value={secondaryColor}
                    onChange={(e) => setSecondaryColor(e.target.value)}
                    className="w-28 font-mono text-sm"
                  />
                </div>
              </div>

              {/* Accent Color */}
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <Label>Color de Acento</Label>
                  <p className="text-xs text-muted-foreground">
                    Badges, iconos secundarios y elementos de interfaz
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-12 h-10 rounded border border-border cursor-pointer"
                  />
                  <Input 
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-28 font-mono text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Color Preview */}
            <div className="border rounded-lg overflow-hidden">
              <div className="text-sm font-medium px-4 py-2 bg-muted/50 border-b">
                Vista Previa
              </div>
              <div className="p-4 space-y-4">
                {/* Mini sidebar preview */}
                <div className="flex gap-4">
                  <div 
                    className="w-48 rounded-lg p-3 space-y-2"
                    style={{ backgroundColor: secondaryColor }}
                  >
                    <div className="text-xs font-medium text-white/50 uppercase tracking-wider">
                      Barra Lateral
                    </div>
                    <div 
                      className="rounded px-3 py-2 text-sm font-medium"
                      style={{ backgroundColor: primaryColor, color: secondaryColor }}
                    >
                      Elemento Activo
                    </div>
                    <div className="rounded px-3 py-2 text-sm text-white/70 hover:bg-white/10">
                      Elemento Inactivo
                    </div>
                  </div>
                  
                  {/* Content area preview */}
                  <div className="flex-1 space-y-3">
                    <div className="flex gap-2">
                      <button
                        className="px-4 py-2 rounded-md text-sm font-medium transition-colors"
                        style={{ backgroundColor: primaryColor, color: secondaryColor }}
                      >
                        Botón Primario
                      </button>
                      <button
                        className="px-4 py-2 rounded-md text-sm font-medium border transition-colors"
                        style={{ borderColor: primaryColor, color: secondaryColor }}
                      >
                        Botón Outline
                      </button>
                      <span
                        className="px-3 py-1 rounded-full text-xs font-medium"
                        style={{ backgroundColor: accentColor, color: 'white' }}
                      >
                        Badge
                      </span>
                    </div>
                    
                    <div className="flex items-center gap-4 text-sm">
                      <span style={{ color: secondaryColor }} className="font-medium">
                        Texto Principal
                      </span>
                      <span className="text-muted-foreground">
                        Texto Secundario
                      </span>
                    </div>
                    
                    <div 
                      className="w-full h-1 rounded-full"
                      style={{ backgroundColor: primaryColor }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button 
                variant="outline" 
                onClick={() => {
                  setPrimaryColor('#bfce4d');
                  setSecondaryColor('#1d363c');
                  setAccentColor('#2a8a6e');
                }}
              >
                Restaurar Predeterminados
              </Button>
              <Button onClick={handleSaveColors} disabled={updateSettings.isPending}>
                {updateSettings.isPending ? 'Guardando...' : 'Guardar Colores'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* User Management - Admin Only */}
        {isAdmin && <UserManagement />}

        {/* Initial Balances Configuration */}
        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <RefreshCw className="h-5 w-5" />
                Saldos Iniciales
              </CardTitle>
              <CardDescription>
                Captura manualmente el saldo con el que arrancas por cuenta (saldo al cierre de una fecha), sin generar movimientos.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="font-medium">Configurar Saldos de Inicio</h4>
                  <p className="text-sm text-muted-foreground">
                    Captura manualmente los saldos iniciales (por ejemplo, el cierre al día de ayer) para comenzar a operar.
                  </p>
                </div>
                <Button 
                  variant="outline" 
                  onClick={async () => {
                    const rows = await fetchAccounts();
                    setShowInitialBalances(true);
                    requestAnimationFrame(() => {
                      document
                        .getElementById('initial-balances-form')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    });
                    if (!rows.length) toast.info('No hay cuentas activas para configurar.');
                  }}
                  className="shrink-0"
                >
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Configurar
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Danger Zone */}
        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="h-5 w-5" />
                Zona de Peligro
              </CardTitle>
              <CardDescription>
                Estas acciones son irreversibles. Procede con precaución.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Card className="border-destructive/50 bg-destructive/5">
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <h4 className="font-medium">Resetear Aplicación</h4>
                      <p className="text-sm text-muted-foreground">
                        Elimina datos de la aplicación para comenzar de nuevo. Útil para replicar en otras empresas.
                      </p>
                    </div>
                    <Button 
                      variant="destructive" 
                      onClick={handleOpenResetDialog}
                      className="shrink-0"
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Resetear
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </CardContent>
          </Card>
        )}

        {/* Initial Balances Card */}
        {showInitialBalances && (
          <Card id="initial-balances-form">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <RefreshCw className="h-5 w-5" />
                Configurar Saldos Iniciales
              </CardTitle>
              <CardDescription>
                Captura manualmente el saldo inicial de cada cuenta (sin generar movimientos). Este será el punto de partida para calcular saldos.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {accounts.length === 0 ? (
                <>
                  <p className="text-sm text-muted-foreground">
                    No hay cuentas bancarias activas para configurar.
                  </p>
                  <div className="flex justify-end">
                    <Button variant="outline" onClick={() => setShowInitialBalances(false)}>
                      Cerrar
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  {/* Date field */}
                  <div className="p-4 bg-muted/50 rounded-lg space-y-2">
                    <Label htmlFor="initialBalanceDate" className="text-sm font-medium">
                      Fecha del saldo inicial (cierre)
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      El saldo que captures corresponde al cierre de esta fecha; los movimientos posteriores se sumarán/restarán a partir de aquí.
                    </p>
                    <Input
                      id="initialBalanceDate"
                      type="date"
                      value={initialBalanceDate}
                      onChange={(e) => setInitialBalanceDate(e.target.value)}
                      className="w-48"
                    />
                  </div>

                  {/* Account balances */}
                  <div className="space-y-4">
                    <Label className="text-sm font-medium">Saldos por Cuenta</Label>
                    {accounts.map((account) => (
                      <div key={account.id} className="flex items-center gap-4 p-3 border rounded-lg">
                        <div className="flex-1">
                          <span className="text-sm font-medium">{account.account_alias}</span>
                          <p className="text-xs text-muted-foreground">
                            {(account.banks as any)?.name} - {account.currency}
                          </p>
                        </div>
                        <div className="w-48">
                          <Input
                            type="text"
                            inputMode="decimal"
                            value={initialBalances[account.id] || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              // Allow only numbers and one decimal point
                              if (val === '' || /^\d*\.?\d*$/.test(val)) {
                                setInitialBalances((prev) => ({
                                  ...prev,
                                  [account.id]: val,
                                }));
                              }
                            }}
                            placeholder="0.00"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end gap-2 pt-4">
                    <Button variant="outline" onClick={() => setShowInitialBalances(false)}>
                      Cerrar
                    </Button>
                    <Button onClick={handleSaveInitialBalances} disabled={isResetting}>
                      {isResetting ? 'Guardando...' : 'Guardar Saldos Iniciales'}
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Reset Type Dialog */}
      <AlertDialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Tipo de Reseteo
            </AlertDialogTitle>
            <AlertDialogDescription>
              Selecciona el tipo de reseteo que deseas realizar:
            </AlertDialogDescription>
          </AlertDialogHeader>

          <RadioGroup value={resetType} onValueChange={(v) => setResetType(v as ResetType)}>
            <div className="space-y-4">
              <div className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-muted/50 cursor-pointer" onClick={() => setResetType('complete')}>
                <RadioGroupItem value="complete" id="complete" className="mt-1" />
                <div className="space-y-1">
                  <Label htmlFor="complete" className="font-medium cursor-pointer">
                    Reseteo Completo
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Elimina toda la información: clientes, proveedores, cuentas bancarias, saldos, movimientos, <strong>logo y colores personalizados</strong>. 
                    La aplicación queda completamente vacía.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-muted/50 cursor-pointer" onClick={() => setResetType('partial')}>
                <RadioGroupItem value="partial" id="partial" className="mt-1" />
                <div className="space-y-1">
                  <Label htmlFor="partial" className="font-medium cursor-pointer">
                    Reseteo Parcial
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Pone todos los saldos en cero y elimina los movimientos bancarios. 
                    Mantiene las cuentas bancarias, clientes, proveedores, <strong>logo y colores</strong>.
                  </p>
                </div>
              </div>
            </div>
          </RadioGroup>

          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleProceedToConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Continuar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Dialog */}
      <AlertDialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Confirmar {resetType === 'complete' ? 'Reseteo Completo' : 'Reseteo Parcial'}
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-4">
              <p>
                {resetType === 'complete' 
                  ? 'Esta acción eliminará TODA la información de la aplicación: clientes, proveedores, bancos, cuentas bancarias, movimientos, logo y colores personalizados.'
                  : 'Esta acción eliminará todos los movimientos bancarios y pondrá todos los saldos en cero. Se mantendrán las cuentas, clientes, proveedores, logo y colores.'}
              </p>
              <p className="font-medium">Esta acción es IRREVERSIBLE.</p>
              <div className="pt-2">
                <Label htmlFor="confirm">Escribe CONFIRMAR para proceder:</Label>
                <Input
                  id="confirm"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value.toUpperCase())}
                  placeholder="CONFIRMAR"
                  className="mt-2"
                />
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isResetting}>Cancelar</AlertDialogCancel>
            <Button 
              variant="destructive" 
              onClick={executeReset}
              disabled={confirmText !== 'CONFIRMAR' || isResetting}
            >
              {isResetting ? 'Procesando...' : 'Ejecutar Reseteo'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
}
