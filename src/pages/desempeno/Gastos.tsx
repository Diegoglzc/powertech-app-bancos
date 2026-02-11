import { useState } from "react";
import { DesempenoLayout } from "@/components/layout/DesempenoLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Receipt,
  AlertTriangle,
  Loader2,
  Users,
  Building2,
  Plus,
} from "lucide-react";
import { usePerformanceData } from "@/hooks/usePerformanceData";
import { PeriodSelector } from "@/components/desempeno/PeriodSelector";
import { ManualExpenseDialog } from "@/components/desempeno/ManualExpenseDialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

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

const Gastos = () => {
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const {
    selectedYear, setSelectedYear,
    selectedMonth, setSelectedMonth,
    selectedBranchId, setSelectedBranchId,
    selectedSellerId, setSelectedSellerId,
    availableSellers,
    branches, years, isLoading, summary, refetch, MONTHS,
  } = usePerformanceData();

  // Group expenses
  const categoryTotals = summary
    ? (() => {
        const catMap: Record<string, number> = {};
        summary.expensesByCategory.forEach((e) => {
          catMap[e.category] = (catMap[e.category] || 0) + e.amount;
        });
        return Object.entries(catMap)
          .map(([category, total]) => ({ category, total }))
          .sort((a, b) => b.total - a.total);
      })()
    : [];

  // Seller expense breakdown
  const sellerExpenseRows = summary
    ? Object.entries(summary.sellerExpenses)
        .map(([sellerId, amount]) => {
          const seller = summary.sellers.find((s) => s.sellerId === sellerId);
          return {
            name: seller?.sellerName || "Desconocido",
            amount,
            sales: seller?.totalSales || 0,
            pctOfSales: seller && seller.totalSales > 0 ? (amount / seller.totalSales) * 100 : 0,
          };
        })
        .sort((a, b) => b.amount - a.amount)
    : [];

  const chartData = categoryTotals.slice(0, 10).map((c) => ({
    name: c.category.length > 18 ? c.category.substring(0, 18) + "…" : c.category,
    fullName: c.category,
    monto: c.total,
  }));

  return (
    <DesempenoLayout
      title="Control de Gastos"
      subtitle={summary ? `${summary.monthName} ${summary.year} — ${summary.branchName}` : "Desglose de gastos por categoría y vendedor"}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <PeriodSelector
            selectedYear={selectedYear} setSelectedYear={setSelectedYear}
            selectedMonth={selectedMonth} setSelectedMonth={setSelectedMonth}
            selectedBranchId={selectedBranchId} setSelectedBranchId={setSelectedBranchId}
            selectedSellerId={selectedSellerId} setSelectedSellerId={setSelectedSellerId}
            availableSellers={availableSellers}
            branches={branches} years={years} MONTHS={MONTHS}
          />
          <Button onClick={() => setExpenseDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Agregar Gasto
          </Button>
        </div>

        <ManualExpenseDialog
          open={expenseDialogOpen}
          onOpenChange={setExpenseDialogOpen}
          year={selectedYear}
          month={selectedMonth}
          onSuccess={() => refetch()}
        />

        {isLoading ? (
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
            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="stat-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Gastos Totales</CardTitle>
                  <Receipt className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-foreground">{formatCurrency(summary.totalExpenses)}</div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {summary.totalSales > 0
                      ? `${((summary.totalExpenses / summary.totalSales) * 100).toFixed(1)}% de la venta`
                      : "Sin ventas"}
                  </p>
                </CardContent>
              </Card>

              <Card className="stat-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Gastos Generales</CardTitle>
                  <Building2 className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-foreground">{formatCurrency(summary.generalExpenses)}</div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {summary.totalExpenses > 0
                      ? `${((summary.generalExpenses / summary.totalExpenses) * 100).toFixed(0)}% del total de gastos`
                      : ""}
                  </p>
                </CardContent>
              </Card>

              <Card className="stat-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Gastos de Vendedores</CardTitle>
                  <Users className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-foreground">
                    {formatCurrency(Object.values(summary.sellerExpenses).reduce((a, b) => a + b, 0))}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {sellerExpenseRows.length} vendedores con gastos
                  </p>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Bar Chart */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Gastos por Categoría</CardTitle>
                </CardHeader>
                <CardContent>
                  {chartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={350}>
                      <BarChart data={chartData} layout="vertical" margin={{ left: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis type="number" tickFormatter={formatCompact} className="text-xs" />
                        <YAxis type="category" dataKey="name" width={130} className="text-xs" />
                        <Tooltip
                          formatter={(value: number) => formatCurrency(value)}
                          labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ""}
                          contentStyle={{
                            backgroundColor: "hsl(var(--card))",
                            border: "1px solid hsl(var(--border))",
                            borderRadius: "8px",
                          }}
                        />
                        <Bar dataKey="monto" name="Monto" fill="hsl(var(--destructive))" radius={[0, 4, 4, 0]} opacity={0.8} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="text-muted-foreground text-center py-12">Sin datos</p>
                  )}
                </CardContent>
              </Card>

              {/* Category Table */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Detalle por Categoría</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="max-h-[350px] overflow-y-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Categoría</TableHead>
                          <TableHead className="text-right">Monto</TableHead>
                          <TableHead className="text-right">% Total</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {categoryTotals.map((c) => (
                          <TableRow key={c.category}>
                            <TableCell className="text-sm">{c.category}</TableCell>
                            <TableCell className="text-right text-sm">{formatCurrency(c.total)}</TableCell>
                            <TableCell className="text-right text-sm">
                              {summary.totalExpenses > 0
                                ? ((c.total / summary.totalExpenses) * 100).toFixed(1)
                                : "0"}%
                            </TableCell>
                          </TableRow>
                        ))}
                        <TableRow className="font-bold bg-muted/50">
                          <TableCell>Total</TableCell>
                          <TableCell className="text-right">{formatCurrency(summary.totalExpenses)}</TableCell>
                          <TableCell className="text-right">100%</TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Seller Expenses Table */}
            {sellerExpenseRows.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Gastos por Vendedor</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Vendedor</TableHead>
                        <TableHead className="text-right">Gastos</TableHead>
                        <TableHead className="text-right">Ventas</TableHead>
                        <TableHead className="text-right">% Gasto/Venta</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sellerExpenseRows.map((row) => (
                        <TableRow key={row.name}>
                          <TableCell className="font-medium">{row.name}</TableCell>
                          <TableCell className="text-right">{formatCurrency(row.amount)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(row.sales)}</TableCell>
                          <TableCell className="text-right">
                            <Badge
                              variant={row.pctOfSales <= 15 ? "default" : row.pctOfSales <= 30 ? "secondary" : "destructive"}
                              className="text-xs"
                            >
                              {row.pctOfSales.toFixed(1)}%
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </DesempenoLayout>
  );
};

export default Gastos;
