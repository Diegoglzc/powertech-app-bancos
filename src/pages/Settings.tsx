import { useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Settings as SettingsIcon, AlertTriangle, Trash2, RefreshCw } from 'lucide-react';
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

type ResetType = 'complete' | 'partial';

export default function Settings() {
  const { isAdmin } = useAuth();
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [resetType, setResetType] = useState<ResetType>('partial');
  const [confirmText, setConfirmText] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [showInitialBalances, setShowInitialBalances] = useState(false);
  const [initialBalances, setInitialBalances] = useState<Record<string, number>>({});
  const [accounts, setAccounts] = useState<any[]>([]);

  const fetchAccounts = async () => {
    const { data } = await supabase
      .from('bank_accounts')
      .select('id, account_alias, currency, bank_id, banks(name)')
      .eq('is_active', true)
      .order('account_alias');
    
    if (data) {
      setAccounts(data);
      const balances: Record<string, number> = {};
      data.forEach(acc => {
        balances[acc.id] = 0;
      });
      setInitialBalances(balances);
    }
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
        // 1. Delete recurring charge instances
        await supabase.from('recurring_charge_instances').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        // 2. Delete recurring charges
        await supabase.from('recurring_charges').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        // 3. Delete cash flow entries
        await supabase.from('cash_flow_entries').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        // 4. Delete bank movements
        await supabase.from('bank_movements').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        // 5. Delete bank accounts
        await supabase.from('bank_accounts').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        // 6. Delete banks
        await supabase.from('banks').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        // 7. Delete contacts
        await supabase.from('contacts').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        // 8. Delete payroll employees
        await supabase.from('payroll_employees').delete().neq('id', '00000000-0000-0000-0000-000000000000');

        toast.success('Reseteo completo realizado correctamente. La aplicación está lista para una nueva configuración.');
        setConfirmDialogOpen(false);
      } else {
        // Partial reset: only reset balances and delete movements
        // 1. Delete recurring charge instances
        await supabase.from('recurring_charge_instances').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        // 2. Delete cash flow entries
        await supabase.from('cash_flow_entries').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        // 3. Delete bank movements
        await supabase.from('bank_movements').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        // 4. Reset all account balances to 0
        await supabase
          .from('bank_accounts')
          .update({ current_balance: 0, initial_balance: 0 })
          .neq('id', '00000000-0000-0000-0000-000000000000');

        toast.success('Reseteo parcial realizado. Los saldos están en cero.');
        setConfirmDialogOpen(false);
        
        // Fetch accounts for initial balance entry
        await fetchAccounts();
        setShowInitialBalances(true);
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
      for (const [accountId, balance] of Object.entries(initialBalances)) {
        if (balance > 0) {
          await supabase
            .from('bank_accounts')
            .update({ 
              current_balance: balance,
              initial_balance: balance 
            })
            .eq('id', accountId);
        }
      }
      
      toast.success('Saldos iniciales guardados correctamente');
      setShowInitialBalances(false);
    } catch (error: any) {
      toast.error(error.message || 'Error al guardar saldos iniciales');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <MainLayout title="Configuración">
      <div className="max-w-2xl mx-auto space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <SettingsIcon className="h-5 w-5" />
              Configuración
            </CardTitle>
            <CardDescription>
              Ajustes generales de la aplicación
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* General Settings Section */}
            <div className="space-y-4">
              <h3 className="text-lg font-medium">General</h3>
              <p className="text-sm text-muted-foreground">
                Configuraciones generales de la aplicación.
              </p>
            </div>

            <Separator />

            {/* Danger Zone */}
            {isAdmin && (
              <div className="space-y-4">
                <h3 className="text-lg font-medium text-destructive flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5" />
                  Zona de Peligro
                </h3>
                <p className="text-sm text-muted-foreground">
                  Estas acciones son irreversibles. Procede con precaución.
                </p>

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
              </div>
            )}
          </CardContent>
        </Card>

        {/* Initial Balances Card */}
        {showInitialBalances && accounts.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <RefreshCw className="h-5 w-5" />
                Configurar Saldos Iniciales
              </CardTitle>
              <CardDescription>
                Ingresa los saldos iniciales para cada cuenta bancaria
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {accounts.map((account) => (
                <div key={account.id} className="flex items-center gap-4">
                  <div className="flex-1">
                    <Label className="text-sm font-medium">{account.account_alias}</Label>
                    <p className="text-xs text-muted-foreground">
                      {(account.banks as any)?.name} - {account.currency}
                    </p>
                  </div>
                  <div className="w-48">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={initialBalances[account.id] || 0}
                      onChange={(e) => setInitialBalances(prev => ({
                        ...prev,
                        [account.id]: parseFloat(e.target.value) || 0
                      }))}
                      placeholder="0.00"
                    />
                  </div>
                </div>
              ))}
              
              <div className="flex justify-end gap-2 pt-4">
                <Button variant="outline" onClick={() => setShowInitialBalances(false)}>
                  Omitir
                </Button>
                <Button onClick={handleSaveInitialBalances} disabled={isResetting}>
                  {isResetting ? 'Guardando...' : 'Guardar Saldos Iniciales'}
                </Button>
              </div>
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
                    Elimina toda la información: clientes, proveedores, cuentas bancarias, saldos y movimientos. 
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
                    Mantiene las cuentas bancarias, clientes y proveedores existentes.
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
                  ? 'Esta acción eliminará TODA la información de la aplicación: clientes, proveedores, bancos, cuentas bancarias y movimientos.'
                  : 'Esta acción eliminará todos los movimientos bancarios y pondrá todos los saldos en cero. Se mantendrán las cuentas, clientes y proveedores.'}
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
