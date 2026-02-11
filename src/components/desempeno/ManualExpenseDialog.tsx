import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface ManualExpenseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  year: number;
  month: number;
  onSuccess: () => void;
}

export const ManualExpenseDialog = ({
  open,
  onOpenChange,
  year,
  month,
  onSuccess,
}: ManualExpenseDialogProps) => {
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([]);
  const [sellers, setSellers] = useState<Array<{ id: string; name: string }>>([]);
  const [isSaving, setIsSaving] = useState(false);

  const [branchId, setBranchId] = useState("");
  const [sellerId, setSellerId] = useState("none");
  const [category, setCategory] = useState("");
  const [subcategory, setSubcategory] = useState("");
  const [amount, setAmount] = useState("");

  useEffect(() => {
    const fetchCatalogs = async () => {
      const [branchRes, sellerRes] = await Promise.all([
        supabase.from("branches").select("id, name").eq("is_active", true).order("name"),
        supabase.from("collaborators").select("id, name").eq("is_active", true).eq("is_seller", true).order("name"),
      ]);
      setBranches(branchRes.data || []);
      setSellers(sellerRes.data || []);
    };
    if (open) fetchCatalogs();
  }, [open]);

  const resetForm = () => {
    setCategory("");
    setSubcategory("");
    setAmount("");
    setSellerId("none");
  };

  const handleSave = async () => {
    if (!branchId || !category || !amount || Number(amount) <= 0) {
      toast.error("Completa los campos obligatorios");
      return;
    }
    setIsSaving(true);
    try {
      // Find or create period
      const { data: existingPeriod } = await supabase
        .from("performance_periods")
        .select("id")
        .eq("year", year)
        .eq("month", month)
        .eq("branch_id", branchId)
        .maybeSingle();

      let periodId: string;
      if (existingPeriod) {
        periodId = existingPeriod.id;
      } else {
        const { data: newPeriod, error } = await supabase
          .from("performance_periods")
          .insert({ year, month, branch_id: branchId })
          .select("id")
          .single();
        if (error) throw error;
        periodId = newPeriod.id;
      }

      const { error } = await supabase.from("performance_expenses").insert({
        period_id: periodId,
        branch_id: branchId,
        seller_id: sellerId !== "none" ? sellerId : null,
        category: category.trim(),
        subcategory: subcategory.trim() || null,
        amount: Number(amount),
      });

      if (error) throw error;
      toast.success("Gasto agregado correctamente");
      resetForm();
      onSuccess();
      onOpenChange(false);
    } catch (error) {
      console.error("Error saving expense:", error);
      toast.error("Error al guardar el gasto");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Agregar Gasto Manual</DialogTitle>
          <DialogDescription>
            Agrega un gasto directamente al periodo seleccionado
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Sucursal *</Label>
            <Select value={branchId} onValueChange={setBranchId}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Seleccionar sucursal" />
              </SelectTrigger>
              <SelectContent>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Categoría *</Label>
            <Input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Ej: Nómina, Renta, Gasolina"
              className="mt-1"
            />
          </div>
          <div>
            <Label>Subcategoría</Label>
            <Input
              value={subcategory}
              onChange={(e) => setSubcategory(e.target.value)}
              placeholder="Ej: Sueldos, Comisiones"
              className="mt-1"
            />
          </div>
          <div>
            <Label>Vendedor (opcional)</Label>
            <Select value={sellerId} onValueChange={setSellerId}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Gasto general" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Gasto general (sin vendedor)</SelectItem>
                {sellers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Monto *</Label>
            <Input
              type="number"
              min={0}
              step={0.01}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="mt-1"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
