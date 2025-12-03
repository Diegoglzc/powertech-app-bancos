import { useState, useMemo } from 'react';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { 
  Plus, 
  Search, 
  Filter, 
  Download,
  Upload,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Calendar,
  AlertCircle
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { mockMovements, mockAccounts } from '@/data/mockData';
import { formatCurrency, formatDateShort, MovementType, Currency, CURRENCIES } from '@/types';
import { toast } from 'sonner';
import { useCategories } from '@/hooks/useCategories';
import { useContacts } from '@/hooks/useContacts';

const typeConfig = {
  income: { icon: ArrowDownLeft, label: 'Ingreso', badgeClass: 'badge-income' },
  expense: { icon: ArrowUpRight, label: 'Egreso', badgeClass: 'badge-expense' },
  transfer: { icon: ArrowLeftRight, label: 'Traspaso', badgeClass: 'badge-transfer' },
};

export default function Movements() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [filterType, setFilterType] = useState<string>('all');
  const [filterAccount, setFilterAccount] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Fetch real data from Supabase
  const { data: categories = [] } = useCategories();
  const { data: contacts = [] } = useContacts();
  
  // Transfer types
  type TransferType = 'same_currency' | 'buy_currency' | 'sell_currency';
  
  // Form state
  const [formData, setFormData] = useState({
    accountId: '',
    date: new Date().toISOString().split('T')[0],
    type: 'expense' as MovementType,
    categoryId: '',
    amount: '',
    description: '',
    reference: '',
    contactId: '',
    // Transfer fields
    transferType: 'same_currency' as TransferType,
    destinationAccountId: '',
    exchangeRate: '',
  });

  const filteredMovements = mockMovements.filter(m => {
    if (filterType !== 'all' && m.type !== filterType) return false;
    if (filterAccount !== 'all' && m.accountId !== filterAccount) return false;
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return (
        m.description.toLowerCase().includes(query) ||
        m.categoryName.toLowerCase().includes(query) ||
        m.reference?.toLowerCase().includes(query) ||
        m.clientName?.toLowerCase().includes(query) ||
        m.supplierName?.toLowerCase().includes(query)
      );
    }
    return true;
  });

  // Filter categories by type and active status
  const filteredCategories = useMemo(() => 
    categories.filter(c => c.type === formData.type && c.is_active),
    [categories, formData.type]
  );

  // Get selected category to check input_mode
  const selectedCategory = useMemo(() => 
    categories.find(c => c.id === formData.categoryId),
    [categories, formData.categoryId]
  );

  // Check if category requires reference or description
  const requiresReference = selectedCategory?.input_mode === 'reference';

  // Filter contacts by type (clients for income, suppliers for expense)
  const filteredContacts = useMemo(() => {
    if (formData.type === 'income') {
      return contacts.filter(c => c.type === 'client' && c.is_active);
    } else if (formData.type === 'expense') {
      return contacts.filter(c => c.type === 'supplier' && c.is_active);
    }
    return [];
  }, [contacts, formData.type]);

  // Get selected contact name
  const selectedContact = useMemo(() => 
    contacts.find(c => c.id === formData.contactId),
    [contacts, formData.contactId]
  );

  // Generate automatic description for reference mode
  const generatedDescription = useMemo(() => {
    if (!requiresReference || !selectedCategory) return '';
    
    const parts = [selectedCategory.name];
    if (selectedContact) {
      parts.push(selectedContact.name);
    }
    if (formData.reference) {
      parts.push(formData.reference);
    }
    return parts.join(' - ');
  }, [requiresReference, selectedCategory, selectedContact, formData.reference]);

  // Get selected account info
  const selectedAccount = mockAccounts.find(a => a.id === formData.accountId);
  const destinationAccount = mockAccounts.find(a => a.id === formData.destinationAccountId);

  // Filter destination accounts based on transfer type
  const getAvailableDestinationAccounts = () => {
    if (!selectedAccount) return [];
    
    return mockAccounts.filter(a => {
      if (!a.isActive || a.id === formData.accountId) return false;
      
      switch (formData.transferType) {
        case 'same_currency':
          return a.currency === selectedAccount.currency;
        case 'buy_currency':
          // Source is MXN, destination is USD
          return selectedAccount.currency === 'MXN' && a.currency === 'USD';
        case 'sell_currency':
          // Source is USD, destination is MXN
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
        // Buying USD: source pays MXN (amount * rate), destination receives USD (amount)
        return { sourceAmount: amount * rate, destinationAmount: amount };
      case 'sell_currency':
        // Selling USD: source pays USD (amount), destination receives MXN (amount * rate)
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (formData.type === 'transfer') {
      const { sourceAmount, destinationAmount } = calculateTransferAmounts();
      const transferLabels = {
        same_currency: 'Traspaso entre cuentas',
        buy_currency: 'Compra de divisas',
        sell_currency: 'Venta de divisas'
      };
      toast.success(`${transferLabels[formData.transferType]} registrado: ${formatCurrency(sourceAmount, selectedAccount?.currency || 'MXN')} → ${formatCurrency(destinationAmount, destinationAccount?.currency || 'USD')}`);
    } else {
      toast.success('Movimiento registrado correctamente');
    }
    
    setIsDialogOpen(false);
    setFormData({
      accountId: '',
      date: new Date().toISOString().split('T')[0],
      type: 'expense',
      categoryId: '',
      amount: '',
      description: '',
      reference: '',
      contactId: '',
      transferType: 'same_currency',
      destinationAccountId: '',
      exchangeRate: '',
    });
  };

  return (
    <MainLayout title="Movimientos Bancarios" subtitle="Registro y control de transacciones">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por descripción, categoría, referencia..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 input-focus"
          />
        </div>
        
        <div className="flex gap-2">
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className="w-[140px]">
              <Filter className="h-4 w-4 mr-2" />
              <SelectValue placeholder="Tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="income">Ingresos</SelectItem>
              <SelectItem value="expense">Egresos</SelectItem>
              <SelectItem value="transfer">Traspasos</SelectItem>
            </SelectContent>
          </Select>

          <Select value={filterAccount} onValueChange={setFilterAccount}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Cuenta" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las cuentas</SelectItem>
              {mockAccounts.map(account => (
                <SelectItem key={account.id} value={account.id}>
                  {account.accountAlias}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          <Button variant="outline" size="icon" title="Importar estado de cuenta">
            <Upload className="h-4 w-4" />
          </Button>
          
          <Button variant="outline" size="icon" title="Exportar">
            <Download className="h-4 w-4" />
          </Button>

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                <Plus className="h-4 w-4 mr-2" />
                Nuevo Movimiento
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[600px]">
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
                          {mockAccounts.filter(a => a.isActive).map(account => (
                            <SelectItem key={account.id} value={account.id}>
                              {account.accountAlias} ({account.currency})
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
                      {selectedAccount && !isTransferTypeValid(formData.transferType) && (
                        <p className="text-xs text-destructive">
                          La cuenta seleccionada no es compatible con este tipo de traspaso
                        </p>
                      )}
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
                              {account.accountAlias} ({account.currency})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {formData.accountId && getAvailableDestinationAccounts().length === 0 && (
                        <p className="text-xs text-destructive">
                          No hay cuentas disponibles para este tipo de traspaso
                        </p>
                      )}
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
                          step="0.0001"
                          min="0"
                          placeholder="Ej: 18.50"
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
                          onValueChange={(v) => setFormData({...formData, categoryId: v})}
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

                  {/* Row 4: Contact (Client/Supplier) */}
                  {formData.type !== 'transfer' && (
                    <div className="space-y-2">
                      <Label htmlFor="contact">
                        {formData.type === 'income' ? 'Cliente' : 'Proveedor'}
                        {requiresReference ? ' *' : ''}
                      </Label>
                      <Select 
                        value={formData.contactId} 
                        onValueChange={(v) => setFormData({...formData, contactId: v})}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={`Seleccionar ${formData.type === 'income' ? 'cliente' : 'proveedor'}${requiresReference ? '' : ' (opcional)'}`} />
                        </SelectTrigger>
                        <SelectContent>
                          {filteredContacts.map(contact => (
                            <SelectItem key={contact.id} value={contact.id}>
                              {contact.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {/* Row 5: Description or Reference based on category input_mode */}
                  {formData.type !== 'transfer' && (
                    <>
                      {requiresReference ? (
                        <>
                          {/* Reference Mode: Show reference field and auto-generated description */}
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
                          {/* Preview of auto-generated description */}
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
                        <>
                          {/* Description Mode: Show description field, hide reference */}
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
                        </>
                      )}
                    </>
                  )}

                  {/* Description for transfers */}
                  {formData.type === 'transfer' && (
                    <div className="space-y-2">
                      <Label htmlFor="description">Descripción</Label>
                      <Textarea
                        id="description"
                        placeholder="Descripción del traspaso (opcional)..."
                        value={formData.description}
                        onChange={(e) => setFormData({...formData, description: e.target.value})}
                        className="input-focus resize-none"
                        rows={2}
                      />
                    </div>
                  )}
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" className="bg-primary text-primary-foreground hover:bg-primary/90">
                    Guardar Movimiento
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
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
              <TableHead className="w-[80px] text-center">Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredMovements.map((movement) => {
              const config = typeConfig[movement.type];
              const Icon = config.icon;
              return (
                <TableRow key={movement.id} className="table-row-hover cursor-pointer">
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      {formatDateShort(movement.date)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm">{movement.accountAlias}</span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={cn('gap-1', config.badgeClass)}>
                      <Icon className="h-3 w-3" />
                      {config.label}
                    </Badge>
                  </TableCell>
                  <TableCell>{movement.categoryName}</TableCell>
                  <TableCell>
                    <div>
                      <p className="text-sm">{movement.description}</p>
                      {movement.reference && (
                        <p className="text-xs text-muted-foreground">Ref: {movement.reference}</p>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm text-muted-foreground">
                      {movement.clientName || movement.supplierName || '-'}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <span className={cn(
                      'font-semibold',
                      movement.type === 'income' && 'text-success',
                      movement.type === 'expense' && 'text-destructive'
                    )}>
                      {movement.type === 'income' ? '+' : movement.type === 'expense' ? '-' : ''}
                      {formatCurrency(movement.amount, movement.currency)}
                    </span>
                  </TableCell>
                  <TableCell className="text-center">
                    {movement.isVerified ? (
                      <CheckCircle2 className="h-5 w-5 text-success mx-auto" />
                    ) : (
                      <Clock className="h-5 w-5 text-warning mx-auto" />
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        
        {filteredMovements.length === 0 && (
          <div className="p-8 text-center">
            <p className="text-muted-foreground">No se encontraron movimientos</p>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
