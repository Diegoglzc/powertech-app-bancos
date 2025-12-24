import { useState, useRef, useMemo } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { 
  Plus, 
  Search,
  MoreHorizontal,
  Edit,
  Power,
  Trash2,
  Users,
  Truck,
  Mail,
  Phone,
  Loader2,
  AlertTriangle,
  Clock,
  Upload,
  Download
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { ContactImportPreviewDialog, type ImportContact, type ContactImportPreviewData } from '@/components/contacts/ContactImportPreviewDialog';

const DAYS_BEFORE_DELETION = 20;

const calculateRemainingDays = (deactivatedAt: string | null): number | null => {
  if (!deactivatedAt) return null;
  const deactivatedDate = new Date(deactivatedAt);
  const deleteDate = new Date(deactivatedDate);
  deleteDate.setDate(deleteDate.getDate() + DAYS_BEFORE_DELETION);
  const now = new Date();
  const diffTime = deleteDate.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
};
import { toast } from 'sonner';
import {
  useContacts,
  useCreateContact,
  useUpdateContact,
  useToggleContactStatus,
  useDeleteContact,
  useContactHasMovements
} from '@/hooks/useContacts';
import type { Database } from '@/integrations/supabase/types';

type Contact = Database['public']['Tables']['contacts']['Row'];

export default function Contacts() {
  const [isClientDialogOpen, setIsClientDialogOpen] = useState(false);
  const [isSupplierDialogOpen, setIsSupplierDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeactivateDialogOpen, setIsDeactivateDialogOpen] = useState(false);
  const [contactToDeactivate, setContactToDeactivate] = useState<Contact | null>(null);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('clients');
  
  // Import states
  const [isImportPreviewOpen, setIsImportPreviewOpen] = useState(false);
  const [importPreviewData, setImportPreviewData] = useState<ContactImportPreviewData | null>(null);
  const [importContactType, setImportContactType] = useState<'client' | 'supplier'>('client');
  const clientFileInputRef = useRef<HTMLInputElement>(null);
  const supplierFileInputRef = useRef<HTMLInputElement>(null);
  
  const [clientForm, setClientForm] = useState({
    name: '',
    rfc: '',
    email: '',
    phone: '',
  });

  const [supplierForm, setSupplierForm] = useState({
    name: '',
    rfc: '',
    email: '',
    phone: '',
  });

  const [editForm, setEditForm] = useState({
    name: '',
    rfc: '',
    email: '',
    phone: '',
  });

  const { data: contacts = [], isLoading } = useContacts();
  const createContact = useCreateContact();
  const updateContact = useUpdateContact();
  const toggleStatus = useToggleContactStatus();
  const deleteContact = useDeleteContact();
  const { data: hasMovements } = useContactHasMovements(selectedContact?.id || null);

  const clients = contacts.filter(c => c.type === 'client');
  const suppliers = contacts.filter(c => c.type === 'supplier');

  // Check for incomplete contacts (missing RFC or contact info)
  const incompleteClients = useMemo(() => 
    clients.filter(c => !c.rfc || (!c.email && !c.phone)),
    [clients]
  );
  
  const incompleteSuppliers = useMemo(() => 
    suppliers.filter(s => !s.rfc || (!s.email && !s.phone)),
    [suppliers]
  );

  const filteredClients = clients.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.rfc?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredSuppliers = suppliers.filter(s => 
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.rfc?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleClientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientForm.name.trim()) {
      toast.error('El nombre es requerido');
      return;
    }
    
    await createContact.mutateAsync({
      name: clientForm.name,
      type: 'client',
      rfc: clientForm.rfc || null,
      email: clientForm.email || null,
      phone: clientForm.phone || null,
    });
    
    setIsClientDialogOpen(false);
    setClientForm({ name: '', rfc: '', email: '', phone: '' });
  };

  const handleSupplierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierForm.name.trim()) {
      toast.error('El nombre es requerido');
      return;
    }
    
    await createContact.mutateAsync({
      name: supplierForm.name,
      type: 'supplier',
      rfc: supplierForm.rfc || null,
      email: supplierForm.email || null,
      phone: supplierForm.phone || null,
    });
    
    setIsSupplierDialogOpen(false);
    setSupplierForm({ name: '', rfc: '', email: '', phone: '' });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContact || !editForm.name.trim()) {
      toast.error('El nombre es requerido');
      return;
    }
    
    await updateContact.mutateAsync({
      id: selectedContact.id,
      name: editForm.name,
      rfc: editForm.rfc || null,
      email: editForm.email || null,
      phone: editForm.phone || null,
    });
    
    setIsEditDialogOpen(false);
    setSelectedContact(null);
  };

  const handleToggleStatus = async (contact: Contact) => {
    if (contact.is_active) {
      // Show warning dialog when deactivating
      setContactToDeactivate(contact);
      setIsDeactivateDialogOpen(true);
    } else {
      // Reactivate directly
      await toggleStatus.mutateAsync({
        id: contact.id,
        isActive: true,
      });
      toast.success('Contacto reactivado correctamente');
    }
  };

  const confirmDeactivate = async () => {
    if (!contactToDeactivate) return;
    
    await toggleStatus.mutateAsync({
      id: contactToDeactivate.id,
      isActive: false,
    });
    toast.success('Contacto desactivado. Será eliminado automáticamente en 20 días si no se reactiva.');
    setIsDeactivateDialogOpen(false);
    setContactToDeactivate(null);
  };

  const handleDelete = async () => {
    if (!selectedContact) return;
    
    await deleteContact.mutateAsync(selectedContact.id);
    setIsDeleteDialogOpen(false);
    setSelectedContact(null);
  };

  const openEditDialog = (contact: Contact) => {
    setSelectedContact(contact);
    setEditForm({
      name: contact.name,
      rfc: contact.rfc || '',
      email: contact.email || '',
      phone: contact.phone || '',
    });
    setIsEditDialogOpen(true);
  };

  const openDeleteDialog = (contact: Contact) => {
    setSelectedContact(contact);
    setIsDeleteDialogOpen(true);
  };

  // Download template for bulk import
  const downloadTemplate = (type: 'client' | 'supplier') => {
    const headers = ['Nombre / Razón Social', 'RFC', 'Email', 'Teléfono'];
    const exampleRow = [
      type === 'client' ? 'EMPRESA EJEMPLO SA DE CV' : 'PROVEEDOR EJEMPLO SA DE CV',
      'XAXX010101000',
      'contacto@ejemplo.com',
      '55 1234 5678'
    ];

    const ws = XLSX.utils.aoa_to_sheet([headers, exampleRow]);
    ws['!cols'] = [{ wch: 35 }, { wch: 15 }, { wch: 25 }, { wch: 15 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, type === 'client' ? 'Clientes' : 'Proveedores');
    XLSX.writeFile(wb, `plantilla_${type === 'client' ? 'clientes' : 'proveedores'}.xlsx`);
  };

  // Handle file import
  const handleImportFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'client' | 'supplier'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const data = event.target?.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonData = XLSX.utils.sheet_to_json(firstSheet, { header: 1 }) as string[][];

        // Skip header row
        const rows = jsonData.slice(1).filter(row => row[0]?.toString().trim());

        if (rows.length === 0) {
          toast.error('El archivo no contiene datos válidos');
          return;
        }

        // Get existing contact names for duplicate check
        const existingNames = contacts
          .filter(c => c.type === type)
          .map(c => c.name.toUpperCase());

        const validContacts: ImportContact[] = [];
        const duplicates: ImportContact[] = [];

        rows.forEach(row => {
          const name = row[0]?.toString().trim().toUpperCase();
          const rfc = row[1]?.toString().trim().toUpperCase() || null;
          const email = row[2]?.toString().trim().toLowerCase() || null;
          const phone = row[3]?.toString().trim() || null;

          if (!name) return;

          const contact: ImportContact = {
            name,
            type,
            rfc,
            email,
            phone
          };

          if (existingNames.includes(name)) {
            duplicates.push(contact);
          } else {
            validContacts.push(contact);
            existingNames.push(name); // Prevent duplicates within file
          }
        });

        setImportContactType(type);
        setImportPreviewData({ validContacts, duplicates });
        setIsImportPreviewOpen(true);
      };

      reader.readAsBinaryString(file);
    } catch (error) {
      console.error('Error reading file:', error);
      toast.error('Error al leer el archivo');
    }

    // Reset input
    e.target.value = '';
  };

  const renderContactRow = (contact: Contact) => {
    const remainingDays = !contact.is_active ? calculateRemainingDays(contact.deactivated_at) : null;
    
    return (
      <TableRow key={contact.id} className="table-row-hover">
        <TableCell className="font-medium">{contact.name}</TableCell>
        <TableCell className="font-mono text-sm">{contact.rfc || '-'}</TableCell>
        <TableCell>
          <div className="space-y-1">
            {contact.email && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Mail className="h-3 w-3" />
                {contact.email}
              </div>
            )}
            {contact.phone && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Phone className="h-3 w-3" />
                {contact.phone}
              </div>
            )}
          </div>
        </TableCell>
        <TableCell className="text-center">
          {contact.is_active ? (
            <Badge className="bg-success/10 text-success border-success/20">Activo</Badge>
          ) : (
            <Badge variant="secondary">Inactivo</Badge>
          )}
        </TableCell>
        <TableCell className="text-center">
          {remainingDays !== null ? (
            <div className="flex items-center justify-center gap-1">
              <Clock className="h-3 w-3 text-amber-500" />
              <span className={remainingDays <= 5 ? 'text-destructive font-medium' : 'text-amber-600'}>
                {remainingDays} {remainingDays === 1 ? 'día' : 'días'}
              </span>
            </div>
          ) : (
            <span className="text-muted-foreground">-</span>
          )}
        </TableCell>
        <TableCell>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => openEditDialog(contact)}>
                <Edit className="h-4 w-4 mr-2" />
                Editar
              </DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleToggleStatus(contact)}>
              <Power className="h-4 w-4 mr-2" />
              {contact.is_active ? 'Desactivar' : 'Activar'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem 
              onClick={() => openDeleteDialog(contact)}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Eliminar
            </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </TableCell>
      </TableRow>
    );
  };

  return (
    <MainLayout title="Clientes y Proveedores" subtitle="Directorio de contactos comerciales">
      <Tabs defaultValue="clients" className="space-y-6" onValueChange={(value) => setActiveTab(value)}>
        <div className="flex flex-col sm:flex-row gap-4">
          <TabsList>
            <TabsTrigger value="clients" className="gap-2 relative">
              <Users className="h-4 w-4" />
              Clientes ({clients.length})
              {incompleteClients.length > 0 && (
                <span className="absolute -top-1 -right-1 h-2.5 w-2.5 bg-destructive rounded-full" />
              )}
            </TabsTrigger>
            <TabsTrigger value="suppliers" className="gap-2 relative">
              <Truck className="h-4 w-4" />
              Proveedores ({suppliers.length})
              {incompleteSuppliers.length > 0 && (
                <span className="absolute -top-1 -right-1 h-2.5 w-2.5 bg-destructive rounded-full" />
              )}
            </TabsTrigger>
          </TabsList>
          
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre, RFC o email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 input-focus"
            />
          </div>
          
          <div className="flex gap-2 flex-wrap">
            {activeTab === 'clients' && (
              <>
                <input
                  type="file"
                  ref={clientFileInputRef}
                  className="hidden"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => handleImportFile(e, 'client')}
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => downloadTemplate('client')}
                  className="gap-1"
                >
                  <Download className="h-4 w-4" />
                  Plantilla
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => clientFileInputRef.current?.click()}
                  className="gap-1"
                >
                  <Upload className="h-4 w-4" />
                  Importar
                </Button>
                <Dialog open={isClientDialogOpen} onOpenChange={setIsClientDialogOpen}>
                  <DialogTrigger asChild>
                    <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                    <Plus className="h-4 w-4 mr-2" />
                    Nuevo Cliente
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Registrar Nuevo Cliente</DialogTitle>
                    <DialogDescription>
                      Agregue un nuevo cliente al directorio
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleClientSubmit}>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label>Nombre / Razón Social *</Label>
                        <Input
                          placeholder="Nombre del cliente..."
                          value={clientForm.name}
                          onChange={(e) => setClientForm({...clientForm, name: e.target.value})}
                          className="input-focus"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>RFC</Label>
                        <Input
                          placeholder="RFC del cliente..."
                          value={clientForm.rfc}
                          onChange={(e) => setClientForm({...clientForm, rfc: e.target.value.toUpperCase()})}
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
                            value={clientForm.email}
                            onChange={(e) => setClientForm({...clientForm, email: e.target.value})}
                            className="input-focus"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Teléfono</Label>
                          <Input
                            placeholder="00 0000 0000"
                            value={clientForm.phone}
                            onChange={(e) => setClientForm({...clientForm, phone: e.target.value})}
                            className="input-focus"
                          />
                        </div>
                      </div>
                    </div>
                    <DialogFooter>
                      <Button type="button" variant="outline" onClick={() => setIsClientDialogOpen(false)}>
                        Cancelar
                      </Button>
                      <Button 
                        type="submit" 
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                        disabled={createContact.isPending}
                      >
                        {createContact.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                        Guardar Cliente
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
              </>
            )}

            {activeTab === 'suppliers' && (
              <>
                <input
                  type="file"
                  ref={supplierFileInputRef}
                  className="hidden"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => handleImportFile(e, 'supplier')}
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => downloadTemplate('supplier')}
                  className="gap-1"
                >
                  <Download className="h-4 w-4" />
                  Plantilla
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => supplierFileInputRef.current?.click()}
                  className="gap-1"
                >
                  <Upload className="h-4 w-4" />
                  Importar
                </Button>
                <Dialog open={isSupplierDialogOpen} onOpenChange={setIsSupplierDialogOpen}>
                  <DialogTrigger asChild>
                  <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                    <Plus className="h-4 w-4 mr-2" />
                    Nuevo Proveedor
                  </Button>
                </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Registrar Nuevo Proveedor</DialogTitle>
                  <DialogDescription>
                    Agregue un nuevo proveedor al directorio
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSupplierSubmit}>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label>Nombre / Razón Social *</Label>
                      <Input
                        placeholder="Nombre del proveedor..."
                        value={supplierForm.name}
                        onChange={(e) => setSupplierForm({...supplierForm, name: e.target.value})}
                        className="input-focus"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>RFC</Label>
                      <Input
                        placeholder="RFC del proveedor..."
                        value={supplierForm.rfc}
                        onChange={(e) => setSupplierForm({...supplierForm, rfc: e.target.value.toUpperCase()})}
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
                          value={supplierForm.email}
                          onChange={(e) => setSupplierForm({...supplierForm, email: e.target.value})}
                          className="input-focus"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Teléfono</Label>
                        <Input
                          placeholder="00 0000 0000"
                          value={supplierForm.phone}
                          onChange={(e) => setSupplierForm({...supplierForm, phone: e.target.value})}
                          className="input-focus"
                        />
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setIsSupplierDialogOpen(false)}>
                      Cancelar
                    </Button>
                    <Button 
                      type="submit" 
                      className="bg-primary text-primary-foreground hover:bg-primary/90"
                      disabled={createContact.isPending}
                    >
                      {createContact.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      Guardar Proveedor
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
              </>
            )}
          </div>
        </div>

        <TabsContent value="clients" className="space-y-4">
          {incompleteClients.length > 0 && (
            <Alert variant="destructive" className="border-destructive/30 bg-destructive/10">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                Hay {incompleteClients.length} registro{incompleteClients.length > 1 ? 's' : ''} con información incompleta (falta RFC o datos de contacto)
              </AlertDescription>
            </Alert>
          )}
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>Nombre</TableHead>
                    <TableHead>RFC</TableHead>
                    <TableHead>Contacto</TableHead>
                    <TableHead className="text-center">Estado</TableHead>
                    <TableHead className="text-center">Días restantes</TableHead>
                    <TableHead className="w-[80px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredClients.map(renderContactRow)}
                </TableBody>
              </Table>
            )}
            {!isLoading && filteredClients.length === 0 && (
              <div className="p-8 text-center">
                <Users className="h-12 w-12 text-muted-foreground/50 mx-auto mb-3" />
                <p className="text-muted-foreground">No se encontraron clientes</p>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="suppliers" className="space-y-4">
          {incompleteSuppliers.length > 0 && (
            <Alert variant="destructive" className="border-destructive/30 bg-destructive/10">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                Hay {incompleteSuppliers.length} registro{incompleteSuppliers.length > 1 ? 's' : ''} con información incompleta (falta RFC o datos de contacto)
              </AlertDescription>
            </Alert>
          )}
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>Nombre</TableHead>
                    <TableHead>RFC</TableHead>
                    <TableHead>Contacto</TableHead>
                    <TableHead className="text-center">Estado</TableHead>
                    <TableHead className="text-center">Días restantes</TableHead>
                    <TableHead className="w-[80px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSuppliers.map(renderContactRow)}
                </TableBody>
              </Table>
            )}
            {!isLoading && filteredSuppliers.length === 0 && (
              <div className="p-8 text-center">
                <Truck className="h-12 w-12 text-muted-foreground/50 mx-auto mb-3" />
                <p className="text-muted-foreground">No se encontraron proveedores</p>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Editar {selectedContact?.type === 'client' ? 'Cliente' : 'Proveedor'}
            </DialogTitle>
            <DialogDescription>
              Modifique los datos del contacto
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit}>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Nombre / Razón Social *</Label>
                <Input
                  placeholder="Nombre..."
                  value={editForm.name}
                  onChange={(e) => setEditForm({...editForm, name: e.target.value})}
                  className="input-focus"
                />
              </div>
              <div className="space-y-2">
                <Label>RFC</Label>
                <Input
                  placeholder="RFC..."
                  value={editForm.rfc}
                  onChange={(e) => setEditForm({...editForm, rfc: e.target.value.toUpperCase()})}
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
                    value={editForm.email}
                    onChange={(e) => setEditForm({...editForm, email: e.target.value})}
                    className="input-focus"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Teléfono</Label>
                  <Input
                    placeholder="00 0000 0000"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({...editForm, phone: e.target.value})}
                    className="input-focus"
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                Cancelar
              </Button>
              <Button 
                type="submit" 
                className="bg-primary text-primary-foreground hover:bg-primary/90"
                disabled={updateContact.isPending}
              >
                {updateContact.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Guardar Cambios
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              ¿Eliminar {selectedContact?.type === 'client' ? 'cliente' : 'proveedor'}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {hasMovements ? (
                <span className="text-destructive">
                  Este contacto tiene movimientos o entradas de flujo de efectivo asociadas y no puede ser eliminado. 
                  Puede desactivarlo en su lugar.
                </span>
              ) : (
                <>
                  Esta acción no se puede deshacer. Se eliminará permanentemente{' '}
                  <strong>{selectedContact?.name}</strong>.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            {!hasMovements && (
              <AlertDialogAction
                onClick={handleDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleteContact.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Eliminar
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Deactivation Warning Dialog */}
      <AlertDialog open={isDeactivateDialogOpen} onOpenChange={setIsDeactivateDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Desactivar {contactToDeactivate?.type === 'client' ? 'cliente' : 'proveedor'}
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-3">
              <p>
                Estás por desactivar a <strong>{contactToDeactivate?.name}</strong>.
              </p>
              <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 text-amber-800 dark:text-amber-200 text-sm">
                <strong>Importante:</strong> Los contactos inactivos se eliminan automáticamente 
                después de <strong>20 días</strong> para mantener limpia la base de datos.
                Los movimientos asociados no se verán afectados.
              </div>
              <p className="text-sm">
                Puedes reactivar el contacto en cualquier momento antes de que se cumpla el plazo.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeactivate}
              className="bg-amber-600 text-white hover:bg-amber-700"
            >
              {toggleStatus.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Desactivar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Import Preview Dialog */}
      <ContactImportPreviewDialog
        open={isImportPreviewOpen}
        onOpenChange={setIsImportPreviewOpen}
        previewData={importPreviewData}
        onImportComplete={() => setImportPreviewData(null)}
        contactType={importContactType}
      />
    </MainLayout>
  );
}
