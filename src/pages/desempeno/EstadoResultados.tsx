import { useState } from "react";
import { DesempenoLayout } from "@/components/layout/DesempenoLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  FileSpreadsheet,
  AlertTriangle,
  Loader2,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { usePerformanceData } from "@/hooks/usePerformanceData";
import { PeriodSelector } from "@/components/desempeno/PeriodSelector";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);

interface ExpenseGroup {
  category: string;
  total: number;
  subcategories: { name: string; amount: number }[];
}

const EstadoResultados = () => {
  const {
    selectedYear, setSelectedYear,
    selectedMonth, setSelectedMonth,
    selectedBranchId, setSelectedBranchId,
    selectedSellerId, setSelectedSellerId,
    availableSellers,
    branches, years, isLoading, summary, allBranchSummaries, MONTHS,
  } = usePerformanceData();

  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());

  const toggleCategory = (cat: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  // Group expenses by category
  const expenseGroups: ExpenseGroup[] = summary
    ? (() => {
        const catMap: Record<string, { total: number; subs: Record<string, number> }> = {};
        summary.expensesByCategory.forEach((e) => {
          if (!catMap[e.category]) catMap[e.category] = { total: 0, subs: {} };
          catMap[e.category].total += e.amount;
          const subKey = e.subcategory || "General";
          catMap[e.category].subs[subKey] = (catMap[e.category].subs[subKey] || 0) + e.amount;
        });
        return Object.entries(catMap)
          .map(([category, data]) => ({
            category,
            total: data.total,
            subcategories: Object.entries(data.subs)
              .map(([name, amount]) => ({ name, amount }))
              .sort((a, b) => b.amount - a.amount),
          }))
          .sort((a, b) => b.total - a.total);
      })()
    : [];

  return (
    <DesempenoLayout
      title="Estado de Resultados"
      subtitle={summary ? `${summary.monthName} ${summary.year} — ${summary.branchName}` : "Vista interactiva del P&L mensual"}
    >
      <div className="space-y-6">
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
              <h3 className="text-lg font-semibold text-foreground mb-2">Sin datos</h3>
              <p className="text-muted-foreground text-center max-w-md">
                No hay datos importados para este periodo.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main P&L */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5" />
                  Estado de Resultados
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Concepto</TableHead>
                      <TableHead className="text-right">Monto</TableHead>
                      <TableHead className="text-right">% Venta</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {/* Revenue */}
                    <TableRow className="bg-primary/5 font-semibold">
                      <TableCell>Ventas Totales</TableCell>
                      <TableCell className="text-right">{formatCurrency(summary.totalSales)}</TableCell>
                      <TableCell className="text-right">100%</TableCell>
                    </TableRow>

                    {/* Sales by type */}
                    {(() => {
                      const product = summary.sellers.reduce((a, s) => a + s.productSales, 0);
                      const service = summary.sellers.reduce((a, s) => a + s.serviceSales, 0);
                      const project = summary.sellers.reduce((a, s) => a + s.projectSales, 0);
                      return [
                        { label: "  Productos", value: product },
                        { label: "  Servicios", value: service },
                        { label: "  Proyectos", value: project },
                      ]
                        .filter((r) => r.value > 0)
                        .map((r) => (
                          <TableRow key={r.label} className="text-muted-foreground">
                            <TableCell className="pl-8">{r.label.trim()}</TableCell>
                            <TableCell className="text-right">{formatCurrency(r.value)}</TableCell>
                            <TableCell className="text-right">
                              {((r.value / summary.totalSales) * 100).toFixed(1)}%
                            </TableCell>
                          </TableRow>
                        ));
                    })()}

                    {/* Cost */}
                    <TableRow className="font-medium">
                      <TableCell>(-) Costo de Ventas</TableCell>
                      <TableCell className="text-right text-destructive">
                        {formatCurrency(summary.totalCost)}
                      </TableCell>
                      <TableCell className="text-right text-destructive">
                        {((summary.totalCost / summary.totalSales) * 100).toFixed(1)}%
                      </TableCell>
                    </TableRow>

                    {/* Gross Profit */}
                    <TableRow className="bg-primary/5 font-bold border-t-2">
                      <TableCell>= Utilidad Bruta</TableCell>
                      <TableCell className={`text-right ${summary.grossProfit >= 0 ? "text-primary" : "text-destructive"}`}>
                        {formatCurrency(summary.grossProfit)}
                      </TableCell>
                      <TableCell className="text-right">{summary.grossMargin.toFixed(1)}%</TableCell>
                    </TableRow>

                    {/* Expenses header */}
                    <TableRow className="font-medium">
                      <TableCell>(-) Gastos Operativos</TableCell>
                      <TableCell className="text-right text-destructive">
                        {formatCurrency(summary.totalExpenses)}
                      </TableCell>
                      <TableCell className="text-right text-destructive">
                        {summary.totalSales > 0
                          ? ((summary.totalExpenses / summary.totalSales) * 100).toFixed(1)
                          : "0"}%
                      </TableCell>
                    </TableRow>

                    {/* Expense categories with collapsible subcategories */}
                    {expenseGroups.map((group) => (
                      <Collapsible
                        key={group.category}
                        open={expandedCategories.has(group.category)}
                        onOpenChange={() => toggleCategory(group.category)}
                        asChild
                      >
                        <>
                          <CollapsibleTrigger asChild>
                            <TableRow className="cursor-pointer hover:bg-muted/50 text-muted-foreground">
                              <TableCell className="pl-8">
                                <span className="flex items-center gap-1">
                                  {expandedCategories.has(group.category) ? (
                                    <ChevronDown className="h-3 w-3" />
                                  ) : (
                                    <ChevronRight className="h-3 w-3" />
                                  )}
                                  {group.category}
                                </span>
                              </TableCell>
                              <TableCell className="text-right">{formatCurrency(group.total)}</TableCell>
                              <TableCell className="text-right">
                                {summary.totalSales > 0
                                  ? ((group.total / summary.totalSales) * 100).toFixed(1)
                                  : "0"}%
                              </TableCell>
                            </TableRow>
                          </CollapsibleTrigger>
                          <CollapsibleContent asChild>
                            <>
                              {group.subcategories.map((sub) => (
                                <TableRow key={`${group.category}-${sub.name}`} className="text-xs text-muted-foreground">
                                  <TableCell className="pl-14">{sub.name}</TableCell>
                                  <TableCell className="text-right">{formatCurrency(sub.amount)}</TableCell>
                                  <TableCell className="text-right">
                                    {summary.totalSales > 0
                                      ? ((sub.amount / summary.totalSales) * 100).toFixed(1)
                                      : "0"}%
                                  </TableCell>
                                </TableRow>
                              ))}
                            </>
                          </CollapsibleContent>
                        </>
                      </Collapsible>
                    ))}

                    {/* Net Profit */}
                    <TableRow className="bg-primary/10 font-bold border-t-2 text-lg">
                      <TableCell>= Utilidad Neta</TableCell>
                      <TableCell className={`text-right ${summary.netProfit >= 0 ? "text-primary" : "text-destructive"}`}>
                        {formatCurrency(summary.netProfit)}
                      </TableCell>
                      <TableCell className="text-right">{summary.netMargin.toFixed(1)}%</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Branch Comparison (when viewing all branches) */}
            <div className="space-y-6">
              {allBranchSummaries.length > 1 && selectedBranchId === "all" && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Por Sucursal</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {allBranchSummaries
                      .sort((a, b) => b.netProfit - a.netProfit)
                      .map((bs) => (
                        <div key={bs.branchId} className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium">{bs.branchName}</span>
                            <Badge
                              variant={bs.netProfit >= 0 ? "default" : "destructive"}
                              className="text-xs"
                            >
                              {formatCurrency(bs.netProfit)}
                            </Badge>
                          </div>
                          <div className="flex gap-4 text-xs text-muted-foreground">
                            <span>Venta: {formatCurrency(bs.totalSales)}</span>
                            <span>Margen: {bs.netMargin.toFixed(1)}%</span>
                          </div>
                          <div className="w-full bg-muted rounded-full h-2">
                            <div
                              className={`h-2 rounded-full ${bs.netProfit >= 0 ? "bg-primary" : "bg-destructive"}`}
                              style={{
                                width: `${Math.min(Math.max(bs.grossMargin, 0), 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                  </CardContent>
                </Card>
              )}

              {/* Summary Card */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Resumen Rápido</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {[
                    { label: "Ventas", value: summary.totalSales, color: "text-foreground" },
                    { label: "Costos", value: summary.totalCost, color: "text-destructive" },
                    { label: "Utilidad Bruta", value: summary.grossProfit, color: summary.grossProfit >= 0 ? "text-primary" : "text-destructive" },
                    { label: "Gastos", value: summary.totalExpenses, color: "text-destructive" },
                    { label: "Utilidad Neta", value: summary.netProfit, color: summary.netProfit >= 0 ? "text-primary" : "text-destructive" },
                  ].map((row) => (
                    <div key={row.label} className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">{row.label}</span>
                      <span className={`text-sm font-semibold ${row.color}`}>
                        {formatCurrency(row.value)}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Top Expenses */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Top Gastos</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {expenseGroups.slice(0, 5).map((g) => (
                    <div key={g.category} className="flex justify-between items-center">
                      <span className="text-sm truncate">{g.category}</span>
                      <span className="text-sm font-medium">{formatCurrency(g.total)}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </DesempenoLayout>
  );
};

export default EstadoResultados;
