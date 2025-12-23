import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { FileText, CheckCircle, Search, Download, AlertCircle, Plus } from 'lucide-react';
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
import { Separator } from '@/components/ui/separator';
import { useUnidentifiedPayments, useUnidentifiedPaymentCategory, useMarkAsIdentified } from '@/hooks/useUnidentifiedPayments';
import { useContacts, useCreateContact } from '@/hooks/useContacts';
import { useCategories } from '@/hooks/useCategories';

const UnidentifiedPayments = () => {
  const { data: category, isLoading: categoryLoading } = useUnidentifiedPaymentCategory();
  const { data: payments, isLoading: paymentsLoading } = useUnidentifiedPayments(category?.id || null);
  const { data: contacts } = useContacts();
  const { data: categories } = useCategories();
  const markAsIdentified = useMarkAsIdentified();
  const createContact = useCreateContact();

  const [identifyDialogOpen, setIdentifyDialogOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<typeof payments extends (infer T)[] ? T : never | null>(null);
  const [selectedContact, setSelectedContact] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [newDescription, setNewDescription] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  
  // State for new client dialog
  const [newClientDialogOpen, setNewClientDialogOpen] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientRfc, setNewClientRfc] = useState('');

  const clientContacts = contacts?.filter(c => c.type === 'client' && c.is_active) || [];
  const incomeCategories = categories?.filter(c => c.type === 'income' && c.is_active && c.id !== category?.id) || [];
  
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
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      payment.reference?.toLowerCase().includes(search) ||
      payment.description?.toLowerCase().includes(search) ||
      payment.amount.toString().includes(search)
    );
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
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5" />
                  Listado de Pagos
                </CardTitle>
                <CardDescription>
                  {filteredPayments?.length || 0} pagos pendientes de identificar
                </CardDescription>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9"
                />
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
            ) : !filteredPayments?.length ? (
              <div className="text-center py-12">
                <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-4" />
                <p className="text-lg font-medium">¡Sin pagos pendientes!</p>
                <p className="text-muted-foreground">Todos los pagos han sido identificados.</p>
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
                <Select 
                  value={selectedContact} 
                  onValueChange={(value) => {
                    if (value === '__new__') {
                      setNewClientDialogOpen(true);
                    } else {
                      setSelectedContact(value);
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar cliente..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__new__" className="text-primary font-medium">
                      <span className="flex items-center gap-2">
                        <Plus className="h-4 w-4" />
                        Registrar nuevo cliente
                      </span>
                    </SelectItem>
                    <Separator className="my-1" />
                    {clientContacts.map((contact) => (
                      <SelectItem key={contact.id} value={contact.id}>
                        {contact.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
