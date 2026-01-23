import { useState } from "react";
import { CatalogosLayout } from "@/components/layout/CatalogosLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
import { useClients, type Client } from "@/hooks/useClients";
import { useCreateClientContacts } from "@/hooks/useClientContacts";
import { Plus, Search, Users, Pencil, Trash2, X, Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

interface ContactInfo {
  name: string;
  position: string;
  email: string;
  phone: string;
  department: string;
  plant: string;
}

const CatalogosClientes = () => {
  const { clients, isLoading, createClient, updateClient, deleteClient } = useClients();
  const createClientContacts = useCreateClientContacts();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: "",
    branch: "",
    rfc: "",
    email: "",
    phone: "",
    requires_review: false,
    requires_counterreceipt: false,
    requires_portal_entry: false,
  });

  const [contacts, setContacts] = useState<ContactInfo[]>([
    { name: "", position: "", email: "", phone: "", department: "", plant: "" }
  ]);

  const filteredClients = clients.filter((client) =>
    client.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    client.branch?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    client.rfc?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const resetForm = () => {
    setFormData({
      name: "",
      branch: "",
      rfc: "",
      email: "",
      phone: "",
      requires_review: false,
      requires_counterreceipt: false,
      requires_portal_entry: false,
    });
    setContacts([{ name: "", position: "", email: "", phone: "", department: "", plant: "" }]);
    setEditingClient(null);
  };

  const handleOpenDialog = (client?: Client) => {
    if (client) {
      setEditingClient(client);
      setFormData({
        name: client.name,
        branch: client.branch || "",
        rfc: client.rfc || "",
        email: client.email || "",
        phone: client.phone || "",
        requires_review: client.requires_review,
        requires_counterreceipt: client.requires_counterreceipt,
        requires_portal_entry: client.requires_portal_entry,
      });
      setContacts([{ name: "", position: "", email: "", phone: "", department: "", plant: "" }]);
    } else {
      resetForm();
    }
    setIsDialogOpen(true);
  };

  const handleContactChange = (index: number, field: keyof ContactInfo, value: string) => {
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

  const hasValidContact = contacts.some((c) => c.name.trim() !== "");
  const canSubmit = formData.name.trim() && (editingClient || hasValidContact);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!canSubmit) {
      toast.error("Agrega al menos un contacto con nombre");
      return;
    }

    if (editingClient) {
      updateClient.mutate(
        { ...formData, id: editingClient.id },
        {
          onSuccess: () => {
            setIsDialogOpen(false);
            resetForm();
          },
        }
      );
    } else {
      createClient.mutate(formData, {
        onSuccess: (newClient) => {
          // Create contacts for the new client
          const validContacts = contacts.filter(c => c.name.trim());
          if (validContacts.length > 0) {
            createClientContacts.mutate(
              validContacts.map(c => ({
                client_id: newClient.id,
                name: c.name,
                position: c.position || null,
                email: c.email || null,
                phone: c.phone || null,
                department: c.department || null,
                plant: c.plant || null,
              }))
            );
          }
          setIsDialogOpen(false);
          resetForm();
        },
      });
    }
  };

  const handleDeleteClick = (id: string) => {
    setClientToDelete(id);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (clientToDelete) {
      deleteClient.mutate(clientToDelete, {
        onSuccess: () => {
          setDeleteDialogOpen(false);
          setClientToDelete(null);
        },
      });
    }
  };

  if (isLoading) {
    return (
      <CatalogosLayout title="Clientes" subtitle="Catálogo de clientes de la empresa">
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
    <CatalogosLayout title="Clientes" subtitle="Catálogo de clientes de la empresa">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Clientes ({filteredClients.length})
          </CardTitle>
          <Button onClick={() => handleOpenDialog()}>
            <Plus className="h-4 w-4 mr-2" />
            Nuevo Cliente
          </Button>
        </CardHeader>
        <CardContent>
          {/* Search */}
          <div className="flex gap-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nombre, planta o RFC..."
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
          {filteredClients.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>{clients.length === 0 ? "No hay clientes registrados" : "No se encontraron clientes"}</p>
              {clients.length === 0 && (
                <Button onClick={() => handleOpenDialog()} className="mt-4">
                  <Plus className="h-4 w-4 mr-2" />
                  Registrar primer cliente
                </Button>
              )}
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Planta</TableHead>
                    <TableHead>RFC</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Condiciones</TableHead>
                    <TableHead className="w-[100px]">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredClients.map((client) => (
                    <TableRow key={client.id}>
                      <TableCell className="font-medium">{client.name}</TableCell>
                      <TableCell>{client.branch || "-"}</TableCell>
                      <TableCell>{client.rfc || "-"}</TableCell>
                      <TableCell>{client.email || "-"}</TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {client.requires_review && (
                            <Badge variant="outline" className="text-xs">Revisión</Badge>
                          )}
                          {client.requires_counterreceipt && (
                            <Badge variant="outline" className="text-xs">Contrarrecibo</Badge>
                          )}
                          {client.requires_portal_entry && (
                            <Badge variant="outline" className="text-xs">Portal</Badge>
                          )}
                          {!client.requires_review && !client.requires_counterreceipt && !client.requires_portal_entry && (
                            <span className="text-muted-foreground text-sm">Sin condiciones</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleOpenDialog(client)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteClick(client.id)}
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
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              {editingClient ? "Editar Cliente" : "Nuevo Cliente"}
            </DialogTitle>
            <DialogDescription>
              {editingClient
                ? "Modifica los datos del cliente"
                : "Ingresa la información del cliente y sus contactos"}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="flex-1 overflow-hidden flex flex-col">
            <div className="flex-1 overflow-y-auto space-y-6 px-1">
              {/* Client Info Section */}
              <div className="space-y-4">
                <h3 className="font-medium">Información del Cliente</h3>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Nombre del Cliente *</Label>
                    <Input
                      id="name"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Nombre del cliente"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="branch">Sucursal/Planta</Label>
                    <Input
                      id="branch"
                      value={formData.branch}
                      onChange={(e) => setFormData({ ...formData, branch: e.target.value })}
                      placeholder="Planta o ubicación"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="rfc">RFC</Label>
                    <Input
                      id="rfc"
                      value={formData.rfc}
                      onChange={(e) => setFormData({ ...formData, rfc: e.target.value })}
                      placeholder="RFC del cliente"
                    />
                  </div>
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
                </div>
              </div>

              {/* Special Conditions */}
              <div className="border rounded-lg p-4 space-y-4">
                <h3 className="font-medium">Condiciones Especiales</h3>
                
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="requires_counterreceipt" className="font-medium">Requiere Contrarrecibo</Label>
                    <p className="text-sm text-muted-foreground">Cliente solicita contrarrecibo para proceso de pago</p>
                  </div>
                  <Switch
                    id="requires_counterreceipt"
                    checked={formData.requires_counterreceipt}
                    onCheckedChange={(checked) => setFormData({ ...formData, requires_counterreceipt: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="requires_review" className="font-medium">Requiere Revisión Previa</Label>
                    <p className="text-sm text-muted-foreground">Factura debe ser revisada antes de envío</p>
                  </div>
                  <Switch
                    id="requires_review"
                    checked={formData.requires_review}
                    onCheckedChange={(checked) => setFormData({ ...formData, requires_review: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="requires_portal_entry" className="font-medium">Requiere Ingreso a Portal</Label>
                    <p className="text-sm text-muted-foreground">Cliente tiene portal propio para facturas</p>
                  </div>
                  <Switch
                    id="requires_portal_entry"
                    checked={formData.requires_portal_entry}
                    onCheckedChange={(checked) => setFormData({ ...formData, requires_portal_entry: checked })}
                  />
                </div>
              </div>

              {/* Contacts Section - Only for new clients */}
              {!editingClient && (
                <div className="border-t pt-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-medium">Contactos</h3>
                      <p className="text-xs text-muted-foreground">
                        Se requiere al menos un contacto con nombre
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

                  {contacts.length === 0 ? (
                    <div className="border border-dashed rounded-lg p-6 text-center text-muted-foreground">
                      <p className="text-sm">No hay contactos agregados.</p>
                      <p className="text-xs mt-1">Haz clic en "Agregar Contacto" para añadir uno.</p>
                    </div>
                  ) : (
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
                              <Label className="text-xs">Nombre *</Label>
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

                          <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <Label className="text-xs">Departamento</Label>
                              <Input
                                value={contact.department}
                                onChange={(e) => handleContactChange(index, "department", e.target.value)}
                                placeholder="Departamento"
                                className="h-9"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs">Planta</Label>
                              <Input
                                value={contact.plant}
                                onChange={(e) => handleContactChange(index, "plant", e.target.value)}
                                placeholder="Planta"
                                className="h-9"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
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
                disabled={createClient.isPending || updateClient.isPending || !canSubmit}
                title={!hasValidContact && !editingClient ? "Agrega al menos un contacto con nombre" : undefined}
              >
                {createClient.isPending || updateClient.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Guardando...
                  </>
                ) : editingClient ? (
                  "Actualizar"
                ) : (
                  "Crear Cliente"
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
            <AlertDialogTitle>¿Eliminar cliente?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. El cliente y todos sus contactos serán eliminados permanentemente.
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
    </CatalogosLayout>
  );
};

export default CatalogosClientes;
