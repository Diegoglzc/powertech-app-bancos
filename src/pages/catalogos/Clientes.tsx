import { useState, useMemo, useEffect } from "react";
import { CatalogosLayout } from "@/components/layout/CatalogosLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { useClients, type Client, type PersonType } from "@/hooks/useClients";
import { 
  useClientContacts, 
  useCreateClientContacts, 
  useUpdateClientContact, 
  useDeleteClientContact 
} from "@/hooks/useClientContacts";
import { Plus, Search, Users, Pencil, Trash2, X, Loader2, AlertCircle, Download, Upload } from "lucide-react";
import { ClientsImportDialog } from "@/components/catalogos/ClientsImportDialog";
import * as XLSX from 'xlsx';
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { getRegimesByPersonType, validateRFC, MEXICAN_STATES } from "@/data/taxRegimes";

interface ContactInfo {
  id?: string; // For existing contacts
  name: string;
  position: string;
  email: string;
  phone: string;
  department: string;
  plant: string;
  isNew?: boolean; // Track if it's a new contact to add
  isDeleted?: boolean; // Track if contact should be deleted
}

interface FormData {
  name: string;
  branch: string;
  rfc: string;
  person_type: PersonType;
  tax_regime: string;
  street: string;
  exterior_number: string;
  interior_number: string;
  neighborhood: string;
  postal_code: string;
  city: string;
  state: string;
  requires_review: boolean;
  requires_counterreceipt: boolean;
  requires_portal_entry: boolean;
}

const initialFormData: FormData = {
  name: "",
  branch: "",
  rfc: "",
  person_type: "moral",
  tax_regime: "",
  street: "",
  exterior_number: "",
  interior_number: "",
  neighborhood: "",
  postal_code: "",
  city: "",
  state: "",
  requires_review: false,
  requires_counterreceipt: false,
  requires_portal_entry: false,
};

const CatalogosClientes = () => {
  const { clients, isLoading, createClient, updateClient, deleteClient } = useClients();
  const createClientContacts = useCreateClientContacts();
  const updateClientContact = useUpdateClientContact();
  const deleteClientContact = useDeleteClientContact();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<string | null>(null);
  const [importDialogOpen, setImportDialogOpen] = useState(false);

  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [contacts, setContacts] = useState<ContactInfo[]>([
    { name: "", position: "", email: "", phone: "", department: "", plant: "", isNew: true }
  ]);

  // Fetch existing contacts when editing a client
  const { data: existingContacts, isLoading: isLoadingContacts } = useClientContacts(
    editingClient?.id || null
  );

  // Load existing contacts into state when they're fetched
  useEffect(() => {
    if (editingClient && existingContacts) {
      const mappedContacts: ContactInfo[] = existingContacts.map(c => ({
        id: c.id,
        name: c.name,
        position: c.position || "",
        email: c.email || "",
        phone: c.phone || "",
        department: c.department || "",
        plant: c.plant || "",
        isNew: false,
        isDeleted: false,
      }));
      
      // Always have at least one contact slot
      if (mappedContacts.length === 0) {
        mappedContacts.push({ name: "", position: "", email: "", phone: "", department: "", plant: "", isNew: true });
      }
      
      setContacts(mappedContacts);
    }
  }, [editingClient, existingContacts]);

  // RFC validation
  const rfcValidation = useMemo(() => {
    return validateRFC(formData.rfc, formData.person_type);
  }, [formData.rfc, formData.person_type]);

  // Get available tax regimes based on person type
  const availableRegimes = useMemo(() => {
    return getRegimesByPersonType(formData.person_type);
  }, [formData.person_type]);

  const filteredClients = clients.filter((client) =>
    client.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    client.branch?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    client.rfc?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const downloadTemplate = () => {
    const templateData = [
      {
        'Nombre': 'EMPRESA EJEMPLO SA DE CV',
        'Planta': 'MONTERREY',
        'RFC': 'EEJ210101AB1',
        'Tipo de Persona': 'moral',
        'Calle': 'AV. CONSTITUCIÓN',
        'Número Exterior': '123',
        'Número Interior': 'A',
        'Colonia': 'CENTRO',
        'Código Postal': '64000',
        'Ciudad': 'MONTERREY',
        'Estado': 'NUEVO LEÓN',
        'Requiere Revisión': 'No',
        'Requiere Contrarrecibo': 'Sí',
        'Requiere Portal': 'No',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    worksheet['!cols'] = [
      { wch: 35 }, { wch: 20 }, { wch: 15 }, { wch: 18 }, { wch: 25 },
      { wch: 15 }, { wch: 15 }, { wch: 20 }, { wch: 15 }, { wch: 20 },
      { wch: 20 }, { wch: 18 }, { wch: 22 }, { wch: 15 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Clientes');
    XLSX.writeFile(workbook, 'plantilla_clientes.xlsx');
    toast.success('Plantilla descargada');
  };

  const resetForm = () => {
    setFormData(initialFormData);
    setContacts([{ name: "", position: "", email: "", phone: "", department: "", plant: "", isNew: true }]);
    setEditingClient(null);
  };

  const handleOpenDialog = (client?: Client) => {
    if (client) {
      setEditingClient(client);
      setFormData({
        name: client.name,
        branch: client.branch || "",
        rfc: client.rfc || "",
        person_type: client.person_type || "moral",
        tax_regime: client.tax_regime || "",
        street: client.street || "",
        exterior_number: client.exterior_number || "",
        interior_number: client.interior_number || "",
        neighborhood: client.neighborhood || "",
        postal_code: client.postal_code || "",
        city: client.city || "",
        state: client.state || "",
        requires_review: client.requires_review,
        requires_counterreceipt: client.requires_counterreceipt,
        requires_portal_entry: client.requires_portal_entry,
      });
      // Contacts will be loaded via the useEffect when existingContacts changes
      setContacts([]);
    } else {
      resetForm();
    }
    setIsDialogOpen(true);
  };

  // When person type changes, reset tax regime if current selection is not valid
  const handlePersonTypeChange = (value: PersonType) => {
    setFormData(prev => {
      const newRegimes = getRegimesByPersonType(value);
      const currentRegimeValid = newRegimes.some(r => r.code === prev.tax_regime);
      return {
        ...prev,
        person_type: value,
        tax_regime: currentRegimeValid ? prev.tax_regime : "",
        rfc: "", // Reset RFC when changing person type
      };
    });
  };

  const handleContactChange = (index: number, field: 'name' | 'position' | 'email' | 'phone' | 'department' | 'plant', value: string) => {
    setContacts(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleAddContact = () => {
    setContacts([...contacts, { name: "", position: "", email: "", phone: "", department: "", plant: "", isNew: true }]);
  };

  const handleRemoveContact = (index: number) => {
    const contact = contacts[index];
    if (contact.id && !contact.isNew) {
      // Mark existing contact for deletion instead of removing from array
      setContacts(prev => {
        const updated = [...prev];
        updated[index] = { ...updated[index], isDeleted: true };
        return updated;
      });
    } else {
      // Remove new contact from array
      if (contacts.filter(c => !c.isDeleted).length > 1) {
        setContacts(contacts.filter((_, i) => i !== index));
      }
    }
  };

  const visibleContacts = contacts.filter(c => !c.isDeleted);

  const hasValidContact = visibleContacts.some((c) => c.name.trim() !== "");
  const canSubmit = formData.name.trim() && 
    (editingClient ? true : hasValidContact) && 
    rfcValidation.valid;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!canSubmit) {
      if (!rfcValidation.valid) {
        toast.error(rfcValidation.message);
      } else {
        toast.error("Agrega al menos un contacto con nombre");
      }
      return;
    }

    if (editingClient) {
      // Handle contact updates, creates, and deletes
      const contactsToDelete = contacts.filter(c => c.id && c.isDeleted);
      const contactsToUpdate = contacts.filter(c => c.id && !c.isNew && !c.isDeleted && c.name.trim());
      const contactsToCreate = contacts.filter(c => c.isNew && !c.isDeleted && c.name.trim());

      // Delete marked contacts
      for (const contact of contactsToDelete) {
        if (contact.id) {
          await deleteClientContact.mutateAsync({ id: contact.id, clientId: editingClient.id });
        }
      }

      // Update existing contacts
      for (const contact of contactsToUpdate) {
        if (contact.id) {
          await updateClientContact.mutateAsync({
            id: contact.id,
            clientId: editingClient.id,
            name: contact.name,
            position: contact.position || null,
            email: contact.email || null,
            phone: contact.phone || null,
            department: contact.department || null,
            plant: contact.plant || null,
          });
        }
      }

      // Create new contacts
      if (contactsToCreate.length > 0) {
        await createClientContacts.mutateAsync(
          contactsToCreate.map(c => ({
            client_id: editingClient.id,
            name: c.name,
            position: c.position || null,
            email: c.email || null,
            phone: c.phone || null,
            department: c.department || null,
            plant: c.plant || null,
          }))
        );
      }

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
        onSuccess: async (newClient) => {
          // Create contacts for the new client - await to ensure they save
          const validContacts = contacts.filter(c => c.name.trim() && !c.isDeleted);
          if (validContacts.length > 0) {
            try {
              await createClientContacts.mutateAsync(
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
              toast.success(`${validContacts.length} contacto(s) guardado(s)`);
            } catch (error) {
              console.error('Error saving contacts:', error);
              toast.error('Error al guardar los contactos del cliente');
            }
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
        <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-4">
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Clientes ({filteredClients.length})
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
              Nuevo Cliente
            </Button>
          </div>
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
                    <TableHead>Tipo</TableHead>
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
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {client.person_type === 'fisica' ? 'Física' : 'Moral'}
                        </Badge>
                      </TableCell>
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
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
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

                {/* Person Type */}
                <div className="space-y-3">
                  <Label>Tipo de Persona *</Label>
                  <RadioGroup
                    value={formData.person_type}
                    onValueChange={(value) => handlePersonTypeChange(value as PersonType)}
                    className="flex gap-6"
                  >
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="moral" id="moral" />
                      <Label htmlFor="moral" className="cursor-pointer">Persona Moral</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="fisica" id="fisica" />
                      <Label htmlFor="fisica" className="cursor-pointer">Persona Física</Label>
                    </div>
                  </RadioGroup>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* RFC */}
                  <div className="space-y-2">
                    <Label htmlFor="rfc">
                      RFC {formData.person_type === 'fisica' ? '(13 caracteres)' : '(12 caracteres)'}
                    </Label>
                    <Input
                      id="rfc"
                      value={formData.rfc}
                      onChange={(e) => setFormData({ ...formData, rfc: e.target.value.toUpperCase() })}
                      placeholder={formData.person_type === 'fisica' ? 'AAAA000000XXX' : 'AAA000000XXX'}
                      maxLength={formData.person_type === 'fisica' ? 13 : 12}
                      className={!rfcValidation.valid ? 'border-destructive' : ''}
                    />
                    {!rfcValidation.valid && (
                      <p className="text-xs text-destructive flex items-center gap-1">
                        <AlertCircle className="h-3 w-3" />
                        {rfcValidation.message}
                      </p>
                    )}
                  </div>

                  {/* Tax Regime */}
                  <div className="space-y-2">
                    <Label htmlFor="tax_regime">Régimen Fiscal</Label>
                    <Select
                      value={formData.tax_regime}
                      onValueChange={(value) => setFormData({ ...formData, tax_regime: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar régimen fiscal" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableRegimes.map((regime) => (
                          <SelectItem key={regime.code} value={regime.code}>
                            {regime.code} - {regime.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Fiscal Address Section */}
              <div className="border rounded-lg p-4 space-y-4">
                <h3 className="font-medium">Domicilio Fiscal</h3>
                
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="street">Calle</Label>
                    <Input
                      id="street"
                      value={formData.street}
                      onChange={(e) => setFormData({ ...formData, street: e.target.value })}
                      placeholder="Nombre de la calle"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="exterior_number">Número Exterior</Label>
                    <Input
                      id="exterior_number"
                      value={formData.exterior_number}
                      onChange={(e) => setFormData({ ...formData, exterior_number: e.target.value })}
                      placeholder="No. Ext"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="interior_number">Número Interior</Label>
                    <Input
                      id="interior_number"
                      value={formData.interior_number}
                      onChange={(e) => setFormData({ ...formData, interior_number: e.target.value })}
                      placeholder="No. Int (opcional)"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="postal_code">Código Postal</Label>
                    <Input
                      id="postal_code"
                      value={formData.postal_code}
                      onChange={(e) => setFormData({ ...formData, postal_code: e.target.value })}
                      placeholder="C.P."
                      maxLength={5}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="neighborhood">Colonia</Label>
                    <Input
                      id="neighborhood"
                      value={formData.neighborhood}
                      onChange={(e) => setFormData({ ...formData, neighborhood: e.target.value })}
                      placeholder="Colonia"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="city">Ciudad</Label>
                    <Input
                      id="city"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      placeholder="Ciudad o Municipio"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="state">Estado</Label>
                    <Select
                      value={formData.state}
                      onValueChange={(value) => setFormData({ ...formData, state: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar estado" />
                      </SelectTrigger>
                      <SelectContent>
                        {MEXICAN_STATES.map((state) => (
                          <SelectItem key={state} value={state}>
                            {state}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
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

              {/* Contacts Section */}
              <div className="border-t pt-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-medium">Contactos</h3>
                    <p className="text-xs text-muted-foreground">
                      {editingClient ? "Gestiona los contactos del cliente" : "Se requiere al menos un contacto con nombre"}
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

                {isLoadingContacts && editingClient ? (
                  <div className="border border-dashed rounded-lg p-6 text-center text-muted-foreground">
                    <Loader2 className="h-6 w-6 mx-auto animate-spin mb-2" />
                    <p className="text-sm">Cargando contactos...</p>
                  </div>
                ) : visibleContacts.length === 0 ? (
                  <div className="border border-dashed rounded-lg p-6 text-center text-muted-foreground">
                    <p className="text-sm">No hay contactos agregados.</p>
                    <p className="text-xs mt-1">Haz clic en "Agregar Contacto" para añadir uno.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {contacts.map((contact, index) => {
                      if (contact.isDeleted) return null;
                      return (
                        <div
                          key={contact.id || `new-${index}`}
                          className="border rounded-lg p-4 space-y-3 relative"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-muted-foreground">
                              Contacto {visibleContacts.indexOf(contact) + 1}
                              {contact.isNew && <Badge variant="outline" className="ml-2 text-xs">Nuevo</Badge>}
                            </span>
                            {visibleContacts.length > 1 || editingClient ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveContact(index)}
                                className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            ) : null}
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
                      );
                    })}
                  </div>
                )}
              </div>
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

      {/* Import Dialog */}
      <ClientsImportDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
      />
    </CatalogosLayout>
  );
};

export default CatalogosClientes;
