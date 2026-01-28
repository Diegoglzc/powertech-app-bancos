import { useState } from "react";
import { CobranzaLayout } from "@/components/layout/CobranzaLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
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
  DialogFooter,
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
import { Plus, Search, Users, Pencil, Trash2, X, FileText, Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { generateClientAccountStatement } from "@/utils/generateClientAccountStatement";
import { useCompanySettings } from "@/hooks/useCompanySettings";

const Clientes = () => {
  const { clients, isLoading, createClient, updateClient, deleteClient } = useClients();
  const { settings: companySettings } = useCompanySettings();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<string | null>(null);
  const [generatingPdfFor, setGeneratingPdfFor] = useState<string | null>(null);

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
    } else {
      resetForm();
    }
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) return;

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
        onSuccess: () => {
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

  const handleGenerateAccountStatement = async (client: Client) => {
    setGeneratingPdfFor(client.id);
    try {
      // Get logo
      let logoBase64: string | undefined;
      const logoUrl = companySettings?.logo_url || '/lovable-uploads/logo-power-tech.png';
      
      try {
        const response = await fetch(logoUrl);
        const blob = await response.blob();
        logoBase64 = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
      } catch (logoError) {
        console.error('Error loading logo:', logoError);
      }

      const fileName = await generateClientAccountStatement(client.id, client.name, logoBase64);
      toast.success(`Estado de cuenta generado: ${fileName}`);
    } catch (error: any) {
      console.error('Error generating account statement:', error);
      toast.error('Error al generar estado de cuenta');
    } finally {
      setGeneratingPdfFor(null);
    }
  };

  if (isLoading) {
    return (
      <CobranzaLayout title="Clientes" subtitle="Catálogo de clientes de cobranza">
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
      </CobranzaLayout>
    );
  }

  return (
    <CobranzaLayout title="Clientes" subtitle="Catálogo de clientes de cobranza">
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
                    <TableHead className="w-[130px]">Acciones</TableHead>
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
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Generar Estado de Cuenta"
                            onClick={() => handleGenerateAccountStatement(client)}
                            disabled={generatingPdfFor === client.id}
                          >
                            {generatingPdfFor === client.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <FileText className="h-4 w-4 text-primary" />
                            )}
                          </Button>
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
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingClient ? "Editar Cliente" : "Nuevo Cliente"}
            </DialogTitle>
            <DialogDescription>
              {editingClient
                ? "Modifica los datos del cliente"
                : "Registra un nuevo cliente para cobranza"}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Nombre *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Nombre del cliente"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="branch">Planta</Label>
                <Input
                  id="branch"
                  value={formData.branch}
                  onChange={(e) => setFormData({ ...formData, branch: e.target.value })}
                  placeholder="Planta o ubicación"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="rfc">RFC</Label>
                <Input
                  id="rfc"
                  value={formData.rfc}
                  onChange={(e) => setFormData({ ...formData, rfc: e.target.value })}
                  placeholder="RFC del cliente"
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

            <div className="space-y-3">
              <Label>Condiciones Especiales</Label>
              <div className="space-y-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="requires_review"
                    checked={formData.requires_review}
                    onCheckedChange={(checked) =>
                      setFormData({ ...formData, requires_review: checked === true })
                    }
                  />
                  <Label htmlFor="requires_review" className="cursor-pointer">
                    Requiere revisión previa
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="requires_counterreceipt"
                    checked={formData.requires_counterreceipt}
                    onCheckedChange={(checked) =>
                      setFormData({ ...formData, requires_counterreceipt: checked === true })
                    }
                  />
                  <Label htmlFor="requires_counterreceipt" className="cursor-pointer">
                    Requiere contrarrecibo
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="requires_portal_entry"
                    checked={formData.requires_portal_entry}
                    onCheckedChange={(checked) =>
                      setFormData({ ...formData, requires_portal_entry: checked === true })
                    }
                  />
                  <Label htmlFor="requires_portal_entry" className="cursor-pointer">
                    Requiere ingreso a portal
                  </Label>
                </div>
              </div>
            </div>

            <DialogFooter>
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
                disabled={createClient.isPending || updateClient.isPending}
              >
                {createClient.isPending || updateClient.isPending
                  ? "Guardando..."
                  : editingClient
                  ? "Actualizar"
                  : "Crear"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar cliente?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. El cliente será eliminado permanentemente.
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
    </CobranzaLayout>
  );
};

export default Clientes;
