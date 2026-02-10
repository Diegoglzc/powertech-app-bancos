import { useState, useEffect, useCallback } from "react";
import { DesempenoLayout } from "@/components/layout/DesempenoLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
  TableRow,
} from "@/components/ui/table";
import {
  TrendingUp,
  Save,
  Loader2,
  Target,
  Plus,
  Trash2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

interface BudgetRow {
  id: string;
  seller_id: string | null;
  seller_name: string;
  budget_amount: number;
  isNew?: boolean;
}

const VentasMetas = () => {
  const currentDate = new Date();
  const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(currentDate.getMonth() + 1);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");

  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([]);
  const [sellers, setSellers] = useState<Array<{ id: string; name: string }>>([]);
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [periodId, setPeriodId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  // Load branches and sellers
  useEffect(() => {
    const fetchCatalogs = async () => {
      const [branchRes, sellerRes] = await Promise.all([
        supabase.from("branches").select("id, name").eq("is_active", true).order("name"),
        supabase.from("collaborators").select("id, name").eq("is_active", true).eq("is_seller", true).order("name"),
      ]);
      setBranches(branchRes.data || []);
      setSellers(sellerRes.data || []);

      if (branchRes.data && branchRes.data.length > 0 && !selectedBranchId) {
        setSelectedBranchId(branchRes.data[0].id);
      }
    };
    fetchCatalogs();
  }, []);

  // Load budgets when period/branch changes
  const loadBudgets = useCallback(async () => {
    if (!selectedBranchId) return;

    setIsLoading(true);
    try {
      // Find period
      const { data: period } = await supabase
        .from("performance_periods")
        .select("id")
        .eq("year", selectedYear)
        .eq("month", selectedMonth)
        .eq("branch_id", selectedBranchId)
        .maybeSingle();

      setPeriodId(period?.id || null);

      if (period) {
        const { data: budgetData } = await supabase
          .from("sales_budgets")
          .select("id, seller_id, budget_amount")
          .eq("period_id", period.id);

        const rows: BudgetRow[] = (budgetData || []).map((b) => ({
          id: b.id,
          seller_id: b.seller_id,
          seller_name: sellers.find((s) => s.id === b.seller_id)?.name || "Sin asignar",
          budget_amount: b.budget_amount,
        }));

        setBudgets(rows);
      } else {
        setBudgets([]);
      }
      setHasChanges(false);
    } finally {
      setIsLoading(false);
    }
  }, [selectedBranchId, selectedYear, selectedMonth, sellers]);

  useEffect(() => {
    if (sellers.length > 0) {
      loadBudgets();
    }
  }, [loadBudgets, sellers]);

  const handleAmountChange = (index: number, value: string) => {
    const num = Number(value);
    if (isNaN(num)) return;
    setBudgets((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], budget_amount: num };
      return updated;
    });
    setHasChanges(true);
  };

  const addBudgetRow = (sellerId: string) => {
    const seller = sellers.find((s) => s.id === sellerId);
    if (!seller) return;
    if (budgets.some((b) => b.seller_id === sellerId)) {
      toast.error("Este vendedor ya tiene un presupuesto en este periodo");
      return;
    }
    setBudgets((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        seller_id: sellerId,
        seller_name: seller.name,
        budget_amount: 0,
        isNew: true,
      },
    ]);
    setHasChanges(true);
  };

  const removeBudgetRow = (index: number) => {
    setBudgets((prev) => prev.filter((_, i) => i !== index));
    setHasChanges(true);
  };

  const saveBudgets = async () => {
    if (!selectedBranchId) return;

    setIsSaving(true);
    try {
      let currentPeriodId = periodId;

      // Create period if it doesn't exist
      if (!currentPeriodId) {
        const { data: newPeriod, error } = await supabase
          .from("performance_periods")
          .insert({
            year: selectedYear,
            month: selectedMonth,
            branch_id: selectedBranchId,
          })
          .select("id")
          .single();
        if (error) throw error;
        currentPeriodId = newPeriod.id;
        setPeriodId(currentPeriodId);
      }

      // Delete all existing budgets for this period and re-insert
      await supabase.from("sales_budgets").delete().eq("period_id", currentPeriodId);

      if (budgets.length > 0) {
        const inserts = budgets.map((b) => ({
          period_id: currentPeriodId!,
          branch_id: selectedBranchId,
          seller_id: b.seller_id,
          budget_amount: b.budget_amount,
          line_type: "general",
        }));

        const { error } = await supabase.from("sales_budgets").insert(inserts);
        if (error) throw error;
      }

      toast.success("Presupuestos guardados correctamente");
      setHasChanges(false);
      await loadBudgets();
    } catch (error) {
      console.error("Error saving budgets:", error);
      toast.error("Error al guardar los presupuestos");
    } finally {
      setIsSaving(false);
    }
  };

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: "MXN",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);

  const totalBudget = budgets.reduce((sum, b) => sum + b.budget_amount, 0);

  // Sellers not yet in the budget
  const availableSellers = sellers.filter(
    (s) => !budgets.some((b) => b.seller_id === s.id)
  );

  const years = Array.from({ length: 5 }, (_, i) => currentDate.getFullYear() - 2 + i);

  return (
    <DesempenoLayout
      title="Ventas y Metas"
      subtitle="Ranking de vendedores, análisis Pareto y cumplimiento de metas"
    >
      <div className="space-y-6">
        {/* Budget Management */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Target className="h-5 w-5" />
                  Presupuestos de Ventas
                </CardTitle>
                <CardDescription>
                  Configura la meta de ventas mensual por vendedor
                </CardDescription>
              </div>
              <Button onClick={saveBudgets} disabled={!hasChanges || isSaving}>
                {isSaving ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Guardar Cambios
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Period selectors */}
            <div className="flex flex-wrap gap-4">
              <div>
                <Label>Sucursal</Label>
                <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                  <SelectTrigger className="w-48 mt-1">
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Año</Label>
                <Select
                  value={String(selectedYear)}
                  onValueChange={(v) => setSelectedYear(Number(v))}
                >
                  <SelectTrigger className="w-28 mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {years.map((y) => (
                      <SelectItem key={y} value={String(y)}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Mes</Label>
                <Select
                  value={String(selectedMonth)}
                  onValueChange={(v) => setSelectedMonth(Number(v))}
                >
                  <SelectTrigger className="w-40 mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((name, i) => (
                      <SelectItem key={i + 1} value={String(i + 1)}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <>
                {/* Budget table */}
                {budgets.length > 0 ? (
                  <div className="border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Vendedor</TableHead>
                          <TableHead className="w-56">Meta Mensual</TableHead>
                          <TableHead className="w-16" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {budgets.map((row, i) => (
                          <TableRow key={row.id}>
                            <TableCell className="font-medium">{row.seller_name}</TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                min={0}
                                value={row.budget_amount}
                                onChange={(e) => handleAmountChange(i, e.target.value)}
                                className="w-48"
                              />
                            </TableCell>
                            <TableCell>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => removeBudgetRow(i)}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                        <TableRow className="bg-muted/50">
                          <TableCell className="font-semibold">Total</TableCell>
                          <TableCell className="font-semibold">
                            {formatCurrency(totalBudget)}
                          </TableCell>
                          <TableCell />
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <Target className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p>No hay presupuestos configurados para este periodo</p>
                  </div>
                )}

                {/* Add seller */}
                {availableSellers.length > 0 && (
                  <div className="flex items-center gap-3">
                    <Select onValueChange={addBudgetRow}>
                      <SelectTrigger className="w-64">
                        <SelectValue placeholder="Agregar vendedor..." />
                      </SelectTrigger>
                      <SelectContent>
                        {availableSellers.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <span className="text-sm text-muted-foreground">
                      <Plus className="h-3 w-3 inline mr-1" />
                      Selecciona un vendedor para agregar su meta
                    </span>
                  </div>
                )}

                {hasChanges && (
                  <Badge variant="outline" className="text-warning border-warning/30">
                    Cambios sin guardar
                  </Badge>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* Placeholder for future ranking/pareto */}
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <TrendingUp className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">
              Ranking y Análisis
            </h3>
            <p className="text-muted-foreground text-center max-w-md">
              Aquí verás el ranking de vendedores, cumplimiento de metas individuales,
              análisis Pareto de clientes y productos, y el mix de ventas. Importa datos
              para comenzar.
            </p>
          </CardContent>
        </Card>
      </div>
    </DesempenoLayout>
  );
};

export default VentasMetas;
