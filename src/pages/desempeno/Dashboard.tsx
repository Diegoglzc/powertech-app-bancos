import { useState } from "react";
import { DesempenoLayout } from "@/components/layout/DesempenoLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PerformanceReportDialog } from "@/components/desempeno/PerformanceReportDialog";
import {
  DollarSign,
  TrendingUp,
  Target,
  BarChart3,
  AlertTriangle,
  Loader2,
  FileText,
} from "lucide-react";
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
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

const COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
  "#6366f1",
  "#ec4899",
  "#14b8a6",
  "#f97316",
  "#8b5cf6",
  "#06b6d4",
  "#84cc16",
  "#ef4444",
  "#a855f7",
  "#22c55e",
];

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

const Dashboard = () => {
  const [reportOpen, setReportOpen] = useState(false);
  const {
    selectedYear, setSelectedYear,
    selectedMonth, setSelectedMonth,
    selectedBranchId, setSelectedBranchId,
    selectedSellerId, setSelectedSellerId,
    availableSellers,
    branches, years, isLoading, summary, unfilteredSummary, allBranchSummaries, MONTHS,
  } = usePerformanceData();

  const sellerChartData = summary
    ? summary.sellers
        .filter((s) => s.sellerId !== null)
        .slice(0, 15)
        .map((s) => ({
          name: s.sellerName.split(" ").slice(0, 2).join(" "),
          fullName: s.sellerName,
          venta: s.totalSales,
          costo: s.totalCost,
          utilidad: s.grossProfit,
        }))
    : [];

  const saleTypePie = summary
    ? (() => {
        const product = summary.sellers.reduce((a, s) => a + s.productSales, 0);
        const service = summary.sellers.reduce((a, s) => a + s.serviceSales, 0);
        const project = summary.sellers.reduce((a, s) => a + s.projectSales, 0);
        return [
          { name: "Producto", value: product },
          { name: "Servicio", value: service },
          { name: "Proyecto", value: project },
        ].filter((d) => d.value > 0);
      })()
    : [];

  const expensePie = summary
    ? (() => {
        const catMap: Record<string, number> = {};
        summary.expensesByCategory.forEach((e) => {
          catMap[e.category] = (catMap[e.category] || 0) + e.amount;
        });
        return Object.entries(catMap)
          .map(([name, value]) => ({ name, value }))
          .sort((a, b) => b.value - a.value)
          .slice(0, 8);
      })()
    : [];

  return (
    <DesempenoLayout
      title="Dashboard de Desempeño"
      subtitle={summary ? `${summary.monthName} ${summary.year} — ${summary.branchName}` : "Resumen de utilidad"}
      actions={
        <Button variant="outline" onClick={() => setReportOpen(true)} disabled={!unfilteredSummary}>
          <FileText className="h-4 w-4 mr-2" />
          Generar Reporte
        </Button>
      }
    >
      <PerformanceReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        summary={summary}
        unfilteredSummary={unfilteredSummary}
        allBranchSummaries={allBranchSummaries}
        branches={branches}
        availableSellers={availableSellers}
      />
      <div className="space-y-6">
        {/* Period Selector */}
        <PeriodSelector
          selectedYear={selectedYear} setSelectedYear={setSelectedYear}
          selectedMonth={selectedMonth} setSelectedMonth={setSelectedMonth}
          selectedBranchId={selectedBranchId} setSelectedBranchId={setSelectedBranchId}
          selectedSellerId={selectedSellerId} setSelectedSellerId={setSelectedSellerId}
          availableSellers={availableSellers}
          branches={branches} years={years} MONTHS={MONTHS}
        />

        {isLoading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : !summary ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-16">
              <AlertTriangle className="h-12 w-12 text-muted-foreground/50 mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">Sin datos de desempeño</h3>
              <p className="text-muted-foreground text-center max-w-md">
                No hay datos importados para este periodo. Ve a <strong>Importar Datos</strong> para cargar tu información.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="stat-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Venta Total</CardTitle>
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-foreground">{formatCurrency(summary.totalSales)}</div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Costo: {formatCurrency(summary.totalCost)}
                  </p>
                </CardContent>
              </Card>

              <Card className="stat-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Utilidad Bruta</CardTitle>
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className={`text-2xl font-bold ${summary.grossProfit >= 0 ? "text-primary" : "text-destructive"}`}>
                    {formatCurrency(summary.grossProfit)}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Margen: {summary.grossMargin.toFixed(1)}%
                  </p>
                </CardContent>
              </Card>

              <Card className="stat-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Utilidad Neta</CardTitle>
                  <BarChart3 className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className={`text-2xl font-bold ${summary.netProfit >= 0 ? "text-primary" : "text-destructive"}`}>
                    {formatCurrency(summary.netProfit)}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Margen neto: {summary.netMargin.toFixed(1)}% | Gastos: {formatCurrency(summary.totalExpenses)}
                  </p>
                </CardContent>
              </Card>

              <Card className="stat-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Cumplimiento Meta</CardTitle>
                  <Target className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className={`text-2xl font-bold ${summary.budgetPct >= 100 ? "text-primary" : summary.budgetPct >= 80 ? "text-warning" : "text-destructive"}`}>
                    {summary.totalBudget > 0 ? `${summary.budgetPct.toFixed(0)}%` : "N/A"}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Meta: {formatCurrency(summary.totalBudget)}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Charts Row 1 */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Sales by Seller */}
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="text-base">Venta por Vendedor</CardTitle>
                </CardHeader>
                <CardContent>
                  {sellerChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={350}>
                      <BarChart data={sellerChartData} layout="vertical" margin={{ left: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis type="number" tickFormatter={formatCompact} className="text-xs" />
                        <YAxis type="category" dataKey="name" width={100} className="text-xs" />
                        <Tooltip
                          formatter={(value: number) => formatCurrency(value)}
                          labelFormatter={(label, payload) =>
                            payload?.[0]?.payload?.fullName || label
                          }
                          contentStyle={{
                            backgroundColor: "hsl(var(--card))",
                            border: "1px solid hsl(var(--border))",
                            borderRadius: "8px",
                          }}
                        />
                        <Bar dataKey="venta" name="Venta" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                        <Bar dataKey="utilidad" name="Utilidad" fill="hsl(var(--chart-2))" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="text-muted-foreground text-center py-12">Sin datos</p>
                  )}
                </CardContent>
              </Card>

              {/* Sale Type Pie */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Mix de Ventas</CardTitle>
                </CardHeader>
                <CardContent>
                  {saleTypePie.length > 0 ? (
                    <ResponsiveContainer width="100%" height={350}>
                      <PieChart>
                        <Pie
                          data={saleTypePie}
                          cx="50%"
                          cy="50%"
                          outerRadius={100}
                          dataKey="value"
                          label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                        >
                          {saleTypePie.map((_, i) => (
                            <Cell key={i} fill={COLORS[i]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value: number) => formatCurrency(value)} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="text-muted-foreground text-center py-12">Sin datos</p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Charts Row 2 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Expenses Pie */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Gastos por Categoría</CardTitle>
                </CardHeader>
                <CardContent>
                  {expensePie.length > 0 ? (
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={expensePie}
                          cx="50%"
                          cy="50%"
                          outerRadius={90}
                          dataKey="value"
                        >
                          {expensePie.map((_, i) => (
                            <Cell key={i} fill={COLORS[i % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value: number) => formatCurrency(value)} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="text-muted-foreground text-center py-12">Sin datos</p>
                  )}
                </CardContent>
              </Card>

              {/* Seller Ranking Table */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Ranking de Vendedores</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-[300px] overflow-y-auto">
                    {summary.sellers
                      .filter((s) => s.sellerId !== null)
                      .map((seller, i) => (
                        <div key={seller.sellerId} className="flex items-center gap-3">
                          <span className="text-lg font-bold text-muted-foreground w-6 text-right">
                            {i + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{seller.sellerName}</p>
                            <div className="flex gap-2 text-xs text-muted-foreground">
                              <span>{formatCurrency(seller.totalSales)}</span>
                              <span>•</span>
                              <span className={seller.margin >= 30 ? "text-primary" : seller.margin >= 15 ? "text-warning" : "text-destructive"}>
                                {seller.margin.toFixed(1)}% margen
                              </span>
                            </div>
                          </div>
                          {seller.budget > 0 && (
                            <Badge
                              variant={seller.budgetPct >= 100 ? "default" : seller.budgetPct >= 80 ? "secondary" : "destructive"}
                              className="text-xs"
                            >
                              {seller.budgetPct.toFixed(0)}%
                            </Badge>
                          )}
                        </div>
                      ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </DesempenoLayout>
  );
};

export default Dashboard;
