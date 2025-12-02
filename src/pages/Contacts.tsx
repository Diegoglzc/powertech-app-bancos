import { useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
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
  Edit,
  Users,
  Truck,
  Mail,
  Phone,
  CheckCircle,
  XCircle
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { mockClients, mockSuppliers } from '@/data/mockData';
import { toast } from 'sonner';

export default function Contacts() {
  const [isClientDialogOpen, setIsClientDialogOpen] = useState(false);
  const [isSupplierDialogOpen, setIsSupplierDialogOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [clientForm, setClientForm] = useState({
    name: '',
    rfc: '',
    email: '',
    phone: '',
    address: '',
  });

  const [supplierForm, setSupplierForm] = useState({
    name: '',
    rfc: '',
    email: '',
    phone: '',
    address: '',
  });

  const filteredClients = mockClients.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.rfc?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredSuppliers = mockSuppliers.filter(s => 
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.rfc?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleClientSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success('Cliente registrado correctamente');
    setIsClientDialogOpen(false);
    setClientForm({ name: '', rfc: '', email: '', phone: '', address: '' });
  };

  const handleSupplierSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success('Proveedor registrado correctamente');
    setIsSupplierDialogOpen(false);
    setSupplierForm({ name: '', rfc: '', email: '', phone: '', address: '' });
  };

  return (
    <MainLayout title="Clientes y Proveedores" subtitle="Directorio de contactos comerciales">
      <Tabs defaultValue="clients" className="space-y-6">
        <div className="flex flex-col sm:flex-row gap-4">
          <TabsList>
            <TabsTrigger value="clients" className="gap-2">
              <Users className="h-4 w-4" />
              Clientes
            </TabsTrigger>
            <TabsTrigger value="suppliers" className="gap-2">
              <Truck className="h-4 w-4" />
              Proveedores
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
          
          <div className="flex gap-2">
            <Dialog open={isClientDialogOpen} onOpenChange={setIsClientDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">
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
                    <div className="space-y-2">
                      <Label>Dirección</Label>
                      <Input
                        placeholder="Dirección del cliente..."
                        value={clientForm.address}
                        onChange={(e) => setClientForm({...clientForm, address: e.target.value})}
                        className="input-focus"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setIsClientDialogOpen(false)}>
                      Cancelar
                    </Button>
                    <Button type="submit" className="bg-primary text-primary-foreground hover:bg-primary/90">
                      Guardar Cliente
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>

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
                    <div className="space-y-2">
                      <Label>Dirección</Label>
                      <Input
                        placeholder="Dirección del proveedor..."
                        value={supplierForm.address}
                        onChange={(e) => setSupplierForm({...supplierForm, address: e.target.value})}
                        className="input-focus"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setIsSupplierDialogOpen(false)}>
                      Cancelar
                    </Button>
                    <Button type="submit" className="bg-primary text-primary-foreground hover:bg-primary/90">
                      Guardar Proveedor
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <TabsContent value="clients">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Nombre</TableHead>
                  <TableHead>RFC</TableHead>
                  <TableHead>Contacto</TableHead>
                  <TableHead className="text-center">Estado</TableHead>
                  <TableHead className="w-[80px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredClients.map((client) => (
                  <TableRow key={client.id} className="table-row-hover">
                    <TableCell className="font-medium">{client.name}</TableCell>
                    <TableCell className="font-mono text-sm">{client.rfc || '-'}</TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        {client.email && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Mail className="h-3 w-3" />
                            {client.email}
                          </div>
                        )}
                        {client.phone && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Phone className="h-3 w-3" />
                            {client.phone}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      {client.isActive ? (
                        <Badge className="bg-success/10 text-success border-success/20">Activo</Badge>
                      ) : (
                        <Badge variant="secondary">Inactivo</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <Edit className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {filteredClients.length === 0 && (
              <div className="p-8 text-center">
                <Users className="h-12 w-12 text-muted-foreground/50 mx-auto mb-3" />
                <p className="text-muted-foreground">No se encontraron clientes</p>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="suppliers">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Nombre</TableHead>
                  <TableHead>RFC</TableHead>
                  <TableHead>Contacto</TableHead>
                  <TableHead className="text-center">Estado</TableHead>
                  <TableHead className="w-[80px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSuppliers.map((supplier) => (
                  <TableRow key={supplier.id} className="table-row-hover">
                    <TableCell className="font-medium">{supplier.name}</TableCell>
                    <TableCell className="font-mono text-sm">{supplier.rfc || '-'}</TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        {supplier.email && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Mail className="h-3 w-3" />
                            {supplier.email}
                          </div>
                        )}
                        {supplier.phone && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Phone className="h-3 w-3" />
                            {supplier.phone}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      {supplier.isActive ? (
                        <Badge className="bg-success/10 text-success border-success/20">Activo</Badge>
                      ) : (
                        <Badge variant="secondary">Inactivo</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <Edit className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {filteredSuppliers.length === 0 && (
              <div className="p-8 text-center">
                <Truck className="h-12 w-12 text-muted-foreground/50 mx-auto mb-3" />
                <p className="text-muted-foreground">No se encontraron proveedores</p>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </MainLayout>
  );
}
