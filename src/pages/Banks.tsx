import { useState, useEffect, useMemo } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { 
  Plus, 
  Building2, 
  CreditCard, 
  PiggyBank,
  TrendingUp,
  Edit,
  MoreVertical,
  Loader2,
  Trash2,
  Power,
  PowerOff,
  Settings,
  ChevronDown
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCurrency, CURRENCIES, ACCOUNT_TYPES } from '@/types';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useBanks, useCreateBank, useUpdateBank, useDeleteBank } from '@/hooks/useBanks';
import { 
  useBankAccounts, 
  useCreateBankAccount, 
  useUpdateBankAccount,
  useToggleAccountStatus,
  useDeleteBankAccount 
} from '@/hooks/useBankAccounts';
import { useCategories } from '@/hooks/useCategories';
import { useAccountAllowedCategories, useUpdateAccountCategories, useAllAccountAllowedCategories } from '@/hooks/useAccountCategories';
import type { Database } from '@/integrations/supabase/types';
import { useAuth } from '@/contexts/AuthContext';

type AccountType = Database['public']['Enums']['account_type'];
type CurrencyType = Database['public']['Enums']['currency_type'];

const accountTypeIcons: Record<AccountType, typeof CreditCard> = {
  checking: CreditCard,
  savings: PiggyBank,
  credit: CreditCard,
  investment: TrendingUp,
};

export default function Banks() {
  const { isAdmin } = useAuth();
  // Dialog states
  const [isBankDialogOpen, setIsBankDialogOpen] = useState(false);
  const [isAccountDialogOpen, setIsAccountDialogOpen] = useState(false);
  const [isEditBankDialogOpen, setIsEditBankDialogOpen] = useState(false);
  const [isEditAccountDialogOpen, setIsEditAccountDialogOpen] = useState(false);
  const [isCategoriesDialogOpen, setIsCategoriesDialogOpen] = useState(false);
  const [deleteAccountId, setDeleteAccountId] = useState<string | null>(null);
  const [deleteBankId, setDeleteBankId] = useState<string | null>(null);
  const [categoriesAccountId, setCategoriesAccountId] = useState<string | null>(null);
  
  // Filter states
  const [filterAccountType, setFilterAccountType] = useState<AccountType | 'all'>('all');
  const [filterBankId, setFilterBankId] = useState<string | 'all'>('all');
  
  // Form states
  const [bankForm, setBankForm] = useState({ name: '' });
  const [editBankForm, setEditBankForm] = useState({ id: '', name: '' });
  const [accountForm, setAccountForm] = useState({
    bankId: '',
    accountNumber: '',
    currency: 'MXN' as CurrencyType,
    accountType: 'checking' as AccountType,
    initialBalance: '',
    creditLimit: '',
  });
  const [editAccountForm, setEditAccountForm] = useState({
    id: '',
    accountAlias: '',
    accountType: 'checking' as AccountType,
    creditLimit: '',
    isActive: true,
  });
  
  // Category configuration states
  const [showCategoryConfig, setShowCategoryConfig] = useState(false);
  const [selectedIncomeCategories, setSelectedIncomeCategories] = useState<string[]>([]);
  const [selectedExpenseCategories, setSelectedExpenseCategories] = useState<string[]>([]);
  const [editSelectedIncomeCategories, setEditSelectedIncomeCategories] = useState<string[]>([]);
  const [editSelectedExpenseCategories, setEditSelectedExpenseCategories] = useState<string[]>([]);

  // Queries and mutations
  const { data: banks = [], isLoading: banksLoading } = useBanks();
  const { data: accounts = [], isLoading: accountsLoading } = useBankAccounts();
  const { data: categories = [] } = useCategories();
  const { data: allAccountCategories = [] } = useAllAccountAllowedCategories();
  const { data: currentAccountCategories = [] } = useAccountAllowedCategories(categoriesAccountId);
  const createBank = useCreateBank();
  const updateBank = useUpdateBank();
  const deleteBank = useDeleteBank();
  const createAccount = useCreateBankAccount();
  const updateAccount = useUpdateBankAccount();
  const toggleAccountStatus = useToggleAccountStatus();
  const deleteAccount = useDeleteBankAccount();
  const updateAccountCategories = useUpdateAccountCategories();
  
  // Separate categories by type
  const incomeCategories = useMemo(() => 
    categories.filter(c => c.type === 'income' && c.is_active),
    [categories]
  );
  const expenseCategories = useMemo(() => 
    categories.filter(c => c.type === 'expense' && c.is_active),
    [categories]
  );

  // Stats calculations
  const accountsByType = {
    checking: accounts.filter(a => a.account_type === 'checking').length,
    savings: accounts.filter(a => a.account_type === 'savings').length,
    credit: accounts.filter(a => a.account_type === 'credit').length,
    investment: accounts.filter(a => a.account_type === 'investment').length,
  };

  // Filter accounts based on selected filters
  const filteredAccounts = accounts.filter(account => {
    const matchesType = filterAccountType === 'all' || account.account_type === filterAccountType;
    const matchesBank = filterBankId === 'all' || account.bank_id === filterBankId;
    return matchesType && matchesBank;
  });

  // Helper to check if account has movements (simplified - check in accounts array)
  const getAccountMovementStatus = (accountId: string) => {
    // For now, we'll check on delete action via the mutation
    return false;
  };

  // Helper to check if bank has accounts
  const bankHasAccounts = (bankId: string) => {
    return accounts.some(a => a.bank_id === bankId);
  };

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

  const handleEditBankSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editBankForm.name.trim()) return;
    
    await updateBank.mutateAsync({ id: editBankForm.id, name: editBankForm.name });
    setIsEditBankDialogOpen(false);
    setEditBankForm({ id: '', name: '' });
  };

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountForm.bankId || !accountForm.accountNumber || !accountForm.initialBalance) return;

    const alias = getAutoAlias();
    const newAccount = await createAccount.mutateAsync({
      bank_id: accountForm.bankId,
      account_number: accountForm.accountNumber,
      account_alias: alias,
      currency: accountForm.currency,
      account_type: accountForm.accountType,
      initial_balance: parseFloat(accountForm.initialBalance),
      credit_limit: accountForm.creditLimit ? parseFloat(accountForm.creditLimit) : null,
    });
    
    // Save allowed categories if configured
    if (showCategoryConfig && newAccount) {
      const allSelectedCategories = [...selectedIncomeCategories, ...selectedExpenseCategories];
      if (allSelectedCategories.length > 0) {
        await updateAccountCategories.mutateAsync({
          accountId: newAccount.id,
          categoryIds: allSelectedCategories,
        });
      }
    }
    
    setIsAccountDialogOpen(false);
    setAccountForm({
      bankId: '',
      accountNumber: '',
      currency: 'MXN',
      accountType: 'checking',
      initialBalance: '',
      creditLimit: '',
    });
    setShowCategoryConfig(false);
    setSelectedIncomeCategories([]);
    setSelectedExpenseCategories([]);
  };

  const handleEditAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAccountForm.accountAlias.trim()) return;
    
    await updateAccount.mutateAsync({
      id: editAccountForm.id,
      account_alias: editAccountForm.accountAlias,
      account_type: editAccountForm.accountType,
      credit_limit: editAccountForm.creditLimit ? parseFloat(editAccountForm.creditLimit) : null,
      is_active: editAccountForm.isActive,
    });
    
    setIsEditAccountDialogOpen(false);
  };

  const handleDeleteAccount = async () => {
    if (!deleteAccountId) return;
    await deleteAccount.mutateAsync(deleteAccountId);
    setDeleteAccountId(null);
  };

  const handleDeleteBank = async () => {
    if (!deleteBankId) return;
    await deleteBank.mutateAsync(deleteBankId);
    setDeleteBankId(null);
  };

  const openEditBank = (bank: { id: string; name: string }) => {
    setEditBankForm({ id: bank.id, name: bank.name });
    setIsEditBankDialogOpen(true);
  };

  const openEditAccount = (account: any) => {
    setEditAccountForm({
      id: account.id,
      accountAlias: account.account_alias,
      accountType: account.account_type,
      creditLimit: account.credit_limit?.toString() || '',
      isActive: account.is_active,
    });
    setIsEditAccountDialogOpen(true);
  };
  
  const openCategoriesConfig = (accountId: string) => {
    setCategoriesAccountId(accountId);
    // Load current categories for this account
    const accountCats = allAccountCategories.filter(ac => ac.account_id === accountId);
    const incomeCatIds = accountCats
      .filter(ac => incomeCategories.some(c => c.id === ac.category_id))
      .map(ac => ac.category_id);
    const expenseCatIds = accountCats
      .filter(ac => expenseCategories.some(c => c.id === ac.category_id))
      .map(ac => ac.category_id);
    setEditSelectedIncomeCategories(incomeCatIds);
    setEditSelectedExpenseCategories(expenseCatIds);
    setIsCategoriesDialogOpen(true);
  };
  
  const handleSaveCategories = async () => {
    if (!categoriesAccountId) return;
    const allSelectedCategories = [...editSelectedIncomeCategories, ...editSelectedExpenseCategories];
    await updateAccountCategories.mutateAsync({
      accountId: categoriesAccountId,
      categoryIds: allSelectedCategories,
    });
    setIsCategoriesDialogOpen(false);
    setCategoriesAccountId(null);
    setEditSelectedIncomeCategories([]);
    setEditSelectedExpenseCategories([]);
  };
  
  // Get account configured categories count
  const getAccountCategoriesCount = (accountId: string) => {
    return allAccountCategories.filter(ac => ac.account_id === accountId).length;
  };

  const isLoading = banksLoading || accountsLoading;

  return (
    <MainLayout title="Bancos y Cuentas" subtitle="Administración de instituciones bancarias y cuentas">
      <Tabs defaultValue="accounts" className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="accounts">Cuentas Bancarias</TabsTrigger>
            <TabsTrigger value="banks">Bancos</TabsTrigger>
          </TabsList>
          
          <div className="flex flex-wrap gap-2">
            {/* New Bank Dialog */}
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

            {/* New Account Dialog */}
            <Dialog open={isAccountDialogOpen} onOpenChange={setIsAccountDialogOpen}>
              <DialogTrigger asChild>
                <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                  <Plus className="h-4 w-4 mr-2" />
                  Nueva Cuenta
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[500px] flex flex-col overflow-hidden">
                <DialogHeader className="shrink-0 pr-6">
                  <DialogTitle>Registrar Nueva Cuenta</DialogTitle>
                  <DialogDescription>
                    Agregue una nueva cuenta bancaria
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleAccountSubmit} className="flex min-h-0 flex-1 flex-col">
                  <div className="min-h-0 flex-1 space-y-4 overflow-y-auto py-4 pr-1">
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
                    
                    {/* Category Configuration Section */}
                    <Collapsible open={showCategoryConfig} onOpenChange={setShowCategoryConfig}>
                      <CollapsibleTrigger asChild>
                        <Button type="button" variant="outline" className="w-full justify-between">
                          <span className="flex items-center gap-2">
                            <Settings className="h-4 w-4" />
                            Configurar categorías permitidas
                          </span>
                          <ChevronDown className={cn("h-4 w-4 transition-transform", showCategoryConfig && "rotate-180")} />
                        </Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="mt-4 space-y-4">
                        <p className="text-sm text-muted-foreground">
                          Selecciona las categorías que se pueden usar en esta cuenta. Si no seleccionas ninguna, todas las categorías estarán disponibles.
                        </p>
                        
                        {/* Income Categories */}
                        <div className="space-y-2">
                          <Label className="text-success">Categorías de Ingreso</Label>
                          <div className="grid grid-cols-2 gap-2 max-h-32 overflow-y-auto rounded-lg border border-border p-2">
                            {incomeCategories.map(cat => (
                              <label key={cat.id} className="flex items-center gap-2 text-sm cursor-pointer">
                                <Checkbox
                                  checked={selectedIncomeCategories.includes(cat.id)}
                                  onCheckedChange={(checked) => {
                                    if (checked) {
                                      setSelectedIncomeCategories([...selectedIncomeCategories, cat.id]);
                                    } else {
                                      setSelectedIncomeCategories(selectedIncomeCategories.filter(id => id !== cat.id));
                                    }
                                  }}
                                />
                                {cat.name}
                              </label>
                            ))}
                          </div>
                        </div>
                        
                        {/* Expense Categories */}
                        <div className="space-y-2">
                          <Label className="text-destructive">Categorías de Egreso</Label>
                          <div className="grid grid-cols-2 gap-2 max-h-32 overflow-y-auto rounded-lg border border-border p-2">
                            {expenseCategories.map(cat => (
                              <label key={cat.id} className="flex items-center gap-2 text-sm cursor-pointer">
                                <Checkbox
                                  checked={selectedExpenseCategories.includes(cat.id)}
                                  onCheckedChange={(checked) => {
                                    if (checked) {
                                      setSelectedExpenseCategories([...selectedExpenseCategories, cat.id]);
                                    } else {
                                      setSelectedExpenseCategories(selectedExpenseCategories.filter(id => id !== cat.id));
                                    }
                                  }}
                                />
                                {cat.name}
                              </label>
                            ))}
                          </div>
                        </div>
                      </CollapsibleContent>
                    </Collapsible>
                  </div>
                  <DialogFooter className="shrink-0 border-t border-border pt-4">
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

        {/* Edit Bank Dialog */}
        <Dialog open={isEditBankDialogOpen} onOpenChange={setIsEditBankDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar Banco</DialogTitle>
              <DialogDescription>
                Modifique el nombre del banco
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleEditBankSubmit}>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Nombre del Banco *</Label>
                  <Input
                    placeholder="Ej: BBVA, Santander, Banorte..."
                    value={editBankForm.name}
                    onChange={(e) => setEditBankForm({ ...editBankForm, name: e.target.value })}
                    className="input-focus"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsEditBankDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button 
                  type="submit" 
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                  disabled={updateBank.isPending}
                >
                  {updateBank.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Guardar Cambios
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Edit Account Dialog */}
        <Dialog open={isEditAccountDialogOpen} onOpenChange={setIsEditAccountDialogOpen}>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Editar Cuenta</DialogTitle>
              <DialogDescription>
                Modifique los datos de la cuenta bancaria
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleEditAccountSubmit}>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Alias de la Cuenta *</Label>
                  <Input
                    placeholder="Alias de la cuenta"
                    value={editAccountForm.accountAlias}
                    onChange={(e) => setEditAccountForm({ ...editAccountForm, accountAlias: e.target.value })}
                    className="input-focus"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Tipo de Cuenta *</Label>
                  <Select 
                    value={editAccountForm.accountType} 
                    onValueChange={(v) => setEditAccountForm({...editAccountForm, accountType: v as AccountType})}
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

                {editAccountForm.accountType === 'credit' && (
                  <div className="space-y-2">
                    <Label>Límite de Crédito</Label>
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      value={editAccountForm.creditLimit}
                      onChange={(e) => setEditAccountForm({...editAccountForm, creditLimit: e.target.value})}
                      className="input-focus"
                    />
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsEditAccountDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button 
                  type="submit" 
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                  disabled={updateAccount.isPending}
                >
                  {updateAccount.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Guardar Cambios
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        
        {/* Category Configuration Dialog */}
        <Dialog open={isCategoriesDialogOpen} onOpenChange={(open) => {
          if (!open) {
            setIsCategoriesDialogOpen(false);
            setCategoriesAccountId(null);
            setEditSelectedIncomeCategories([]);
            setEditSelectedExpenseCategories([]);
          }
        }}>
          <DialogContent className="sm:max-w-[500px] flex flex-col overflow-hidden">
            <DialogHeader className="shrink-0 pr-6">
              <DialogTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5" />
                Configurar Categorías Permitidas
              </DialogTitle>
              <DialogDescription>
                Selecciona las categorías que pueden usarse en esta cuenta. Si no seleccionas ninguna, todas estarán disponibles.
              </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto py-4 pr-1">
              {/* Income Categories */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-success font-medium">Categorías de Ingreso</Label>
                  <span className="text-xs text-muted-foreground">
                    {editSelectedIncomeCategories.length} seleccionadas
                  </span>
                </div>
                <div className="grid gap-2 rounded-lg border border-border p-3 bg-muted/20">
                  {incomeCategories.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No hay categorías de ingreso</p>
                  ) : (
                    incomeCategories.map(cat => (
                      <label key={cat.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-accent/50 rounded p-1 -m-1">
                        <Checkbox
                          checked={editSelectedIncomeCategories.includes(cat.id)}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setEditSelectedIncomeCategories([...editSelectedIncomeCategories, cat.id]);
                            } else {
                              setEditSelectedIncomeCategories(editSelectedIncomeCategories.filter(id => id !== cat.id));
                            }
                          }}
                        />
                        {cat.name}
                      </label>
                    ))
                  )}
                </div>
              </div>
              
              {/* Expense Categories */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-destructive font-medium">Categorías de Egreso</Label>
                  <span className="text-xs text-muted-foreground">
                    {editSelectedExpenseCategories.length} seleccionadas
                  </span>
                </div>
                <div className="grid gap-2 rounded-lg border border-border p-3 bg-muted/20">
                  {expenseCategories.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No hay categorías de egreso</p>
                  ) : (
                    expenseCategories.map(cat => (
                      <label key={cat.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-accent/50 rounded p-1 -m-1">
                        <Checkbox
                          checked={editSelectedExpenseCategories.includes(cat.id)}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setEditSelectedExpenseCategories([...editSelectedExpenseCategories, cat.id]);
                            } else {
                              setEditSelectedExpenseCategories(editSelectedExpenseCategories.filter(id => id !== cat.id));
                            }
                          }}
                        />
                        {cat.name}
                      </label>
                    ))
                  )}
                </div>
              </div>
            </div>
            <DialogFooter className="shrink-0 border-t border-border pt-4">
              <Button type="button" variant="outline" onClick={() => setIsCategoriesDialogOpen(false)}>
                Cancelar
              </Button>
              <Button 
                onClick={handleSaveCategories}
                className="bg-primary text-primary-foreground hover:bg-primary/90"
                disabled={updateAccountCategories.isPending}
              >
                {updateAccountCategories.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Guardar Configuración
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete Account Confirmation */}
        <AlertDialog open={!!deleteAccountId} onOpenChange={(open) => !open && setDeleteAccountId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar cuenta?</AlertDialogTitle>
              <AlertDialogDescription>
                Esta acción no se puede deshacer. La cuenta será eliminada permanentemente.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction 
                onClick={handleDeleteAccount}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleteAccount.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Eliminar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Delete Bank Confirmation */}
        <AlertDialog open={!!deleteBankId} onOpenChange={(open) => !open && setDeleteBankId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar banco?</AlertDialogTitle>
              <AlertDialogDescription>
                Esta acción no se puede deshacer. El banco será eliminado permanentemente.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction 
                onClick={handleDeleteBank}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleteBank.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Eliminar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <TabsContent value="accounts" className="space-y-4">
          {/* Stats - Clickable filters by account type */}
          <div className="grid gap-4 md:grid-cols-4 mb-6">
            <button
              onClick={() => setFilterAccountType(filterAccountType === 'checking' ? 'all' : 'checking')}
              className={cn(
                "stat-card border-primary/20 bg-primary/5 text-left transition-all hover:scale-[1.02] hover:shadow-md",
                filterAccountType === 'checking' && "ring-2 ring-primary ring-offset-2"
              )}
            >
              <div className="flex items-center gap-3">
                <CreditCard className="h-8 w-8 text-primary" />
                <div>
                  <p className="text-2xl font-bold">{accountsByType.checking}</p>
                  <p className="text-sm text-muted-foreground">Cuentas de Cheques</p>
                </div>
              </div>
            </button>
            <button
              onClick={() => setFilterAccountType(filterAccountType === 'savings' ? 'all' : 'savings')}
              className={cn(
                "stat-card border-success/20 bg-success/5 text-left transition-all hover:scale-[1.02] hover:shadow-md",
                filterAccountType === 'savings' && "ring-2 ring-success ring-offset-2"
              )}
            >
              <div className="flex items-center gap-3">
                <PiggyBank className="h-8 w-8 text-success" />
                <div>
                  <p className="text-2xl font-bold">{accountsByType.savings}</p>
                  <p className="text-sm text-muted-foreground">Cuentas de Ahorro</p>
                </div>
              </div>
            </button>
            <button
              onClick={() => setFilterAccountType(filterAccountType === 'credit' ? 'all' : 'credit')}
              className={cn(
                "stat-card border-destructive/20 bg-destructive/5 text-left transition-all hover:scale-[1.02] hover:shadow-md",
                filterAccountType === 'credit' && "ring-2 ring-destructive ring-offset-2"
              )}
            >
              <div className="flex items-center gap-3">
                <CreditCard className="h-8 w-8 text-destructive" />
                <div>
                  <p className="text-2xl font-bold">{accountsByType.credit}</p>
                  <p className="text-sm text-muted-foreground">Tarjetas de Crédito</p>
                </div>
              </div>
            </button>
            <button
              onClick={() => setFilterAccountType(filterAccountType === 'investment' ? 'all' : 'investment')}
              className={cn(
                "stat-card border-secondary/20 bg-secondary/5 text-left transition-all hover:scale-[1.02] hover:shadow-md",
                filterAccountType === 'investment' && "ring-2 ring-secondary ring-offset-2"
              )}
            >
              <div className="flex items-center gap-3">
                <TrendingUp className="h-8 w-8 text-secondary" />
                <div>
                  <p className="text-2xl font-bold">{accountsByType.investment}</p>
                  <p className="text-sm text-muted-foreground">Inversiones</p>
                </div>
              </div>
            </button>
          </div>

          {/* Bank filter buttons */}
          {banks.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-4">
              <Button
                variant={filterBankId === 'all' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setFilterBankId('all')}
              >
                Todos los bancos
              </Button>
              {banks.map(bank => (
                <Button
                  key={bank.id}
                  variant={filterBankId === bank.id ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setFilterBankId(filterBankId === bank.id ? 'all' : bank.id)}
                >
                  <Building2 className="h-4 w-4 mr-1" />
                  {bank.name}
                </Button>
              ))}
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : accounts.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              No hay cuentas registradas. Crea una nueva cuenta para comenzar.
            </div>
          ) : filteredAccounts.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              No hay cuentas que coincidan con los filtros seleccionados.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredAccounts.map((account) => {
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
                          <DropdownMenuContent align="end" className="bg-popover border shadow-md">
                            <DropdownMenuItem onClick={() => openEditAccount(account)}>
                              <Edit className="h-4 w-4 mr-2" />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openCategoriesConfig(account.id)}>
                              <Settings className="h-4 w-4 mr-2" />
                              Configurar Categorías
                            </DropdownMenuItem>
                            <DropdownMenuItem 
                              onClick={() => toggleAccountStatus.mutate({ 
                                id: account.id, 
                                is_active: !account.is_active 
                              })}
                            >
                              {account.is_active ? (
                                <>
                                  <PowerOff className="h-4 w-4 mr-2" />
                                  Desactivar
                                </>
                              ) : (
                                <>
                                  <Power className="h-4 w-4 mr-2" />
                                  Activar
                                </>
                              )}
                            </DropdownMenuItem>
                            {isAdmin && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem 
                                  className="text-destructive"
                                  onClick={() => setDeleteAccountId(account.id)}
                                >
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  Eliminar
                                </DropdownMenuItem>
                              </>
                            )}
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
                        
                        {/* Show configured categories count */}
                        {getAccountCategoriesCount(account.id) > 0 && (
                          <div className="flex items-center gap-1 text-xs text-muted-foreground pt-1 border-t border-border">
                            <Settings className="h-3 w-3" />
                            <span>{getAccountCategoriesCount(account.id)} categorías configuradas</span>
                          </div>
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
          {/* Stats for Banks */}
          <div className="grid gap-4 md:grid-cols-3 mb-6">
            <div className="stat-card border-secondary/20 bg-secondary/5">
              <div className="flex items-center gap-3">
                <Building2 className="h-8 w-8 text-secondary" />
                <div>
                  <p className="text-2xl font-bold">{banks.length}</p>
                  <p className="text-sm text-muted-foreground">Bancos Registrados</p>
                </div>
              </div>
            </div>
            <div className="stat-card border-primary/20 bg-primary/5">
              <div className="flex items-center gap-3">
                <CreditCard className="h-8 w-8 text-primary" />
                <div>
                  <p className="text-2xl font-bold">{accounts.length}</p>
                  <p className="text-sm text-muted-foreground">Cuentas Totales</p>
                </div>
              </div>
            </div>
            <div className="stat-card border-success/20 bg-success/5">
              <div className="flex items-center gap-3">
                <TrendingUp className="h-8 w-8 text-success" />
                <div>
                  <p className="text-2xl font-bold">{accounts.filter(a => a.is_active).length}</p>
                  <p className="text-sm text-muted-foreground">Cuentas Activas</p>
                </div>
              </div>
            </div>
          </div>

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
                const canDelete = accountCount === 0;
                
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
                            <DropdownMenuItem onClick={() => openEditBank(bank)}>
                              <Edit className="h-4 w-4 mr-2" />
                              Editar
                            </DropdownMenuItem>
                            {isAdmin && canDelete && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem 
                                  className="text-destructive"
                                  onClick={() => setDeleteBankId(bank.id)}
                                >
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  Eliminar
                                </DropdownMenuItem>
                              </>
                            )}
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
