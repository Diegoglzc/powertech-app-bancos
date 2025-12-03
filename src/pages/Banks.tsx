import { useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { 
  Plus, 
  Building2, 
  CreditCard, 
  PiggyBank,
  TrendingUp,
  Edit,
  MoreVertical,
  Loader2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCurrency, CURRENCIES, ACCOUNT_TYPES } from '@/types';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useBanks, useCreateBank } from '@/hooks/useBanks';
import { useBankAccounts, useCreateBankAccount } from '@/hooks/useBankAccounts';
import type { Database } from '@/integrations/supabase/types';

type AccountType = Database['public']['Enums']['account_type'];
type CurrencyType = Database['public']['Enums']['currency_type'];

const accountTypeIcons: Record<AccountType, typeof CreditCard> = {
  checking: CreditCard,
  savings: PiggyBank,
  credit: CreditCard,
  investment: TrendingUp,
};

export default function Banks() {
  const [isBankDialogOpen, setIsBankDialogOpen] = useState(false);
  const [isAccountDialogOpen, setIsAccountDialogOpen] = useState(false);
  
  const [bankForm, setBankForm] = useState({ name: '' });
  const [accountForm, setAccountForm] = useState({
    bankId: '',
    accountNumber: '',
    currency: 'MXN' as CurrencyType,
    accountType: 'checking' as AccountType,
    initialBalance: '',
    creditLimit: '',
  });

  const { data: banks = [], isLoading: banksLoading } = useBanks();
  const { data: accounts = [], isLoading: accountsLoading } = useBankAccounts();
  const createBank = useCreateBank();
  const createAccount = useCreateBankAccount();

  // Auto-generate alias from bank name + last 4 digits
  const getAutoAlias = () => {
    const bank = banks.find(b => b.id === accountForm.bankId);
    const last4 = accountForm.accountNumber.slice(-4);
    return bank && last4 ? `${bank.name} ${last4}` : '';
  };

  const handleBankSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankForm.name.trim()) return;
    
    await createBank.mutateAsync(bankForm.name);
    setIsBankDialogOpen(false);
    setBankForm({ name: '' });
  };

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountForm.bankId || !accountForm.accountNumber || !accountForm.initialBalance) return;

    const alias = getAutoAlias();
    await createAccount.mutateAsync({
      bank_id: accountForm.bankId,
      account_number: accountForm.accountNumber,
      account_alias: alias,
      currency: accountForm.currency,
      account_type: accountForm.accountType,
      initial_balance: parseFloat(accountForm.initialBalance),
      credit_limit: accountForm.creditLimit ? parseFloat(accountForm.creditLimit) : null,
    });
    
    setIsAccountDialogOpen(false);
    setAccountForm({
      bankId: '',
      accountNumber: '',
      currency: 'MXN',
      accountType: 'checking',
      initialBalance: '',
      creditLimit: '',
    });
  };

  const isLoading = banksLoading || accountsLoading;

  return (
    <MainLayout title="Bancos y Cuentas" subtitle="Administración de instituciones bancarias y cuentas">
      <Tabs defaultValue="accounts" className="space-y-6">
        <div className="flex items-center justify-between">
          <TabsList>
            <TabsTrigger value="accounts">Cuentas Bancarias</TabsTrigger>
            <TabsTrigger value="banks">Bancos</TabsTrigger>
          </TabsList>
          
          <div className="flex gap-2">
            <Dialog open={isBankDialogOpen} onOpenChange={setIsBankDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Plus className="h-4 w-4 mr-2" />
                  Nuevo Banco
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Registrar Nuevo Banco</DialogTitle>
                  <DialogDescription>
                    Agregue una nueva institución bancaria
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleBankSubmit}>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="bankName">Nombre del Banco *</Label>
                      <Input
                        id="bankName"
                        placeholder="Ej: BBVA, Santander, Banorte..."
                        value={bankForm.name}
                        onChange={(e) => setBankForm({ name: e.target.value })}
                        className="input-focus"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setIsBankDialogOpen(false)}>
                      Cancelar
                    </Button>
                    <Button 
                      type="submit" 
                      className="bg-primary text-primary-foreground hover:bg-primary/90"
                      disabled={createBank.isPending}
                    >
                      {createBank.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      Guardar Banco
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={isAccountDialogOpen} onOpenChange={setIsAccountDialogOpen}>
              <DialogTrigger asChild>
                <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                  <Plus className="h-4 w-4 mr-2" />
                  Nueva Cuenta
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                  <DialogTitle>Registrar Nueva Cuenta</DialogTitle>
                  <DialogDescription>
                    Agregue una nueva cuenta bancaria
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleAccountSubmit}>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label>Banco *</Label>
                      <Select 
                        value={accountForm.bankId} 
                        onValueChange={(v) => setAccountForm({...accountForm, bankId: v})}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar banco" />
                        </SelectTrigger>
                        <SelectContent>
                          {banks.map(bank => (
                            <SelectItem key={bank.id} value={bank.id}>
                              {bank.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Número de Cuenta *</Label>
                        <Input
                          placeholder="Últimos 4 dígitos"
                          value={accountForm.accountNumber}
                          onChange={(e) => setAccountForm({...accountForm, accountNumber: e.target.value})}
                          className="input-focus"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Divisa *</Label>
                        <Select 
                          value={accountForm.currency} 
                          onValueChange={(v) => setAccountForm({...accountForm, currency: v as CurrencyType})}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {CURRENCIES.map(currency => (
                              <SelectItem key={currency.value} value={currency.value}>
                                {currency.symbol} {currency.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Auto-generated alias preview */}
                    {getAutoAlias() && (
                      <div className="rounded-lg bg-muted/50 p-3 border border-border">
                        <p className="text-sm text-muted-foreground">Alias generado automáticamente:</p>
                        <p className="font-medium text-foreground">{getAutoAlias()}</p>
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label>Tipo de Cuenta *</Label>
                      <Select 
                        value={accountForm.accountType} 
                        onValueChange={(v) => setAccountForm({...accountForm, accountType: v as AccountType})}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ACCOUNT_TYPES.map(type => (
                            <SelectItem key={type.value} value={type.value}>
                              {type.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Saldo Inicial *</Label>
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          value={accountForm.initialBalance}
                          onChange={(e) => setAccountForm({...accountForm, initialBalance: e.target.value})}
                          className="input-focus"
                        />
                      </div>
                      {accountForm.accountType === 'credit' && (
                        <div className="space-y-2">
                          <Label>Límite de Crédito</Label>
                          <Input
                            type="number"
                            step="0.01"
                            placeholder="0.00"
                            value={accountForm.creditLimit}
                            onChange={(e) => setAccountForm({...accountForm, creditLimit: e.target.value})}
                            className="input-focus"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setIsAccountDialogOpen(false)}>
                      Cancelar
                    </Button>
                    <Button 
                      type="submit" 
                      className="bg-primary text-primary-foreground hover:bg-primary/90"
                      disabled={createAccount.isPending}
                    >
                      {createAccount.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      Guardar Cuenta
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <TabsContent value="accounts" className="space-y-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : accounts.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              No hay cuentas registradas. Crea una nueva cuenta para comenzar.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {accounts.map((account) => {
                const Icon = accountTypeIcons[account.account_type];
                const isNegative = account.current_balance < 0;
                const bankName = account.banks?.name || 'Sin banco';
                
                return (
                  <Card key={account.id} className="card-hover">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary/10">
                            <Building2 className="h-5 w-5 text-secondary" />
                          </div>
                          <div>
                            <CardTitle className="text-base">{account.account_alias}</CardTitle>
                            <CardDescription>{bankName} • {account.account_number}</CardDescription>
                          </div>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem>
                              <Edit className="h-4 w-4 mr-2" />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive">
                              Desactivar
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                          <Icon className="h-4 w-4 text-muted-foreground" />
                          <span className="text-sm text-muted-foreground">
                            {ACCOUNT_TYPES.find(t => t.value === account.account_type)?.label}
                          </span>
                        </div>
                        <Badge variant={account.is_active ? 'default' : 'secondary'} className={cn(
                          account.is_active ? 'bg-success/10 text-success border-success/20' : ''
                        )}>
                          {account.is_active ? 'Activa' : 'Inactiva'}
                        </Badge>
                      </div>
                      
                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Saldo Actual</span>
                          <span className={cn(
                            'font-semibold',
                            isNegative ? 'text-destructive' : 'text-foreground'
                          )}>
                            {formatCurrency(account.current_balance, account.currency)}
                          </span>
                        </div>
                        
                        {account.account_type === 'credit' && account.credit_limit && (
                          <>
                            <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">Límite</span>
                              <span>{formatCurrency(account.credit_limit, account.currency)}</span>
                            </div>
                            <div className="h-2 rounded-full bg-muted overflow-hidden">
                              <div 
                                className="h-full rounded-full bg-secondary transition-all"
                                style={{ width: `${Math.min((Math.abs(account.current_balance) / account.credit_limit) * 100, 100)}%` }}
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="banks" className="space-y-4">
          {banksLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : banks.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              No hay bancos registrados. Crea un nuevo banco para comenzar.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {banks.map((bank) => {
                const accountCount = accounts.filter(a => a.bank_id === bank.id).length;
                
                return (
                  <Card key={bank.id} className="card-hover">
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary/10">
                          <Building2 className="h-6 w-6 text-secondary" />
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem>
                              <Edit className="h-4 w-4 mr-2" />
                              Editar
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      <CardTitle className="mt-4">{bank.name}</CardTitle>
                      <CardDescription>
                        {accountCount} {accountCount === 1 ? 'cuenta' : 'cuentas'} registradas
                      </CardDescription>
                    </CardHeader>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </MainLayout>
  );
}
