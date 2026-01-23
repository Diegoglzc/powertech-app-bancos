import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import { useBranches } from "@/hooks/useBranches";
import { useCreateContact } from "@/hooks/useContacts";
import { Loader2, Plus, Trash2 } from "lucide-react";

interface ContactInfo {
  name: string;
  position: string;
  email: string;
  phone: string;
  department: string;
  plant: string;
}

interface InlineClientFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialName?: string;
  onClientCreated: (clientId: string) => void;
}

export function InlineClientForm({
  open,
  onOpenChange,
  initialName = "",
  onClientCreated,
}: InlineClientFormProps) {
  const { data: branches = [] } = useBranches();
  const createContact = useCreateContact();

  const [formData, setFormData] = useState({
    name: initialName,
    branch: "",
    rfc: "",
    email: "",
    phone: "",
    requires_review: false,
    requires_counterreceipt: false,
    requires_portal_entry: false,
  });

  const [contacts, setContacts] = useState<ContactInfo[]>([]);

  const handleAddContact = () => {
    setContacts([
      ...contacts,
      { name: "", position: "", email: "", phone: "", department: "", plant: "" },
    ]);
  };

  const handleRemoveContact = (index: number) => {
    setContacts(contacts.filter((_, i) => i !== index));
  };

  const handleContactChange = (
    index: number,
    field: keyof ContactInfo,
    value: string
  ) => {
    const updated = [...contacts];
    updated[index] = { ...updated[index], [field]: value };
    setContacts(updated);
  };

  // Reset form when dialog opens with initial name
  useEffect(() => {
    if (open) {
      setFormData({
        name: initialName,
        branch: "",
        rfc: "",
        email: "",
        phone: "",
        requires_review: false,
        requires_counterreceipt: false,
        requires_portal_entry: false,
      });
      setContacts([]);
    }
  }, [open, initialName]);

  // Validation: at least one contact with name
  const hasValidContact = contacts.some((c) => c.name.trim() !== "");
  const canSubmit = formData.name.trim() && hasValidContact;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!canSubmit) return;

    createContact.mutate(
      {
        name: formData.name.trim().toUpperCase(),
        type: "client",
        rfc: formData.rfc.trim().toUpperCase() || undefined,
        email: formData.email.trim().toLowerCase() || undefined,
        phone: formData.phone.trim() || undefined,
        requires_review: formData.requires_review,
        requires_counterreceipt: formData.requires_counterreceipt,
        requires_portal_entry: formData.requires_portal_entry,
      },
      {
        onSuccess: (newContact) => {
          onOpenChange(false);
          onClientCreated(newContact.id);
        },
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader className="flex-shrink-0">
          <DialogTitle>Nuevo Cliente</DialogTitle>
          <DialogDescription>
            Ingresa la información del cliente y sus contactos
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto pr-2">
            <div className="space-y-4 pb-4">
              <h3 className="font-medium">Información del Cliente</h3>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="client-name">Nombre del Cliente</Label>
                <Input
                  id="client-name"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  placeholder="Nombre del cliente"
                  required
                  className="border-primary/50"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="client-branch">Sucursal</Label>
                <Select
                  value={formData.branch}
                  onValueChange={(value) =>
                    setFormData({ ...formData, branch: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona una sucursal" />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((branch) => (
                      <SelectItem key={branch.id} value={branch.id}>
                        {branch.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="client-rfc">RFC</Label>
                <Input
                  id="client-rfc"
                  value={formData.rfc}
                  onChange={(e) =>
                    setFormData({ ...formData, rfc: e.target.value })
                  }
                  placeholder="ABC123456XYZ"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="client-address">Dirección</Label>
                <Input
                  id="client-address"
                  placeholder="Av. Principal #123"
                  disabled
                />
              </div>
            </div>

            {/* Special Conditions */}
            <div className="border rounded-lg p-4 space-y-3">
              <h4 className="font-medium">Condiciones Especiales</h4>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-sm">Requiere Contrarrecibo</p>
                    <p className="text-xs text-muted-foreground">
                      Cliente solicita contrarrecibo para proceso de pago
                    </p>
                  </div>
                  <Switch
                    checked={formData.requires_counterreceipt}
                    onCheckedChange={(checked) =>
                      setFormData({
                        ...formData,
                        requires_counterreceipt: checked,
                      })
                    }
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-sm">Requiere Revisión Previa</p>
                    <p className="text-xs text-muted-foreground">
                      Factura debe ser revisada antes de envío
                    </p>
                  </div>
                  <Switch
                    checked={formData.requires_review}
                    onCheckedChange={(checked) =>
                      setFormData({
                        ...formData,
                        requires_review: checked,
                      })
                    }
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-sm">Requiere Ingreso a Portal</p>
                    <p className="text-xs text-muted-foreground">
                      Cliente tiene portal propio para facturas
                    </p>
                  </div>
                  <Switch
                    checked={formData.requires_portal_entry}
                    onCheckedChange={(checked) =>
                      setFormData({
                        ...formData,
                        requires_portal_entry: checked,
                      })
                    }
                  />
                </div>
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
                  <Plus className="h-4 w-4 mr-2" />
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
                      className="border rounded-lg p-4 space-y-4 bg-muted/30"
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="font-medium text-sm">
                          Contacto {index + 1}
                        </h4>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRemoveContact(index)}
                          className="h-8 w-8 text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Nombre</Label>
                          <Input
                            value={contact.name}
                            onChange={(e) =>
                              handleContactChange(index, "name", e.target.value)
                            }
                            placeholder="Roberto Sánchez"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Puesto</Label>
                          <Input
                            value={contact.position}
                            onChange={(e) =>
                              handleContactChange(index, "position", e.target.value)
                            }
                            placeholder="Gerente de Compras"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Email</Label>
                          <Input
                            type="email"
                            value={contact.email}
                            onChange={(e) =>
                              handleContactChange(index, "email", e.target.value)
                            }
                            placeholder="contacto@empresa.com"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Teléfono</Label>
                          <Input
                            value={contact.phone}
                            onChange={(e) =>
                              handleContactChange(index, "phone", e.target.value)
                            }
                            placeholder="+52 81 8888 8888"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Departamento</Label>
                          <Input
                            value={contact.department}
                            onChange={(e) =>
                              handleContactChange(index, "department", e.target.value)
                            }
                            placeholder="Compras"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Planta</Label>
                          <Input
                            value={contact.plant}
                            onChange={(e) =>
                              handleContactChange(index, "plant", e.target.value)
                            }
                            placeholder="Monterrey"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            </div>
          </div>

          <DialogFooter className="flex-shrink-0 pt-4 border-t mt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={createContact.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={createContact.isPending || !canSubmit}
              title={!hasValidContact ? "Agrega al menos un contacto con nombre" : undefined}
            >
              {createContact.isPending ? (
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
