import { useState, useMemo, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useClients, type PersonType } from "@/hooks/useClients";
import { useCreateClientContacts } from "@/hooks/useClientContacts";
import { useCreateContact } from "@/hooks/useContacts";
import { Plus, Trash2, Loader2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { getRegimesByPersonType, validateRFC, MEXICAN_STATES } from "@/data/taxRegimes";

interface ContactInfo {
  name: string;
  position: string;
  email: string;
  phone: string;
  department: string;
  plant: string;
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

interface ClientFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialName?: string;
  onClientCreated?: (clientId: string) => void;
}

export function ClientFormDialog({
  open,
  onOpenChange,
  initialName = "",
  onClientCreated,
}: ClientFormDialogProps) {
  const { createClient } = useClients();
  const createClientContacts = useCreateClientContacts();
  const createContact = useCreateContact();

  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [contacts, setContacts] = useState<ContactInfo[]>([
    { name: "", position: "", email: "", phone: "", department: "", plant: "" }
  ]);

  // Reset form when dialog opens
  useEffect(() => {
    if (open) {
      setFormData({
        ...initialFormData,
        name: initialName,
      });
      setContacts([{ name: "", position: "", email: "", phone: "", department: "", plant: "" }]);
    }
  }, [open, initialName]);

  // RFC validation
  const rfcValidation = useMemo(() => {
    return validateRFC(formData.rfc, formData.person_type);
  }, [formData.rfc, formData.person_type]);

  // Get available tax regimes based on person type
  const availableRegimes = useMemo(() => {
    return getRegimesByPersonType(formData.person_type);
  }, [formData.person_type]);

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
  const canSubmit = formData.name.trim() && hasValidContact && rfcValidation.valid;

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

    createClient.mutate(formData, {
      onSuccess: (newClient) => {
        // Create contacts for the new client in client_contacts table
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
        
        // Also create a contact entry in the contacts table for backward compatibility
        // This ensures the client appears in movement dropdowns
        createContact.mutate({
          name: formData.name,
          type: 'client',
          rfc: formData.rfc || null,
          requires_review: formData.requires_review,
          requires_counterreceipt: formData.requires_counterreceipt,
          requires_portal_entry: formData.requires_portal_entry,
        }, {
          onSuccess: (createdContact) => {
            onOpenChange(false);
            // Return the contact ID for use in movement forms
            if (createdContact) {
              onClientCreated?.(createdContact.id);
            }
          },
          onError: () => {
            // Even if contact creation fails, client was created successfully
            onOpenChange(false);
            onClientCreated?.(newClient.id);
          }
        });
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Nuevo Cliente</DialogTitle>
          <DialogDescription>
            Ingresa la información del cliente y sus contactos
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
          </div>

          {/* Footer */}
          <DialogFooter className="flex-shrink-0 pt-4 border-t mt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={createClient.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={createClient.isPending || !canSubmit}
              title={!hasValidContact ? "Agrega al menos un contacto con nombre" : undefined}
            >
              {createClient.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Creando...
                </>
              ) : (
                "Crear Cliente"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
