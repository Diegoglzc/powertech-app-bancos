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
  CheckCircle,
  XCircle
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { mockBanks, mockAccounts } from '@/data/mockData';
import { formatCurrency, CURRENCIES, ACCOUNT_TYPES } from '@/types';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const accountTypeIcons = {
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
    currency: 'MXN',
    accountType: 'checking',
    initialBalance: '',
    creditLimit: '',
  });

  // Auto-generate alias from bank name + last 4 digits
  const getAutoAlias = () => {
    const bank = mockBanks.find(b => b.id === accountForm.bankId);
    const last4 = accountForm.accountNumber.slice(-4);
    return bank && last4 ? `${bank.name} ${last4}` : '';
  };

  const handleBankSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success('Banco registrado correctamente');
    setIsBankDialogOpen(false);
    setBankForm({ name: '' });
  };

  const handleAccountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success('Cuenta registrada correctamente');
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
                    <Button type="submit" className="bg-primary text-primary-foreground hover:bg-primary/90">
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
                          {mockBanks.map(bank => (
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
                          onValueChange={(v) => setAccountForm({...accountForm, currency: v})}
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
                        onValueChange={(v) => setAccountForm({...accountForm, accountType: v})}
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
                    <Button type="submit" className="bg-primary text-primary-foreground hover:bg-primary/90">
                      Guardar Cuenta
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <TabsContent value="accounts" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {mockAccounts.map((account) => {
              const Icon = accountTypeIcons[account.accountType];
              const isNegative = account.currentBalance < 0;
              
              return (
                <Card key={account.id} className="card-hover">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary/10">
                          <Building2 className="h-5 w-5 text-secondary" />
                        </div>
                        <div>
                          <CardTitle className="text-base">{account.accountAlias}</CardTitle>
                          <CardDescription>{account.bankName} • {account.accountNumber}</CardDescription>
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
                          {ACCOUNT_TYPES.find(t => t.value === account.accountType)?.label}
                        </span>
                      </div>
                      <Badge variant={account.isActive ? 'default' : 'secondary'} className={cn(
                        account.isActive ? 'bg-success/10 text-success border-success/20' : ''
                      )}>
                        {account.isActive ? 'Activa' : 'Inactiva'}
                      </Badge>
                    </div>
                    
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Saldo Actual</span>
                        <span className={cn(
                          'font-semibold',
                          isNegative ? 'text-destructive' : 'text-foreground'
                        )}>
                          {formatCurrency(account.currentBalance, account.currency)}
                        </span>
                      </div>
                      
                      {account.accountType === 'credit' && account.creditLimit && (
                        <>
                          <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground">Límite</span>
                            <span>{formatCurrency(account.creditLimit, account.currency)}</span>
                          </div>
                          <div className="h-2 rounded-full bg-muted overflow-hidden">
                            <div 
                              className="h-full rounded-full bg-secondary transition-all"
                              style={{ width: `${Math.min((Math.abs(account.currentBalance) / account.creditLimit) * 100, 100)}%` }}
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
        </TabsContent>

        <TabsContent value="banks" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {mockBanks.map((bank) => {
              const accountCount = mockAccounts.filter(a => a.bankId === bank.id).length;
              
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
        </TabsContent>
      </Tabs>
    </MainLayout>
  );
}
