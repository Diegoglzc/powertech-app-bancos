import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { FileText, CheckCircle, Download, AlertCircle, Calendar, X, Filter } from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useUnidentifiedPayments, useUnidentifiedPaymentCategory, useMarkAsIdentified } from '@/hooks/useUnidentifiedPayments';
import { useContacts, useCreateContact } from '@/hooks/useContacts';
import { useCategories } from '@/hooks/useCategories';
import { useBankAccounts } from '@/hooks/useBankAccounts';
import { ContactDropdownWithFilter } from '@/components/contacts/ContactDropdownWithFilter';

const UnidentifiedPayments = () => {
  const { data: category, isLoading: categoryLoading } = useUnidentifiedPaymentCategory();
  const { data: payments, isLoading: paymentsLoading } = useUnidentifiedPayments(category?.id || null);
  const { data: contacts } = useContacts();
  const { data: categories } = useCategories();
  const { data: accounts } = useBankAccounts();
  const markAsIdentified = useMarkAsIdentified();
  const createContact = useCreateContact();

  const [identifyDialogOpen, setIdentifyDialogOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<typeof payments extends (infer T)[] ? T : never | null>(null);
  const [selectedContact, setSelectedContact] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [newDescription, setNewDescription] = useState('');
  
  // Filter states
  const [filterAccount, setFilterAccount] = useState<string>('all');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  
  // State for new client dialog
  const [newClientDialogOpen, setNewClientDialogOpen] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientRfc, setNewClientRfc] = useState('');

  const clientContacts = contacts?.filter(c => c.type === 'client' && c.is_active) || [];
  const incomeCategories = categories?.filter(c => c.type === 'income' && c.is_active && c.id !== category?.id) || [];
  const activeAccounts = accounts?.filter(a => a.is_active) || [];
  
  const hasActiveFilters = filterAccount !== 'all' || filterStartDate || filterEndDate;
  
  const clearAllFilters = () => {
    setFilterAccount('all');
    setFilterStartDate('');
    setFilterEndDate('');
  };
  
  const handleCreateClient = async () => {
    if (!newClientName.trim()) return;
    
    try {
      const createdContact = await createContact.mutateAsync({
        name: newClientName.trim(),
        type: 'client',
        rfc: newClientRfc.trim() || null,
      });
      
      // Select the newly created client
      if (createdContact) {
        setSelectedContact(createdContact.id);
      }
      
      // Close dialog and reset form
      setNewClientDialogOpen(false);
      setNewClientName('');
      setNewClientRfc('');
    } catch (error) {
      // Error is already handled by the hook
    }
  };

  const filteredPayments = payments?.filter(payment => {
    // Filter by account
    if (filterAccount !== 'all' && payment.account_id !== filterAccount) return false;
    
    // Filter by date range
    if (filterStartDate && payment.movement_date < filterStartDate) return false;
    if (filterEndDate && payment.movement_date > filterEndDate) return false;
    
    return true;
  });

  const formatCurrency = (amount: number, currency: string) => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: currency,
    }).format(amount);
  };

  const handleOpenIdentifyDialog = (payment: typeof selectedPayment) => {
    setSelectedPayment(payment);
    setSelectedContact('');
    setSelectedCategory('');
    setNewDescription('');
    setIdentifyDialogOpen(true);
  };

  const handleMarkAsIdentified = () => {
    if (!selectedPayment) return;
    
    markAsIdentified.mutate({
      movementId: selectedPayment.id,
      contactId: selectedContact || undefined,
      description: newDescription || undefined,
      categoryId: selectedCategory || undefined,
    }, {
      onSuccess: () => {
        setIdentifyDialogOpen(false);
        setSelectedPayment(null);
      }
    });
  };

  const generateReport = () => {
    if (!filteredPayments?.length) return;
    
    const reportLines = [
      'REPORTE DE PAGOS NO IDENTIFICADOS',
      `Generado: ${format(new Date(), "dd 'de' MMMM 'de' yyyy, HH:mm", { locale: es })}`,
      '',
      '=' .repeat(80),
      '',
    ];

    filteredPayments.forEach((payment, index) => {
      reportLines.push(`${index + 1}. Fecha: ${format(parseISO(payment.movement_date), 'dd/MM/yyyy')}`);
      reportLines.push(`   Monto: ${formatCurrency(payment.amount, payment.account?.currency || 'MXN')}`);
      reportLines.push(`   Cuenta: ${payment.account?.account_alias || 'N/A'}`);
      reportLines.push(`   Banco: ${payment.account?.bank?.name || 'N/A'}`);
      if (payment.reference) reportLines.push(`   Referencia: ${payment.reference}`);
      if (payment.description) reportLines.push(`   Descripción: ${payment.description}`);
      reportLines.push('');
    });

    reportLines.push('=' .repeat(80));
    reportLines.push(`Total de pagos no identificados: ${filteredPayments.length}`);
    reportLines.push(`Monto total: ${formatCurrency(filteredPayments.reduce((sum, p) => sum + Number(p.amount), 0), 'MXN')}`);

    const blob = new Blob([reportLines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pagos-no-identificados-${format(new Date(), 'yyyy-MM-dd')}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const isLoading = categoryLoading || paymentsLoading;

  if (!categoryLoading && !category) {
    return (
      <MainLayout title="Pagos No Identificados" subtitle="Gestión de pagos recibidos sin identificar">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <AlertCircle className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium text-center">Categoría no encontrada</p>
            <p className="text-muted-foreground text-center mt-2">
              No se encontró una categoría de ingreso llamada "Pago no identificado".<br />
              Por favor, crea esta categoría en la sección de Categorías.
            </p>
          </CardContent>
        </Card>
      </MainLayout>
    );
  }

  return (
    <MainLayout title="Pagos No Identificados" subtitle="Gestión de pagos recibidos sin identificar">
      <div className="space-y-6">
        <div className="flex justify-end">
          <Button onClick={generateReport} disabled={!filteredPayments?.length}>
            <Download className="h-4 w-4 mr-2" />
            Generar Reporte
          </Button>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="h-5 w-5" />
                    Listado de Pagos
                  </CardTitle>
                  <CardDescription>
                    {payments?.length || 0} pagos pendientes de identificar
                  </CardDescription>
                </div>
              </div>
              
              {/* Filters */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Filter className="h-4 w-4" />
                  <span>Filtros:</span>
                </div>
                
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
                
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <Input
                    type="date"
                    placeholder="Desde"
                    value={filterStartDate}
                    onChange={(e) => setFilterStartDate(e.target.value)}
                    className="w-[150px]"
                  />
                  <span className="text-muted-foreground">-</span>
                  <Input
                    type="date"
                    placeholder="Hasta"
                    value={filterEndDate}
                    onChange={(e) => setFilterEndDate(e.target.value)}
                    className="w-[150px]"
                  />
                </div>
                
                {hasActiveFilters && (
                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={clearAllFilters}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4 mr-1" />
                    Limpiar filtros
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : !payments?.length ? (
              <div className="text-center py-12">
                <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-4" />
                <p className="text-lg font-medium">¡Sin pagos pendientes!</p>
                <p className="text-muted-foreground">Todos los pagos han sido identificados.</p>
              </div>
            ) : !filteredPayments?.length ? (
              <div className="text-center py-12">
                <Filter className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-lg font-medium">Sin resultados</p>
                <p className="text-muted-foreground">Ningún pago corresponde a los criterios de filtrado.</p>
                <Button 
                  variant="link" 
                  onClick={clearAllFilters}
                  className="mt-2"
                >
                  Limpiar filtros
                </Button>
              </div>
            ) : (
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Monto</TableHead>
                      <TableHead>Cuenta</TableHead>
                      <TableHead>Referencia</TableHead>
                      <TableHead>Descripción</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPayments.map((payment) => (
                      <TableRow key={payment.id}>
                        <TableCell>
                          {format(parseISO(payment.movement_date), 'dd/MM/yyyy')}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="font-mono">
                            {formatCurrency(payment.amount, payment.account?.currency || 'MXN')}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium">{payment.account?.account_alias}</span>
                            <span className="text-xs text-muted-foreground">
                              {payment.account?.bank?.name}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>{payment.reference || '-'}</TableCell>
                        <TableCell className="max-w-xs truncate">
                          {payment.description || '-'}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            onClick={() => handleOpenIdentifyDialog(payment)}
                          >
                            <CheckCircle className="h-4 w-4 mr-1" />
                            Identificar
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Dialog open={identifyDialogOpen} onOpenChange={setIdentifyDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Identificar Pago</DialogTitle>
              <DialogDescription>
                Asigna un cliente y actualiza la descripción del pago.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              {selectedPayment && (
                <div className="bg-muted p-3 rounded-lg space-y-1 text-sm">
                  <p><strong>Fecha:</strong> {format(parseISO(selectedPayment.movement_date), 'dd/MM/yyyy')}</p>
                  <p><strong>Monto:</strong> {formatCurrency(selectedPayment.amount, selectedPayment.account?.currency || 'MXN')}</p>
                  <p><strong>Referencia:</strong> {selectedPayment.reference || 'Sin referencia'}</p>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="category">Nueva categoría (opcional)</Label>
                <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar categoría..." />
                  </SelectTrigger>
                  <SelectContent>
                    {incomeCategories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="contact">Cliente (opcional)</Label>
                <ContactDropdownWithFilter
                  contacts={clientContacts}
                  value={selectedContact}
                  onChange={setSelectedContact}
                  placeholder="Seleccionar cliente..."
                  onAddNew={() => setNewClientDialogOpen(true)}
                  addNewLabel="Registrar nuevo cliente"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Nueva descripción (opcional)</Label>
                <Textarea
                  id="description"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Actualizar descripción del pago..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIdentifyDialogOpen(false)}>
                Cancelar
              </Button>
              <Button onClick={handleMarkAsIdentified} disabled={markAsIdentified.isPending}>
                {markAsIdentified.isPending ? 'Guardando...' : 'Marcar como Identificado'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Dialog for creating new client */}
        <Dialog open={newClientDialogOpen} onOpenChange={setNewClientDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Registrar Nuevo Cliente</DialogTitle>
              <DialogDescription>
                Ingresa los datos del nuevo cliente.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="newClientName">Nombre del cliente *</Label>
                <Input
                  id="newClientName"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  placeholder="Nombre o razón social..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newClientRfc">RFC (opcional)</Label>
                <Input
                  id="newClientRfc"
                  value={newClientRfc}
                  onChange={(e) => setNewClientRfc(e.target.value.toUpperCase())}
                  placeholder="RFC del cliente..."
                  maxLength={13}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => {
                setNewClientDialogOpen(false);
                setNewClientName('');
                setNewClientRfc('');
              }}>
                Cancelar
              </Button>
              <Button 
                onClick={handleCreateClient} 
                disabled={!newClientName.trim() || createContact.isPending}
              >
                {createContact.isPending ? 'Guardando...' : 'Registrar Cliente'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
};

export default UnidentifiedPayments;
