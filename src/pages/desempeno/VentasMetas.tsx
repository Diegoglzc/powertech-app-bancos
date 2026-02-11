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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  TrendingUp,
  Save,
  Loader2,
  Target,
  Plus,
  Trash2,
  AlertTriangle,
  Trophy,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { usePerformanceData } from "@/hooks/usePerformanceData";
import { PeriodSelector } from "@/components/desempeno/PeriodSelector";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine,
} from "recharts";
import { Progress } from "@/components/ui/progress";

const MONTHS_LABELS = [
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

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);

const formatCompact = (value: number) => {
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
  return `$${value.toFixed(0)}`;
};

const VentasMetas = () => {
  const perfData = usePerformanceData();
  const { summary, isLoading: perfLoading } = perfData;

  // Budget management state (separate from performance data)
  const currentDate = new Date();
  const [budgetBranchId, setBudgetBranchId] = useState<string>("");
  const [budgetYear, setBudgetYear] = useState(currentDate.getFullYear());
  const [budgetMonth, setBudgetMonth] = useState(currentDate.getMonth() + 1);
  const [budgetBranches, setBudgetBranches] = useState<Array<{ id: string; name: string }>>([]);
  const [sellers, setSellers] = useState<Array<{ id: string; name: string }>>([]);
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [periodId, setPeriodId] = useState<string | null>(null);
  const [isBudgetLoading, setIsBudgetLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    const fetchCatalogs = async () => {
      const [branchRes, sellerRes] = await Promise.all([
        supabase.from("branches").select("id, name").eq("is_active", true).order("name"),
        supabase.from("collaborators").select("id, name").eq("is_active", true).eq("is_seller", true).order("name"),
      ]);
      setBudgetBranches(branchRes.data || []);
      setSellers(sellerRes.data || []);
      if (branchRes.data && branchRes.data.length > 0 && !budgetBranchId) {
        setBudgetBranchId(branchRes.data[0].id);
      }
    };
    fetchCatalogs();
  }, []);

  const loadBudgets = useCallback(async () => {
    if (!budgetBranchId) return;
    setIsBudgetLoading(true);
    try {
      const { data: period } = await supabase
        .from("performance_periods")
        .select("id")
        .eq("year", budgetYear)
        .eq("month", budgetMonth)
        .eq("branch_id", budgetBranchId)
        .maybeSingle();
      setPeriodId(period?.id || null);
      if (period) {
        const { data: budgetData } = await supabase
          .from("sales_budgets")
          .select("id, seller_id, budget_amount")
          .eq("period_id", period.id);
        setBudgets(
          (budgetData || []).map((b) => ({
            id: b.id,
            seller_id: b.seller_id,
            seller_name: sellers.find((s) => s.id === b.seller_id)?.name || "Sin asignar",
            budget_amount: b.budget_amount,
          }))
        );
      } else {
        setBudgets([]);
      }
      setHasChanges(false);
    } finally {
      setIsBudgetLoading(false);
    }
  }, [budgetBranchId, budgetYear, budgetMonth, sellers]);

  useEffect(() => {
    if (sellers.length > 0) loadBudgets();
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
      toast.error("Este vendedor ya tiene un presupuesto");
      return;
    }
    setBudgets((prev) => [
      ...prev,
      { id: crypto.randomUUID(), seller_id: sellerId, seller_name: seller.name, budget_amount: 0, isNew: true },
    ]);
    setHasChanges(true);
  };

  const removeBudgetRow = (index: number) => {
    setBudgets((prev) => prev.filter((_, i) => i !== index));
    setHasChanges(true);
  };

  const saveBudgets = async () => {
    if (!budgetBranchId) return;
    setIsSaving(true);
    try {
      let currentPeriodId = periodId;
      if (!currentPeriodId) {
        const { data: newPeriod, error } = await supabase
          .from("performance_periods")
          .insert({ year: budgetYear, month: budgetMonth, branch_id: budgetBranchId })
          .select("id")
          .single();
        if (error) throw error;
        currentPeriodId = newPeriod.id;
        setPeriodId(currentPeriodId);
      }
      await supabase.from("sales_budgets").delete().eq("period_id", currentPeriodId);
      if (budgets.length > 0) {
        const inserts = budgets.map((b) => ({
          period_id: currentPeriodId!,
          branch_id: budgetBranchId,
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

  const totalBudget = budgets.reduce((sum, b) => sum + b.budget_amount, 0);
  const availableSellers = sellers.filter((s) => !budgets.some((b) => b.seller_id === s.id));
  const years = Array.from({ length: 5 }, (_, i) => currentDate.getFullYear() - 2 + i);

  // Performance chart data
  const sellerPerformanceData = summary
    ? summary.sellers
        .filter((s) => s.sellerId !== null && s.budget > 0)
        .map((s) => ({
          name: s.sellerName.split(" ").slice(0, 2).join(" "),
          fullName: s.sellerName,
          venta: s.totalSales,
          meta: s.budget,
          pct: s.budgetPct,
        }))
        .sort((a, b) => b.pct - a.pct)
    : [];

  return (
    <DesempenoLayout
      title="Ventas y Metas"
      subtitle="Cumplimiento de metas y gestión de presupuestos"
    >
      <div className="space-y-6">
        <Tabs defaultValue="report">
          <TabsList>
            <TabsTrigger value="report">
              <TrendingUp className="h-4 w-4 mr-2" />
              Cumplimiento
            </TabsTrigger>
            <TabsTrigger value="budgets">
              <Target className="h-4 w-4 mr-2" />
              Gestión de Metas
            </TabsTrigger>
          </TabsList>

          {/* ====== REPORT TAB ====== */}
          <TabsContent value="report" className="space-y-6">
            <PeriodSelector
              selectedYear={perfData.selectedYear} setSelectedYear={perfData.setSelectedYear}
              selectedMonth={perfData.selectedMonth} setSelectedMonth={perfData.setSelectedMonth}
              selectedBranchId={perfData.selectedBranchId} setSelectedBranchId={perfData.setSelectedBranchId}
              selectedSellerId={perfData.selectedSellerId} setSelectedSellerId={perfData.setSelectedSellerId}
              availableSellers={perfData.availableSellers}
              branches={perfData.branches} years={perfData.years} MONTHS={perfData.MONTHS}
            />

            {perfLoading ? (
              <div className="flex items-center justify-center py-24">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : !summary ? (
              <Card className="border-dashed">
                <CardContent className="flex flex-col items-center justify-center py-16">
                  <AlertTriangle className="h-12 w-12 text-muted-foreground/50 mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">Sin datos</h3>
                  <p className="text-muted-foreground text-center max-w-md">
                    No hay datos importados para este periodo.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* KPIs */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Card className="stat-card">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">Meta Total</CardTitle>
                      <Target className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{formatCurrency(summary.totalBudget)}</div>
                    </CardContent>
                  </Card>
                  <Card className="stat-card">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">Venta Actual</CardTitle>
                      <TrendingUp className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{formatCurrency(summary.totalSales)}</div>
                    </CardContent>
                  </Card>
                  <Card className="stat-card">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">Cumplimiento</CardTitle>
                      <Trophy className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className={`text-2xl font-bold ${summary.budgetPct >= 100 ? "text-primary" : summary.budgetPct >= 80 ? "text-warning" : "text-destructive"}`}>
                        {summary.totalBudget > 0 ? `${summary.budgetPct.toFixed(0)}%` : "N/A"}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Chart: Venta vs Meta por vendedor */}
                {sellerPerformanceData.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Venta vs Meta por Vendedor</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={Math.max(300, sellerPerformanceData.length * 45)}>
                        <BarChart data={sellerPerformanceData} layout="vertical" margin={{ left: 20 }}>
                          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                          <XAxis type="number" tickFormatter={formatCompact} className="text-xs" />
                          <YAxis type="category" dataKey="name" width={110} className="text-xs" />
                          <Tooltip
                            formatter={(value: number) => formatCurrency(value)}
                            labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ""}
                            contentStyle={{
                              backgroundColor: "hsl(var(--card))",
                              border: "1px solid hsl(var(--border))",
                              borderRadius: "8px",
                            }}
                          />
                          <Bar dataKey="meta" name="Meta" fill="hsl(var(--muted-foreground))" opacity={0.3} radius={[0, 4, 4, 0]} />
                          <Bar dataKey="venta" name="Venta" radius={[0, 4, 4, 0]}>
                            {sellerPerformanceData.map((entry, i) => (
                              <Cell
                                key={i}
                                fill={
                                  entry.pct >= 100
                                    ? "hsl(var(--primary))"
                                    : entry.pct >= 80
                                      ? "hsl(var(--chart-4))"
                                      : "hsl(var(--destructive))"
                                }
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                )}

                {/* Individual seller cards */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Detalle por Vendedor</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {summary.sellers
                        .filter((s) => s.sellerId !== null)
                        .map((seller) => (
                          <div key={seller.sellerId} className="flex items-center gap-4 p-3 border rounded-lg">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate">{seller.sellerName}</p>
                              <div className="flex gap-3 text-xs text-muted-foreground mt-1">
                                <span>Venta: {formatCurrency(seller.totalSales)}</span>
                                <span>Meta: {seller.budget > 0 ? formatCurrency(seller.budget) : "N/A"}</span>
                                <span>Utilidad: {formatCurrency(seller.grossProfit)}</span>
                                <span>Margen: {seller.margin.toFixed(1)}%</span>
                              </div>
                              {seller.budget > 0 && (
                                <Progress
                                  value={Math.min(seller.budgetPct, 100)}
                                  className="h-2 mt-2"
                                />
                              )}
                            </div>
                            {seller.budget > 0 && (
                              <Badge
                                variant={seller.budgetPct >= 100 ? "default" : seller.budgetPct >= 80 ? "secondary" : "destructive"}
                                className="shrink-0"
                              >
                                {seller.budgetPct.toFixed(0)}%
                              </Badge>
                            )}
                          </div>
                        ))}
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>

          {/* ====== BUDGET TAB ====== */}
          <TabsContent value="budgets" className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Target className="h-5 w-5" />
                      Presupuestos de Ventas
                    </CardTitle>
                    <CardDescription>Configura la meta de ventas mensual por vendedor</CardDescription>
                  </div>
                  <Button onClick={saveBudgets} disabled={!hasChanges || isSaving}>
                    {isSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                    Guardar Cambios
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground">Sucursal</Label>
                    <Select value={budgetBranchId} onValueChange={setBudgetBranchId}>
                      <SelectTrigger className="w-48 mt-1">
                        <SelectValue placeholder="Seleccionar" />
                      </SelectTrigger>
                      <SelectContent>
                        {budgetBranches.map((b) => (
                          <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Año</Label>
                    <Select value={String(budgetYear)} onValueChange={(v) => setBudgetYear(Number(v))}>
                      <SelectTrigger className="w-28 mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {years.map((y) => (
                          <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Mes</Label>
                    <Select value={String(budgetMonth)} onValueChange={(v) => setBudgetMonth(Number(v))}>
                      <SelectTrigger className="w-40 mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {MONTHS_LABELS.map((name, i) => (
                          <SelectItem key={i + 1} value={String(i + 1)}>{name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {isBudgetLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  <>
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
                                  <Button variant="ghost" size="icon" onClick={() => removeBudgetRow(i)}>
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                            <TableRow className="bg-muted/50">
                              <TableCell className="font-semibold">Total</TableCell>
                              <TableCell className="font-semibold">{formatCurrency(totalBudget)}</TableCell>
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

                    {availableSellers.length > 0 && (
                      <div className="flex items-center gap-3">
                        <Select onValueChange={addBudgetRow}>
                          <SelectTrigger className="w-64">
                            <SelectValue placeholder="Agregar vendedor..." />
                          </SelectTrigger>
                          <SelectContent>
                            {availableSellers.map((s) => (
                              <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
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
          </TabsContent>
        </Tabs>
      </div>
    </DesempenoLayout>
  );
};

export default VentasMetas;
