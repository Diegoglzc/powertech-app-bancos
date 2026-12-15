import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";
import { useCreateCollaborator } from "@/hooks/useCollaborators";
import { useBranches, useCreateBranch } from "@/hooks/useBranches";
import { toast } from "sonner";

interface CollaboratorFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultName?: string;
  defaultBranchId?: string;
  defaultIsSeller?: boolean;
  onSuccess?: () => void;
}

export const CollaboratorFormDialog = ({
  open,
  onOpenChange,
  defaultName = "",
  defaultBranchId = "",
  defaultIsSeller = false,
  onSuccess,
}: CollaboratorFormDialogProps) => {
  const { data: branches = [] } = useBranches();
  const createCollaborator = useCreateCollaborator();
  const createBranch = useCreateBranch();

  const [formData, setFormData] = useState({
    name: "",
    branch_id: "",
    payment_scheme: "quincenal" as "semanal" | "quincenal",
    manages_petty_cash: false,
    uses_travel_expenses: false,
    is_seller: false,
    email: "",
    phone: "",
    position: "",
    department: "",
  });

  const [isNewBranchDialogOpen, setIsNewBranchDialogOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState("");

  useEffect(() => {
    if (open) {
      setFormData({
        name: defaultName,
        branch_id: defaultBranchId,
        payment_scheme: "quincenal",
        manages_petty_cash: false,
        uses_travel_expenses: false,
        is_seller: defaultIsSeller,
        email: "",
        phone: "",
        position: "",
        department: "",
      });
    }
  }, [open, defaultName, defaultBranchId, defaultIsSeller]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.branch_id) {
      toast.error("Nombre y sucursal son requeridos");
      return;
    }

    createCollaborator.mutate(formData, {
      onSuccess: () => {
        onOpenChange(false);
        onSuccess?.();
      },
    });
  };

  const handleCreateBranch = () => {
    if (!newBranchName.trim()) return;
    createBranch.mutate(newBranchName.trim(), {
      onSuccess: (newBranch: any) => {
        setFormData((prev) => ({ ...prev, branch_id: newBranch.id }));
        setIsNewBranchDialogOpen(false);
        setNewBranchName("");
      },
    });
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Nuevo Colaborador</DialogTitle>
            <DialogDescription>
              Registra un nuevo colaborador de la empresa
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex-1 overflow-hidden flex flex-col">
            <div className="flex-1 overflow-y-auto space-y-6 px-1">
              {/* Basic Info */}
              <div className="space-y-4">
                <h3 className="font-medium">Información Básica</h3>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="collab-name">Nombre *</Label>
                    <Input
                      id="collab-name"
                      placeholder="Nombre del colaborador"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="collab-branch">Sucursal *</Label>
                    <Select
                      value={formData.branch_id}
                      onValueChange={(v) => {
                        if (v === "__new__") {
                          setIsNewBranchDialogOpen(true);
                        } else {
                          setFormData({ ...formData, branch_id: v });
                        }
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecciona sucursal" />
                      </SelectTrigger>
                      <SelectContent>
                        {branches.map((branch) => (
                          <SelectItem key={branch.id} value={branch.id}>
                            {branch.name}
                          </SelectItem>
                        ))}
                        <SelectItem value="__new__" className="text-primary">
                          + Crear nueva sucursal
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="collab-payment">Esquema de Pago</Label>
                    <Select
                      value={formData.payment_scheme}
                      onValueChange={(v) =>
                        setFormData({
                          ...formData,
                          payment_scheme: v as "semanal" | "quincenal",
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="quincenal">Quincenal</SelectItem>
                        <SelectItem value="semanal">Semanal</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="collab-position">Puesto</Label>
                    <Input
                      id="collab-position"
                      placeholder="Puesto o cargo"
                      value={formData.position}
                      onChange={(e) =>
                        setFormData({ ...formData, position: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="collab-email">Email</Label>
                    <Input
                      id="collab-email"
                      type="email"
                      placeholder="correo@ejemplo.com"
                      value={formData.email}
                      onChange={(e) =>
                        setFormData({ ...formData, email: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="collab-phone">Teléfono</Label>
                    <Input
                      id="collab-phone"
                      placeholder="Teléfono"
                      value={formData.phone}
                      onChange={(e) =>
                        setFormData({ ...formData, phone: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="collab-department">Departamento</Label>
                  <Input
                    id="collab-department"
                    placeholder="Departamento"
                    value={formData.department}
                    onChange={(e) =>
                      setFormData({ ...formData, department: e.target.value })
                    }
                  />
                </div>
              </div>

              {/* Permissions */}
              <div className="border rounded-lg p-4 space-y-4">
                <h3 className="font-medium">Permisos y Banderas</h3>

                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="collab-is_seller" className="font-medium">
                      Es Vendedor
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Aparecerá en selectores de vendedor en Cobranza
                    </p>
                  </div>
                  <Switch
                    id="collab-is_seller"
                    checked={formData.is_seller}
                    onCheckedChange={(checked) =>
                      setFormData({ ...formData, is_seller: checked })
                    }
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="collab-petty_cash" className="font-medium">
                      Gestiona Caja Chica
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Puede aparecer en movimientos de Caja Chica
                    </p>
                  </div>
                  <Switch
                    id="collab-petty_cash"
                    checked={formData.manages_petty_cash}
                    onCheckedChange={(checked) =>
                      setFormData({ ...formData, manages_petty_cash: checked })
                    }
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="collab-travel" className="font-medium">
                      Utiliza Viáticos
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Puede aparecer en movimientos de Viáticos
                    </p>
                  </div>
                  <Switch
                    id="collab-travel"
                    checked={formData.uses_travel_expenses}
                    onCheckedChange={(checked) =>
                      setFormData({ ...formData, uses_travel_expenses: checked })
                    }
                  />
                </div>
              </div>
            </div>

            <DialogFooter className="pt-4 border-t mt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={createCollaborator.isPending}>
                {createCollaborator.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  "Crear Colaborador"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Branch Dialog */}
      <Dialog open={isNewBranchDialogOpen} onOpenChange={setIsNewBranchDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Nueva Sucursal</DialogTitle>
            <DialogDescription>
              Crea una nueva sucursal para asignar al colaborador
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nombre de la sucursal</Label>
              <Input
                value={newBranchName}
                onChange={(e) => setNewBranchName(e.target.value)}
                placeholder="Nombre de la sucursal"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleCreateBranch();
                  }
                }}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setIsNewBranchDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                onClick={handleCreateBranch}
                disabled={!newBranchName.trim() || createBranch.isPending}
              >
                {createBranch.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : null}
                Crear
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
