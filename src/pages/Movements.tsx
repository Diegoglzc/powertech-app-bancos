import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  Plus, 
  Filter, 
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Calendar,
  AlertCircle,
  Trash2,
  Pencil,
  X
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { toast } from 'sonner';
import { useCategories } from '@/hooks/useCategories';
import { useContacts, useCreateContact } from '@/hooks/useContacts';
import { useClients } from '@/hooks/useClients';
import { ClientFormDialog } from '@/components/clients/ClientFormDialog';
import { useBankAccounts } from '@/hooks/useBankAccounts';
import { useMovements, useCreateMovement, useCreateTransfer, useDeleteMovement, type MovementWithRelations } from '@/hooks/useMovements';
import { EditMovementDialog } from '@/components/movements/EditMovementDialog';
import { useCreatePayrollMovements } from '@/hooks/useCreatePayrollMovements';
import { useCollaborators } from '@/hooks/useCollaborators';
import { useAllAccountAllowedCategories } from '@/hooks/useAccountCategories';
import { PayrollBreakdownPanel, PayrollItem, PayrollType, PaymentScheme } from '@/components/movements/PayrollBreakdownPanel';
import { buildMovementDescription } from '@/lib/movementDescription';
import { ContactDropdownWithFilter } from '@/components/contacts/ContactDropdownWithFilter';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type MovementType = 'income' | 'expense' | 'transfer';
type TransferType = 'same_currency' | 'buy_currency' | 'sell_currency';

const typeConfig = {
  income: { icon: ArrowDownLeft, label: 'Ingreso', badgeClass: 'badge-income' },
  expense: { icon: ArrowUpRight, label: 'Egreso', badgeClass: 'badge-expense' },
  transfer: { icon: ArrowLeftRight, label: 'Traspaso', badgeClass: 'badge-transfer' },
};

const TRAVEL_EXPENSE_CONCEPTS = [
  'Alimentación Personal',
  'Casetas',
  'Gasolina (GV)',
  'Hospedaje',
  'Retiro de efectivo',
  'Transportación',
  'Varios (GV)',
  'No deducibles (GV)',
];

const formatCurrency = (amount: number, currency: string) => {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: currency,
  }).format(amount);
};

export default function Movements() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [filterType, setFilterType] = useState<string>('all');
  // La carga de extractos enlaza aquí con la cuenta y el periodo ya filtrados.
  const [searchParams] = useSearchParams();
  const [filterAccount, setFilterAccount] = useState<string>(searchParams.get('cuenta') || 'all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterStartDate, setFilterStartDate] = useState<string>(searchParams.get('desde') || '');
  const [filterEndDate, setFilterEndDate] = useState<string>(searchParams.get('hasta') || '');
  const [filterContactId, setFilterContactId] = useState<string>('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [movementToDelete, setMovementToDelete] = useState<string | null>(null);
  const [movementToEdit, setMovementToEdit] = useState<MovementWithRelations | null>(null);
  
  // Fetch real data from Supabase
  const { data: categories = [] } = useCategories();
  const { data: contacts = [] } = useContacts();
  const { clients } = useClients();
  const { data: accounts = [], isLoading: accountsLoading } = useBankAccounts();
  const { data: allAccountCategories = [] } = useAllAccountAllowedCategories();
  const { data: movements = [], isLoading: movementsLoading } = useMovements({
    accountId: filterAccount,
    type: filterType,
    startDate: filterStartDate || undefined,
    endDate: filterEndDate || undefined,
  });
  
  const createMovement = useCreateMovement();
  const createTransfer = useCreateTransfer();
  const deleteMovement = useDeleteMovement();
  const createPayrollMovements = useCreatePayrollMovements();
  const createContact = useCreateContact();
  
  // New contact inline form state (for suppliers)
  const [isNewContactDialogOpen, setIsNewContactDialogOpen] = useState(false);
  const [newContactForm, setNewContactForm] = useState({
    name: '',
    rfc: '',
    email: '',
    phone: '',
  });
  
  // Client form dialog state (unified form for clients)
  const [isClientFormOpen, setIsClientFormOpen] = useState(false);
  
  // Form state
  const [formData, setFormData] = useState({
    accountId: '',
    date: new Date().toISOString().split('T')[0],
    type: 'expense' as MovementType,
    categoryId: '',
    amount: '',
    description: '',
    reference: '',
    contactId: '', // For suppliers (expense)
    clientId: '', // For clients (income)
    // Transfer fields
    transferType: 'same_currency' as TransferType,
    destinationAccountId: '',
    exchangeRate: '',
  });

  // Payroll breakdown state
  const [isPayrollBreakdown, setIsPayrollBreakdown] = useState(false);
  const [payrollType, setPayrollType] = useState<PayrollType>('nomina');
  const [payrollItems, setPayrollItems] = useState<PayrollItem[]>([]);
  const [paymentSchemeFilter, setPaymentSchemeFilter] = useState<PaymentScheme | null>(null);
  const [branchFilter, setBranchFilter] = useState<string | null>(null);

  // Collaborator and travel expense state
  const [selectedCollaboratorId, setSelectedCollaboratorId] = useState('');
  const [travelExpenseConcept, setTravelExpenseConcept] = useState('');

  const activeAccounts = accounts.filter(a => a.is_active);

  const filteredMovements = movements.filter(m => {
    // Filter by category
    if (filterCategory !== 'all' && m.category_id !== filterCategory) {
      return false;
    }
    // Filter by contact
    if (filterContactId && m.contact_id !== filterContactId) {
      return false;
    }
    return true;
  });

  // Filter categories by type, active status, and account's allowed categories
  const filteredCategories = useMemo(() => {
    const baseFiltered = categories.filter(c => c.type === formData.type && c.is_active);
    
    // If an account is selected and has configured categories, filter by those
    if (formData.accountId) {
      const accountCategoryIds = allAccountCategories
        .filter(ac => ac.account_id === formData.accountId)
        .map(ac => ac.category_id);
      
      // If no categories configured for this account, show all
      if (accountCategoryIds.length === 0) {
        return baseFiltered;
      }
      
      // Filter to only allowed categories
      return baseFiltered.filter(c => accountCategoryIds.includes(c.id));
    }
    
    return baseFiltered;
  }, [categories, formData.type, formData.accountId, allAccountCategories]);

  // Get selected category to check input_mode
  const selectedCategory = useMemo(() => 
    categories.find(c => c.id === formData.categoryId),
    [categories, formData.categoryId]
  );

  // Check if category requires reference or description
  const requiresReference = selectedCategory?.input_mode === 'reference';

  // Check if category is "Pago de Nómina"
  const isPayrollCategory = selectedCategory?.name?.toLowerCase() === 'pago de nómina';
  const showPayrollCheckbox = isPayrollCategory && formData.amount && parseFloat(formData.amount) > 0;

  // Check if category is "Caja Chica", "Pago de Viáticos", or "Pago de Préstamo"
  const isPettyCashCategory = selectedCategory?.name?.toLowerCase() === 'caja chica';
  const isTravelExpenseCategory = selectedCategory?.name?.toLowerCase() === 'pago de viáticos';
  const isLoanPaymentCategory = selectedCategory?.name?.toLowerCase() === 'pago de préstamo';
  const showCollaboratorSelect = isPettyCashCategory || isTravelExpenseCategory || isLoanPaymentCategory;

  // Fetch collaborators based on category type
  // For loan payments, fetch all active collaborators (no specific filter)
  const { data: collaborators = [] } = useCollaborators({
    petty_cash: isPettyCashCategory ? true : undefined,
    travel_expenses: isTravelExpenseCategory ? true : undefined,
  });
  
  // For loan payments, use all active collaborators
  const { data: allCollaborators = [] } = useCollaborators({});
  const displayCollaborators = isLoanPaymentCategory ? allCollaborators : collaborators;

  // Get selected collaborator
  const selectedCollaborator = useMemo(() => {
    const allColabs = isLoanPaymentCategory ? allCollaborators : collaborators;
    return allColabs.find(c => c.id === selectedCollaboratorId);
  }, [collaborators, allCollaborators, selectedCollaboratorId, isLoanPaymentCategory]);

  // Filter contacts by type (suppliers for expense) or clients for income
  const filteredSuppliers = useMemo(() => {
    return contacts.filter(c => c.type === 'supplier' && c.is_active);
  }, [contacts]);

  // Get selected contact (supplier) or client
  const selectedSupplier = useMemo(() => 
    contacts.find(c => c.id === formData.contactId),
    [contacts, formData.contactId]
  );

  const selectedClient = useMemo(() => 
    clients.find(c => c.id === formData.clientId),
    [clients, formData.clientId]
  );

  // For backward compatibility, get the selected entity name
  const selectedEntityName = useMemo(() => {
    if (formData.type === 'income') {
      return selectedClient?.name;
    }
    return selectedSupplier?.name;
  }, [formData.type, selectedClient, selectedSupplier]);

  // Generate automatic description for reference mode
  const generatedDescription = useMemo(() => {
    if (!requiresReference || !selectedCategory) return '';

    return buildMovementDescription({
      categoryName: selectedCategory.name,
      inputMode: selectedCategory.input_mode,
      entityName: selectedEntityName,
      reference: formData.reference,
    });
  }, [requiresReference, selectedCategory, selectedEntityName, formData.reference]);

  // Get selected account info
  const selectedAccount = activeAccounts.find(a => a.id === formData.accountId);
  const destinationAccount = activeAccounts.find(a => a.id === formData.destinationAccountId);

  // Filter destination accounts based on transfer type
  const getAvailableDestinationAccounts = () => {
    if (!selectedAccount) return [];
    
    return activeAccounts.filter(a => {
      if (a.id === formData.accountId) return false;
      
      switch (formData.transferType) {
        case 'same_currency':
          return a.currency === selectedAccount.currency;
        case 'buy_currency':
          return selectedAccount.currency === 'MXN' && a.currency === 'USD';
        case 'sell_currency':
          return selectedAccount.currency === 'USD' && a.currency === 'MXN';
        default:
          return false;
      }
    });
  };

  // Calculate amounts for transfers
  const calculateTransferAmounts = () => {
    const amount = parseFloat(formData.amount) || 0;
    const rate = parseFloat(formData.exchangeRate) || 0;
    
    switch (formData.transferType) {
      case 'same_currency':
        return { sourceAmount: amount, destinationAmount: amount };
      case 'buy_currency':
        return { sourceAmount: amount * rate, destinationAmount: amount };
      case 'sell_currency':
        return { sourceAmount: amount, destinationAmount: amount * rate };
      default:
        return { sourceAmount: amount, destinationAmount: amount };
    }
  };

  // Check if transfer type is valid for selected account
  const isTransferTypeValid = (type: TransferType) => {
    if (!selectedAccount) return true;
    
    switch (type) {
      case 'same_currency':
        return true;
      case 'buy_currency':
        return selectedAccount.currency === 'MXN';
      case 'sell_currency':
        return selectedAccount.currency === 'USD';
      default:
        return false;
    }
  };

  const resetForm = () => {
    setFormData({
      accountId: '',
      date: new Date().toISOString().split('T')[0],
      type: 'expense',
      categoryId: '',
      amount: '',
      description: '',
      reference: '',
      contactId: '',
      clientId: '',
      transferType: 'same_currency',
      destinationAccountId: '',
      exchangeRate: '',
    });
    setIsPayrollBreakdown(false);
    setPayrollType('nomina');
    setPayrollItems([]);
    setPaymentSchemeFilter(null);
    setBranchFilter(null);
    setIsNewContactDialogOpen(false);
    setNewContactForm({ name: '', rfc: '', email: '', phone: '' });
    setSelectedCollaboratorId('');
    setTravelExpenseConcept('');
  };

  // Generate description for collaborator-based movements
  const generateCollaboratorDescription = () => {
    if (!selectedCategory || !selectedCollaborator) return '';
    
    if (isPettyCashCategory) {
      // Caja chica: "[Tipo Movimiento] - [Sucursal] - [Colaborador]"
      return `${selectedCategory.name} - ${selectedCollaborator.branches?.name || ''} - ${selectedCollaborator.name}`;
    } else if (isTravelExpenseCategory && travelExpenseConcept) {
      // Viáticos: "[Tipo Movimiento] - [Colaborador] - [Concepto]"
      return `${selectedCategory.name} - ${selectedCollaborator.name} - ${travelExpenseConcept}`;
    } else if (isLoanPaymentCategory) {
      // Pago de Préstamo: "[Categoría] - [Colaborador]"
      return `${selectedCategory.name} - ${selectedCollaborator.name}`;
    }
    return '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.accountId || !formData.amount) {
      toast.error('Por favor completa los campos requeridos');
      return;
    }
    
    if (formData.type === 'transfer') {
      if (!formData.destinationAccountId) {
        toast.error('Por favor selecciona la cuenta destino');
        return;
      }
      
      const { sourceAmount, destinationAmount } = calculateTransferAmounts();
      
      // Generate automatic descriptions based on transfer type
      const sourceAccount = activeAccounts.find(a => a.id === formData.accountId);
      const destAccount = activeAccounts.find(a => a.id === formData.destinationAccountId);
      const sourceAlias = sourceAccount?.account_alias?.toUpperCase() || 'ORIGEN';
      const destAlias = destAccount?.account_alias?.toUpperCase() || 'DESTINO';
      
      let sourceDescription = '';
      let destinationDescription = '';
      
      if (formData.transferType === 'buy_currency') {
        // Compra de divisas: Sale MXN, entra USD
        const tc = parseFloat(formData.exchangeRate) || 0;
        sourceDescription = `COMPRA DE DIVISA - USD ${destinationAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} @ T.C. ${tc.toFixed(4)} - DE ${sourceAlias} A ${destAlias}`;
        destinationDescription = `COMPRA DE DIVISA - USD ${destinationAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} @ T.C. ${tc.toFixed(4)} - DE ${sourceAlias} A ${destAlias}`;
      } else if (formData.transferType === 'sell_currency') {
        // Venta de divisas: Sale USD, entra MXN
        const tc = parseFloat(formData.exchangeRate) || 0;
        sourceDescription = `VENTA DE DIVISA - USD ${sourceAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} @ T.C. ${tc.toFixed(4)} - DE ${sourceAlias} A ${destAlias}`;
        destinationDescription = `VENTA DE DIVISA - USD ${sourceAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} @ T.C. ${tc.toFixed(4)} - DE ${sourceAlias} A ${destAlias}`;
      } else {
        // Traspaso entre cuentas de la misma moneda
        sourceDescription = `TRASPASO DE ${sourceAlias} A ${destAlias}`;
        destinationDescription = `TRASPASO DE ${sourceAlias} A ${destAlias}`;
      }
      
      createTransfer.mutate({
        sourceAccountId: formData.accountId,
        destinationAccountId: formData.destinationAccountId,
        sourceAmount,
        destinationAmount,
        date: formData.date,
        sourceDescription,
        destinationDescription,
        reference: formData.reference || undefined,
      }, {
        onSuccess: () => {
          setIsDialogOpen(false);
          resetForm();
        }
      });
    } else {
      if (!formData.categoryId) {
        toast.error('Por favor selecciona una categoría');
        return;
      }

      // Handle payroll breakdown
      if (isPayrollBreakdown && isPayrollCategory) {
        const totalBreakdown = payrollItems.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
        const originalAmount = parseFloat(formData.amount);
        
        if (Math.abs(totalBreakdown - originalAmount) > 0.01) {
          toast.error('El total desglosado debe ser igual al monto original');
          return;
        }
        
        if (payrollItems.length === 0) {
          toast.error('Debes agregar al menos un empleado al desglose');
          return;
        }
        
        const hasInvalidItems = payrollItems.some(item => !item.employeeName.trim() || parseFloat(item.amount) <= 0);
        if (hasInvalidItems) {
          toast.error('Todos los empleados deben tener nombre y monto válido');
          return;
        }

        createPayrollMovements.mutate({
          accountId: formData.accountId,
          date: formData.date,
          categoryId: formData.categoryId,
          categoryName: selectedCategory?.name || 'Pago de Nómina',
          payrollType,
          items: payrollItems,
          contactId: formData.contactId || null,
        }, {
          onSuccess: () => {
            setIsDialogOpen(false);
            resetForm();
          }
        });
      } else {
        // Handle collaborator-based movements (Caja Chica / Viáticos)
        if (showCollaboratorSelect) {
          if (!selectedCollaboratorId) {
            toast.error('Por favor selecciona un colaborador');
            return;
          }
          if (isTravelExpenseCategory && !travelExpenseConcept) {
            toast.error('Por favor selecciona un concepto de viático');
            return;
          }
        }

        // Normal movement
        let finalDescription: string;
        
        if (showCollaboratorSelect && selectedCollaborator) {
          finalDescription = generateCollaboratorDescription();
        } else if (requiresReference) {
          finalDescription = generatedDescription;
        } else {
          finalDescription = buildMovementDescription({
            categoryName: selectedCategory?.name,
            inputMode: 'description',
            description: formData.description,
          });
        }
        
        createMovement.mutate({
          account_id: formData.accountId,
          movement_date: formData.date,
          type: formData.type,
          category_id: formData.categoryId,
          amount: parseFloat(formData.amount),
          description: finalDescription,
          reference: formData.reference || null,
          contact_id: formData.type === 'expense' ? (formData.contactId || null) : null,
          client_id: formData.type === 'income' ? (formData.clientId || null) : null,
        } as any, {
          onSuccess: () => {
            setIsDialogOpen(false);
            resetForm();
          }
        });
      }
    }
  };

  const handleDeleteClick = (movementId: string) => {
    setMovementToDelete(movementId);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (movementToDelete) {
      deleteMovement.mutate(movementToDelete, {
        onSuccess: () => {
          setDeleteDialogOpen(false);
          setMovementToDelete(null);
        }
      });
    }
  };

  const isLoading = movementsLoading || accountsLoading;

  return (
    <MainLayout title="Movimientos Bancarios" subtitle="Registro y control de transacciones">
      {/* Toolbar */}
      <div className="flex flex-col gap-4 mb-6">
        {/* Contact filter and main filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <ContactDropdownWithFilter
              contacts={contacts.filter(c => c.is_active)}
              value={filterContactId}
              onChange={setFilterContactId}
              placeholder="Filtrar por cliente/proveedor..."
            />
          </div>
          
          <div className="flex gap-2 flex-wrap">
            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger className="w-[140px]">
                <Filter className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="income">Ingresos</SelectItem>
                <SelectItem value="expense">Egresos</SelectItem>
              </SelectContent>
            </Select>

            <Select value={filterAccount} onValueChange={setFilterAccount}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Cuenta" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las cuentas</SelectItem>
                {activeAccounts.map(account => (
                  <SelectItem key={account.id} value={account.id}>
                    {account.account_alias}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select 
              value={filterCategory} 
              onValueChange={setFilterCategory}
            >
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Categoría" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las categorías</SelectItem>
                {categories
                  .filter(c => c.is_active && (filterType === 'all' || c.type === filterType))
                  .map(category => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Date filters row */}
        <div className="flex flex-col sm:flex-row gap-4 items-end">
          <div className="flex gap-2 items-center">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            <div className="flex gap-2 items-center">
              <Input
                type="date"
                placeholder="Desde"
                value={filterStartDate}
                onChange={(e) => setFilterStartDate(e.target.value)}
                className="w-[150px] input-focus"
              />
              <span className="text-muted-foreground">a</span>
              <Input
                type="date"
                placeholder="Hasta"
                value={filterEndDate}
                onChange={(e) => setFilterEndDate(e.target.value)}
                className="w-[150px] input-focus"
              />
            </div>
          </div>
          
          <div className="flex gap-2 ml-auto">
            {(filterType !== 'all' || filterAccount !== 'all' || filterCategory !== 'all' || filterContactId || filterStartDate || filterEndDate) && (
              <Button 
                variant="ghost" 
                size="sm"
                onClick={() => {
                  setFilterType('all');
                  setFilterAccount('all');
                  setFilterCategory('all');
                  setFilterContactId('');
                  setFilterStartDate('');
                  setFilterEndDate('');
                }}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4 mr-1" />
                Limpiar filtros
              </Button>
            )}

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                <Plus className="h-4 w-4 mr-2" />
                Nuevo Movimiento
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Registrar Nuevo Movimiento</DialogTitle>
                <DialogDescription>
                  Complete los datos del movimiento bancario
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit}>
                <div className="grid gap-4 py-4">
                  {/* Row 1: Account & Date */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="account">Cuenta *</Label>
                      <Select 
                        value={formData.accountId} 
                        onValueChange={(v) => setFormData({...formData, accountId: v})}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar cuenta" />
                        </SelectTrigger>
                        <SelectContent>
                          {activeAccounts.map(account => (
                            <SelectItem key={account.id} value={account.id}>
                              {account.account_alias} ({account.currency})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="date">Fecha *</Label>
                      <Input
                        id="date"
                        type="date"
                        value={formData.date}
                        onChange={(e) => setFormData({...formData, date: e.target.value})}
                        className="input-focus"
                      />
                    </div>
                  </div>

                  {/* Row 2: Type */}
                  <div className="space-y-2">
                    <Label>Tipo de Movimiento *</Label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['income', 'expense', 'transfer'] as MovementType[]).map(type => {
                        const config = typeConfig[type];
                        const Icon = config.icon;
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => setFormData({...formData, type, categoryId: '', contactId: '', transferType: 'same_currency', destinationAccountId: '', exchangeRate: ''})}
                            className={cn(
                              'flex items-center justify-center gap-2 rounded-lg border-2 p-3 transition-all',
                              formData.type === type 
                                ? 'border-primary bg-primary/5' 
                                : 'border-border hover:border-muted-foreground/30'
                            )}
                          >
                            <Icon className={cn('h-4 w-4', 
                              type === 'income' && 'text-success',
                              type === 'expense' && 'text-destructive',
                              type === 'transfer' && 'text-secondary'
                            )} />
                            <span className="text-sm font-medium">{config.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Transfer Type Selection (only for transfers) */}
                  {formData.type === 'transfer' && (
                    <div className="space-y-2">
                      <Label>Tipo de Traspaso *</Label>
                      <div className="grid grid-cols-3 gap-2">
                        {([
                          { value: 'same_currency', label: 'Entre Cuentas', desc: 'Misma moneda' },
                          { value: 'buy_currency', label: 'Compra Divisas', desc: 'MXN → USD' },
                          { value: 'sell_currency', label: 'Venta Divisas', desc: 'USD → MXN' },
                        ] as const).map(option => (
                          <button
                            key={option.value}
                            type="button"
                            disabled={!isTransferTypeValid(option.value)}
                            onClick={() => setFormData({...formData, transferType: option.value, destinationAccountId: '', exchangeRate: ''})}
                            className={cn(
                              'flex flex-col items-center justify-center gap-1 rounded-lg border-2 p-3 transition-all',
                              formData.transferType === option.value 
                                ? 'border-secondary bg-secondary/10' 
                                : 'border-border hover:border-muted-foreground/30',
                              !isTransferTypeValid(option.value) && 'opacity-40 cursor-not-allowed'
                            )}
                          >
                            <span className="text-sm font-medium">{option.label}</span>
                            <span className="text-xs text-muted-foreground">{option.desc}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Destination Account (only for transfers) */}
                  {formData.type === 'transfer' && (
                    <div className="space-y-2">
                      <Label htmlFor="destinationAccount">Cuenta Destino *</Label>
                      <Select 
                        value={formData.destinationAccountId} 
                        onValueChange={(v) => setFormData({...formData, destinationAccountId: v})}
                        disabled={!formData.accountId}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={formData.accountId ? "Seleccionar cuenta destino" : "Primero selecciona cuenta origen"} />
                        </SelectTrigger>
                        <SelectContent>
                          {getAvailableDestinationAccounts().map(account => (
                            <SelectItem key={account.id} value={account.id}>
                              {account.account_alias} ({account.currency})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {/* Exchange Rate (only for currency transfers) */}
                  {formData.type === 'transfer' && (formData.transferType === 'buy_currency' || formData.transferType === 'sell_currency') && (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="exchangeRate">Tipo de Cambio (MXN/USD) *</Label>
                        <Input
                          id="exchangeRate"
                          type="number"
                          step="0.0000000001"
                          min="0"
                          placeholder="Ej: 17.9472806667"
                          value={formData.exchangeRate}
                          onChange={(e) => setFormData({...formData, exchangeRate: e.target.value})}
                          className="input-focus"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Resumen del Traspaso</Label>
                        <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
                          {formData.amount && formData.exchangeRate ? (
                            <>
                              {formData.transferType === 'buy_currency' ? (
                                <div className="space-y-1">
                                  <p><span className="text-destructive font-medium">Sale:</span> {formatCurrency(parseFloat(formData.amount) * parseFloat(formData.exchangeRate), 'MXN')}</p>
                                  <p><span className="text-success font-medium">Entra:</span> {formatCurrency(parseFloat(formData.amount), 'USD')}</p>
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <p><span className="text-destructive font-medium">Sale:</span> {formatCurrency(parseFloat(formData.amount), 'USD')}</p>
                                  <p><span className="text-success font-medium">Entra:</span> {formatCurrency(parseFloat(formData.amount) * parseFloat(formData.exchangeRate), 'MXN')}</p>
                                </div>
                              )}
                            </>
                          ) : (
                            <p className="text-muted-foreground">Ingresa monto y T.C.</p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Row 3: Category & Amount */}
                  <div className="grid grid-cols-2 gap-4">
                    {formData.type !== 'transfer' && (
                      <div className="space-y-2">
                        <Label htmlFor="category">Categoría *</Label>
                        <Select 
                          value={formData.categoryId} 
                          onValueChange={(v) => {
                            setFormData({...formData, categoryId: v});
                            // Reset payroll breakdown when category changes
                            setIsPayrollBreakdown(false);
                            setPayrollItems([]);
                            setPayrollType('nomina');
                            // Reset collaborator state when category changes
                            setSelectedCollaboratorId('');
                            setTravelExpenseConcept('');
                          }}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Seleccionar categoría" />
                          </SelectTrigger>
                          <SelectContent>
                            {filteredCategories.map(cat => (
                              <SelectItem key={cat.id} value={cat.id}>
                                {cat.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div className={cn("space-y-2", formData.type === 'transfer' && "col-span-2")}>
                      <Label htmlFor="amount">
                        {formData.type === 'transfer' 
                          ? formData.transferType === 'buy_currency' 
                            ? 'Monto en USD a comprar *' 
                            : formData.transferType === 'sell_currency'
                              ? 'Monto en USD a vender *'
                              : 'Monto a traspasar *'
                          : 'Monto *'}
                      </Label>
                      <Input
                        id="amount"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={formData.amount}
                        onChange={(e) => setFormData({...formData, amount: e.target.value})}
                        className="input-focus"
                      />
                    </div>
                  </div>

                  {/* Payroll Breakdown Checkbox - Only for "Pago de Nómina" category */}
                  {showPayrollCheckbox && (
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="payrollBreakdown"
                        checked={isPayrollBreakdown}
                        onCheckedChange={(checked) => {
                          setIsPayrollBreakdown(checked === true);
                          if (!checked) {
                            setPayrollItems([]);
                            setPayrollType('nomina');
                            setPaymentSchemeFilter(null);
                          }
                        }}
                      />
                      <Label
                        htmlFor="payrollBreakdown"
                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                      >
                        Desglosar por empleado
                      </Label>
                    </div>
                  )}

                  {/* Payroll Breakdown Panel */}
                  {showPayrollCheckbox && isPayrollBreakdown && selectedAccount && (
                    <PayrollBreakdownPanel
                      totalAmount={parseFloat(formData.amount) || 0}
                      currency={selectedAccount.currency}
                      payrollType={payrollType}
                      items={payrollItems}
                      paymentSchemeFilter={paymentSchemeFilter}
                      branchFilter={branchFilter}
                      onPayrollTypeChange={setPayrollType}
                      onItemsChange={setPayrollItems}
                      onPaymentSchemeFilterChange={setPaymentSchemeFilter}
                      onBranchFilterChange={setBranchFilter}
                    />
                  )}

                  {/* Collaborator Selection - For Caja Chica and Viáticos */}
                  {formData.type !== 'transfer' && showCollaboratorSelect && (
                    <div className="space-y-4 rounded-lg border border-border bg-muted/20 p-4">
                      <div className="space-y-2">
                        <Label htmlFor="collaborator">Colaborador *</Label>
                        <Select 
                          value={selectedCollaboratorId} 
                          onValueChange={(v) => setSelectedCollaboratorId(v)}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Seleccionar colaborador" />
                          </SelectTrigger>
                          <SelectContent>
                            {displayCollaborators.length === 0 ? (
                              <SelectItem value="__empty__" disabled>
                                {isLoanPaymentCategory ? 'No hay colaboradores' : 'No hay colaboradores con este permiso'}
                              </SelectItem>
                            ) : (
                              displayCollaborators.map(collab => (
                                <SelectItem key={collab.id} value={collab.id}>
                                  {collab.name} ({collab.branches?.name || '-'})
                                </SelectItem>
                              ))
                            )}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Travel Expense Concept - Only for Viáticos */}
                      {isTravelExpenseCategory && (
                        <div className="space-y-2">
                          <Label htmlFor="travelConcept">Concepto de Viático *</Label>
                          <Select 
                            value={travelExpenseConcept} 
                            onValueChange={(v) => setTravelExpenseConcept(v)}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Seleccionar concepto" />
                            </SelectTrigger>
                            <SelectContent>
                              {TRAVEL_EXPENSE_CONCEPTS.map(concept => (
                                <SelectItem key={concept} value={concept}>
                                  {concept}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      {/* Preview generated description */}
                      {selectedCollaborator && (isPettyCashCategory || (isTravelExpenseCategory && travelExpenseConcept) || isLoanPaymentCategory) && (
                        <div className="space-y-2">
                          <Label className="flex items-center gap-2">
                            <AlertCircle className="h-4 w-4 text-muted-foreground" />
                            Descripción (generada automáticamente)
                          </Label>
                          <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
                            {generateCollaboratorDescription()}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {formData.type !== 'transfer' && !showCollaboratorSelect && !isPayrollCategory && (
                    <div className="space-y-2">
                      <Label htmlFor="contact">
                        {formData.type === 'income' ? 'Cliente' : 'Proveedor'}
                        {requiresReference ? ' *' : ''}
                      </Label>
                      {formData.type === 'income' ? (
                        <>
                          <ContactDropdownWithFilter
                            contacts={clients.map(c => ({ id: c.id, name: c.name, type: 'client' as const, is_active: c.is_active, rfc: c.rfc }))}
                            value={formData.clientId}
                            onChange={(v) => setFormData({...formData, clientId: v})}
                            placeholder={`Seleccionar cliente${requiresReference ? '' : ' (opcional)'}`}
                            onAddNew={() => setIsClientFormOpen(true)}
                            addNewLabel="+ Registrar nuevo cliente"
                          />
                          <ClientFormDialog
                            open={isClientFormOpen}
                            onOpenChange={setIsClientFormOpen}
                            onClientCreated={(clientId) => {
                              setFormData(prev => ({...prev, clientId: clientId}));
                            }}
                          />
                        </>
                      ) : (
                        <>
                          <ContactDropdownWithFilter
                            contacts={filteredSuppliers}
                            value={formData.contactId}
                            onChange={(v) => setFormData({...formData, contactId: v})}
                            placeholder={`Seleccionar proveedor${requiresReference ? '' : ' (opcional)'}`}
                            onAddNew={() => setIsNewContactDialogOpen(true)}
                            addNewLabel="+ Registrar nuevo proveedor"
                          />
                        </>
                      )}
                      
                      {/* Inline New Supplier Dialog (simple form for suppliers) */}
                      <Dialog open={isNewContactDialogOpen} onOpenChange={setIsNewContactDialogOpen}>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Crear Nuevo Proveedor</DialogTitle>
                            <DialogDescription>
                              Agrega un nuevo proveedor rápidamente
                            </DialogDescription>
                          </DialogHeader>
                          <div className="space-y-4 py-4">
                            <div className="space-y-2">
                              <Label>Nombre / Razón Social *</Label>
                              <Input
                                placeholder="Nombre..."
                                value={newContactForm.name}
                                onChange={(e) => setNewContactForm({...newContactForm, name: e.target.value})}
                                className="input-focus"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>RFC</Label>
                              <Input
                                placeholder="RFC..."
                                value={newContactForm.rfc}
                                onChange={(e) => setNewContactForm({...newContactForm, rfc: e.target.value.toUpperCase()})}
                                className="input-focus"
                                maxLength={13}
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                              <div className="space-y-2">
                                <Label>Email</Label>
                                <Input
                                  type="email"
                                  placeholder="correo@ejemplo.com"
                                  value={newContactForm.email}
                                  onChange={(e) => setNewContactForm({...newContactForm, email: e.target.value})}
                                  className="input-focus"
                                />
                              </div>
                              <div className="space-y-2">
                                <Label>Teléfono</Label>
                                <Input
                                  placeholder="00 0000 0000"
                                  value={newContactForm.phone}
                                  onChange={(e) => setNewContactForm({...newContactForm, phone: e.target.value})}
                                  className="input-focus"
                                />
                              </div>
                            </div>
                          </div>
                          <DialogFooter>
                            <Button 
                              type="button" 
                              variant="outline" 
                              onClick={() => {
                                setIsNewContactDialogOpen(false);
                                setNewContactForm({ name: '', rfc: '', email: '', phone: '' });
                              }}
                            >
                              Cancelar
                            </Button>
                            <Button 
                              type="button"
                              className="bg-primary text-primary-foreground hover:bg-primary/90"
                              disabled={createContact.isPending || !newContactForm.name.trim()}
                              onClick={() => {
                                if (!newContactForm.name.trim()) {
                                  toast.error('El nombre es requerido');
                                  return;
                                }
                                createContact.mutate({
                                  name: newContactForm.name,
                                  type: 'supplier',
                                  rfc: newContactForm.rfc || null,
                                  email: newContactForm.email || null,
                                  phone: newContactForm.phone || null,
                                }, {
                                  onSuccess: (createdContact) => {
                                    if (createdContact) {
                                      setFormData(prev => ({...prev, contactId: createdContact.id}));
                                    }
                                    setIsNewContactDialogOpen(false);
                                    setNewContactForm({ name: '', rfc: '', email: '', phone: '' });
                                  }
                                });
                              }}
                            >
                              {createContact.isPending ? 'Guardando...' : 'Guardar'}
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    </div>
                  )}

                  {/* Row 5: Description or Reference based on category input_mode - Hide for collaborator-based movements */}
                  {formData.type !== 'transfer' && !showCollaboratorSelect && (
                    <>
                      {requiresReference ? (
                        <>
                          <div className="space-y-2">
                            <Label htmlFor="reference">Referencia *</Label>
                            <Input
                              id="reference"
                              placeholder="Número de referencia, SPEI, factura, etc."
                              value={formData.reference}
                              onChange={(e) => setFormData({...formData, reference: e.target.value})}
                              className="input-focus"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label className="flex items-center gap-2">
                              <AlertCircle className="h-4 w-4 text-muted-foreground" />
                              Descripción (generada automáticamente)
                            </Label>
                            <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
                              {generatedDescription || 'Selecciona categoría, contacto y referencia...'}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="space-y-2">
                          <Label htmlFor="description">Descripción *</Label>
                          <Textarea
                            id="description"
                            placeholder="Descripción del movimiento..."
                            value={formData.description}
                            onChange={(e) => setFormData({...formData, description: e.target.value})}
                            className="input-focus resize-none"
                            rows={2}
                          />
                        </div>
                      )}
                    </>
                  )}

                  {/* Description preview for transfers */}
                  {formData.type === 'transfer' && (
                    <div className="space-y-2">
                      <Label>Descripción (auto-generada)</Label>
                      <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
                        {formData.accountId && formData.destinationAccountId ? (
                          <span className="font-medium text-foreground">
                            {(() => {
                              const sourceAlias = activeAccounts.find(a => a.id === formData.accountId)?.account_alias?.toUpperCase() || 'ORIGEN';
                              const destAlias = activeAccounts.find(a => a.id === formData.destinationAccountId)?.account_alias?.toUpperCase() || 'DESTINO';
                              const tc = parseFloat(formData.exchangeRate) || 0;
                              const amount = parseFloat(formData.amount) || 0;
                              
                              if (formData.transferType === 'buy_currency' && tc > 0 && amount > 0) {
                                return `COMPRA DE DIVISA - USD ${amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} @ T.C. ${tc.toFixed(4)} - DE ${sourceAlias} A ${destAlias}`;
                              } else if (formData.transferType === 'sell_currency' && tc > 0 && amount > 0) {
                                return `VENTA DE DIVISA - USD ${amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} @ T.C. ${tc.toFixed(4)} - DE ${sourceAlias} A ${destAlias}`;
                              } else if (formData.transferType === 'buy_currency') {
                                return `COMPRA DE DIVISA - DE ${sourceAlias} A ${destAlias}`;
                              } else if (formData.transferType === 'sell_currency') {
                                return `VENTA DE DIVISA - DE ${sourceAlias} A ${destAlias}`;
                              } else {
                                return `TRASPASO DE ${sourceAlias} A ${destAlias}`;
                              }
                            })()}
                          </span>
                        ) : (
                          <span className="text-muted-foreground italic">
                            Selecciona cuenta origen y destino para ver la descripción
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancelar
                  </Button>
                  <Button 
                    type="submit" 
                    className="bg-primary text-primary-foreground hover:bg-primary/90"
                    disabled={createMovement.isPending || createTransfer.isPending || createPayrollMovements.isPending}
                  >
                    {(createMovement.isPending || createTransfer.isPending || createPayrollMovements.isPending) 
                      ? 'Guardando...' 
                      : isPayrollBreakdown 
                        ? `Guardar ${payrollItems.length} Movimientos`
                        : 'Guardar Movimiento'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="w-[100px]">Fecha</TableHead>
                <TableHead>Cuenta</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Categoría</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead>Cliente/Proveedor</TableHead>
                <TableHead className="text-right">Monto</TableHead>
                <TableHead className="w-[96px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredMovements.map((movement) => {
                const config = typeConfig[movement.type as MovementType];
                const Icon = config.icon;
                return (
                  <TableRow key={movement.id} className="table-row-hover">
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        {format(parseISO(movement.movement_date), 'dd/MM/yyyy')}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm">{movement.account?.account_alias}</span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={cn('gap-1', config.badgeClass)}>
                        <Icon className="h-3 w-3" />
                        {config.label}
                      </Badge>
                    </TableCell>
                    <TableCell>{movement.category?.name || '-'}</TableCell>
                    <TableCell>
                      <div>
                        <p className="text-sm">{movement.description || '-'}</p>
                        {movement.reference && (
                          <p className="text-xs text-muted-foreground">Ref: {movement.reference}</p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm text-muted-foreground">
                        {movement.contact?.name || '-'}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className={cn(
                        'font-semibold',
                        movement.type === 'income' && 'text-success',
                        movement.type === 'expense' && 'text-destructive'
                      )}>
                        {movement.type === 'income' ? '+' : '-'}
                        {formatCurrency(Number(movement.amount), movement.account?.currency || 'MXN')}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                          aria-label="Editar movimiento"
                          title="Editar movimiento"
                          onClick={() => setMovementToEdit(movement)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          aria-label="Eliminar movimiento"
                          title="Eliminar movimiento"
                          onClick={() => handleDeleteClick(movement.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        
        {!isLoading && filteredMovements.length === 0 && (
          <div className="p-8 text-center">
            <p className="text-muted-foreground">No se encontraron movimientos</p>
          </div>
        )}
      </div>

      <EditMovementDialog
        key={movementToEdit?.id ?? 'none'}
        movement={movementToEdit}
        onClose={() => setMovementToEdit(null)}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar movimiento?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. El saldo de la cuenta será actualizado automáticamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMovement.isPending ? 'Eliminando...' : 'Eliminar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
}
