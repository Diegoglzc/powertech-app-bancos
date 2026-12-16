import { useState } from "react";
import { CatalogosLayout } from "@/components/layout/CatalogosLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  useContacts,
  useCreateContact,
  useUpdateContact,
  useToggleContactStatus,
  useDeleteContact,
} from "@/hooks/useContacts";
import { Plus, Search, Truck, Pencil, Trash2, X, Loader2, Power, Mail, Phone, AlertTriangle, Download, Upload } from "lucide-react";
import { SuppliersImportDialog } from "@/components/catalogos/SuppliersImportDialog";
import * as XLSX from 'xlsx';
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import type { Database } from "@/integrations/supabase/types";

const DAYS_BEFORE_DELETION = 20;

type Contact = Database['public']['Tables']['contacts']['Row'];

interface ProviderContactInfo {
  name: string;
  position: string;
  email: string;
  phone: string;
  department: string;
  plant: string;
}

const CatalogosProveedores = () => {
  const { data: allContacts = [], isLoading } = useContacts();
  const { isAdmin } = useAuth();
  const createContact = useCreateContact();
  const updateContact = useUpdateContact();
  const toggleStatus = useToggleContactStatus();
  const deleteContact = useDeleteContact();
  
  // Filter only suppliers
  const suppliers = allContacts.filter(c => c.type === 'supplier');
  
  const [searchQuery, setSearchQuery] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Contact | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [supplierToDelete, setSupplierToDelete] = useState<string | null>(null);
  const [deactivateDialogOpen, setDeactivateDialogOpen] = useState(false);
  const [supplierToDeactivate, setSupplierToDeactivate] = useState<Contact | null>(null);
  const [importDialogOpen, setImportDialogOpen] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    rfc: "",
    email: "",
    phone: "",
    address: "",
    bank_account: "",
    payment_terms: "",
    credit_limit: "",
    is_tax_entity: false,
  });

  const [contacts, setContacts] = useState<ProviderContactInfo[]>([
    { name: "", position: "", email: "", phone: "", department: "", plant: "" }
  ]);

  const filteredSuppliers = suppliers.filter((supplier) =>
    supplier.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    supplier.rfc?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    supplier.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const downloadTemplate = () => {
    const templateData = [
      {
        'Nombre': 'PROVEEDOR EJEMPLO SA DE CV',
        'RFC': 'PEJ210101AB1',
        'Email': 'contacto@proveedor.com',
        'Teléfono': '8112345678',
        'Dirección': 'AV. INDUSTRIA 456, COL. CENTRO, MONTERREY, NL',
        'Cuenta Bancaria / CLABE': '012345678901234567',
        'Condiciones de Pago': '30 días',
        'Límite de Crédito': 50000,
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    worksheet['!cols'] = [
      { wch: 40 }, { wch: 15 }, { wch: 30 }, { wch: 15 },
      { wch: 50 }, { wch: 25 }, { wch: 20 }, { wch: 18 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Proveedores');
    XLSX.writeFile(workbook, 'plantilla_proveedores.xlsx');
    toast.success('Plantilla descargada');
  };

  const resetForm = () => {
    setFormData({
      name: "",
      rfc: "",
      email: "",
      phone: "",
      address: "",
      bank_account: "",
      payment_terms: "",
      credit_limit: "",
      is_tax_entity: false,
    });
    setContacts([{ name: "", position: "", email: "", phone: "", department: "", plant: "" }]);
    setEditingSupplier(null);
  };

  const handleOpenDialog = (supplier?: Contact) => {
    if (supplier) {
      setEditingSupplier(supplier);
      setFormData({
        name: supplier.name,
        rfc: supplier.rfc || "",
        email: supplier.email || "",
        phone: supplier.phone || "",
        address: (supplier as any).address || "",
        bank_account: (supplier as any).bank_account || "",
        payment_terms: (supplier as any).payment_terms || "",
        credit_limit: (supplier as any).credit_limit?.toString() || "",
        is_tax_entity: !!supplier.is_tax_entity,
      });
      setContacts([{ name: "", position: "", email: "", phone: "", department: "", plant: "" }]);
    } else {
      resetForm();
    }
    setIsDialogOpen(true);
  };

  const handleContactChange = (index: number, field: keyof ProviderContactInfo, value: string) => {
    const updated = [...contacts];
    updated[index][field] = value;
    setContacts(updated);
  };

  const handleAddContact = () => {
    setContacts([...contacts, { name: "", position: "", email: "", phone: "", department: "", plant: "" }]);
  };

  const handleRemoveContact = (index: number) => {
    if (contacts.length > 1) {
      setContacts(contacts.filter((_, i) => i !== index));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      toast.error("El nombre es requerido");
      return;
    }

    const contactData = {
      name: formData.name,
      type: 'supplier' as const,
      rfc: formData.rfc || null,
      email: formData.email || null,
      phone: formData.phone || null,
      // Solo el administrador marca a un proveedor para pago de impuestos.
      ...(isAdmin ? { is_tax_entity: formData.is_tax_entity } : {}),
    };

    if (editingSupplier) {
      updateContact.mutate(
        { ...contactData, id: editingSupplier.id },
        {
          onSuccess: () => {
            setIsDialogOpen(false);
            resetForm();
          },
        }
      );
    } else {
      createContact.mutate(contactData, {
        onSuccess: () => {
          setIsDialogOpen(false);
          resetForm();
        },
      });
    }
  };

  const handleToggleStatus = (supplier: Contact) => {
    if (supplier.is_active) {
      // Show warning dialog before deactivating
      setSupplierToDeactivate(supplier);
      setDeactivateDialogOpen(true);
    } else {
      // Reactivate directly
      toggleStatus.mutate(
        { id: supplier.id, isActive: true },
        {
          onSuccess: () => {
            toast.success("Proveedor reactivado correctamente");
          },
        }
      );
    }
  };

  const confirmDeactivate = () => {
    if (!supplierToDeactivate) return;
    
    toggleStatus.mutate(
      { id: supplierToDeactivate.id, isActive: false },
      {
        onSuccess: () => {
          toast.success(`Proveedor desactivado. Será eliminado automáticamente en ${DAYS_BEFORE_DELETION} días si no se reactiva.`);
          setDeactivateDialogOpen(false);
          setSupplierToDeactivate(null);
        },
      }
    );
  };

  const handleDeleteClick = (id: string) => {
    setSupplierToDelete(id);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (supplierToDelete) {
      deleteContact.mutate(supplierToDelete, {
        onSuccess: () => {
          setDeleteDialogOpen(false);
          setSupplierToDelete(null);
        },
      });
    }
  };

  if (isLoading) {
    return (
      <CatalogosLayout title="Proveedores" subtitle="Catálogo de proveedores de la empresa">
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-48" />
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </CatalogosLayout>
    );
  }

  return (
    <CatalogosLayout title="Proveedores" subtitle="Catálogo de proveedores de la empresa">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-4">
          <CardTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5" />
            Proveedores ({filteredSuppliers.length})
          </CardTitle>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <Button variant="outline" size="sm" onClick={downloadTemplate}>
              <Download className="h-4 w-4 mr-1" />
              Plantilla
            </Button>
            <Button variant="outline" size="sm" onClick={() => setImportDialogOpen(true)}>
              <Upload className="h-4 w-4 mr-1" />
              Importar
            </Button>
            <Button onClick={() => handleOpenDialog()}>
              <Plus className="h-4 w-4 mr-2" />
              Nuevo Proveedor
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {/* Search */}
          <div className="flex gap-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nombre, RFC o email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            {searchQuery && (
              <Button variant="outline" onClick={() => setSearchQuery("")}>
                <X className="h-4 w-4 mr-2" />
                Limpiar
              </Button>
            )}
          </div>

          {/* Table */}
          {filteredSuppliers.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Truck className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>{suppliers.length === 0 ? "No hay proveedores registrados" : "No se encontraron proveedores"}</p>
              {suppliers.length === 0 && (
                <Button onClick={() => handleOpenDialog()} className="mt-4">
                  <Plus className="h-4 w-4 mr-2" />
                  Registrar primer proveedor
                </Button>
              )}
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nombre</TableHead>
                    <TableHead>RFC</TableHead>
                    <TableHead>Contacto</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="w-[120px]">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSuppliers.map((supplier) => (
                    <TableRow key={supplier.id}>
                      <TableCell className="font-medium">
                        <div className="flex flex-wrap items-center gap-2">
                          {supplier.name}
                          {supplier.is_tax_entity && <Badge variant="outline">Impuestos</Badge>}
                        </div>
                      </TableCell>
                      <TableCell>{supplier.rfc || "-"}</TableCell>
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
                          {!supplier.email && !supplier.phone && "-"}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={supplier.is_active ? "default" : "secondary"}>
                          {supplier.is_active ? "Activo" : "Inactivo"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleOpenDialog(supplier)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleToggleStatus(supplier)}
                          >
                            <Power className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteClick(supplier.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Form Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>
              {editingSupplier ? "Editar Proveedor" : "Nuevo Proveedor"}
            </DialogTitle>
            <DialogDescription>
              {editingSupplier
                ? "Modifica los datos del proveedor"
                : "Ingresa la información del proveedor y sus contactos"}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="flex-1 overflow-hidden flex flex-col">
            <div className="flex-1 overflow-y-auto space-y-6 px-1">
              {/* Provider Info Section */}
              <div className="space-y-4">
                <h3 className="font-medium">Información del Proveedor</h3>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Nombre / Razón Social *</Label>
                    <Input
                      id="name"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Nombre del proveedor"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="rfc">RFC</Label>
                    <Input
                      id="rfc"
                      value={formData.rfc}
                      onChange={(e) => setFormData({ ...formData, rfc: e.target.value })}
                      placeholder="RFC del proveedor"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="correo@ejemplo.com"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Teléfono</Label>
                    <Input
                      id="phone"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="Teléfono"
                    />
                  </div>
                </div>
              </div>

              {/* Additional Fields */}
              <div className="border rounded-lg p-4 space-y-4">
                <h3 className="font-medium">Información Adicional (Opcional)</h3>
                
                <div className="space-y-2">
                  <Label htmlFor="address">Dirección</Label>
                  <Input
                    id="address"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="Dirección fiscal o de envío"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="bank_account">Cuenta Bancaria / CLABE</Label>
                    <Input
                      id="bank_account"
                      value={formData.bank_account}
                      onChange={(e) => setFormData({ ...formData, bank_account: e.target.value })}
                      placeholder="CLABE o número de cuenta"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="credit_limit">Límite de Crédito</Label>
                    <Input
                      id="credit_limit"
                      type="number"
                      value={formData.credit_limit}
                      onChange={(e) => setFormData({ ...formData, credit_limit: e.target.value })}
                      placeholder="0.00"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="payment_terms">Condiciones de Pago</Label>
                  <Input
                    id="payment_terms"
                    value={formData.payment_terms}
                    onChange={(e) => setFormData({ ...formData, payment_terms: e.target.value })}
                    placeholder="Ej: 30 días, Contado, etc."
                  />
                </div>

                {isAdmin && (
                  <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
                    <div>
                      <Label htmlFor="is_tax_entity" className="cursor-pointer font-medium">Recibe pagos de impuestos</Label>
                      <p className="text-xs text-muted-foreground mt-1">
                        Aparece al capturar con una categoría de impuestos (SAT, IMSS, INFONAVIT, tesorerías...).
                      </p>
                    </div>
                    <Switch
                      id="is_tax_entity"
                      checked={formData.is_tax_entity}
                      onCheckedChange={(checked) => setFormData({ ...formData, is_tax_entity: checked })}
                    />
                  </div>
                )}
              </div>

              {/* Contacts Section - Only for new suppliers */}
              {!editingSupplier && (
                <div className="border-t pt-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-medium">Contactos</h3>
                      <p className="text-xs text-muted-foreground">
                        Agrega contactos del proveedor (opcional)
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAddContact}
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Agregar Contacto
                    </Button>
                  </div>

                  <div className="space-y-4">
                    {contacts.map((contact, index) => (
                      <div
                        key={index}
                        className="border rounded-lg p-4 space-y-3 relative"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-muted-foreground">
                            Contacto {index + 1}
                          </span>
                          {contacts.length > 1 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveContact(index)}
                              className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label className="text-xs">Nombre</Label>
                            <Input
                              value={contact.name}
                              onChange={(e) => handleContactChange(index, "name", e.target.value)}
                              placeholder="Nombre del contacto"
                              className="h-9"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Puesto</Label>
                            <Input
                              value={contact.position}
                              onChange={(e) => handleContactChange(index, "position", e.target.value)}
                              placeholder="Puesto"
                              className="h-9"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label className="text-xs">Email</Label>
                            <Input
                              type="email"
                              value={contact.email}
                              onChange={(e) => handleContactChange(index, "email", e.target.value)}
                              placeholder="correo@ejemplo.com"
                              className="h-9"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Teléfono</Label>
                            <Input
                              value={contact.phone}
                              onChange={(e) => handleContactChange(index, "phone", e.target.value)}
                              placeholder="+52 81 8888 8888"
                              className="h-9"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-3 pt-4 border-t mt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsDialogOpen(false);
                  resetForm();
                }}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={createContact.isPending || updateContact.isPending}
              >
                {createContact.isPending || updateContact.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Guardando...
                  </>
                ) : editingSupplier ? (
                  "Actualizar"
                ) : (
                  "Crear Proveedor"
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar proveedor?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. El proveedor será eliminado permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Deactivate Warning Dialog */}
      <AlertDialog open={deactivateDialogOpen} onOpenChange={setDeactivateDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              ¿Desactivar proveedor?
            </AlertDialogTitle>
            <AlertDialogDescription>
              El proveedor será desactivado y eliminado automáticamente en {DAYS_BEFORE_DELETION} días si no se reactiva.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeactivate}>
              Desactivar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Import Dialog */}
      <SuppliersImportDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
      />
    </CatalogosLayout>
  );
};

export default CatalogosProveedores;
