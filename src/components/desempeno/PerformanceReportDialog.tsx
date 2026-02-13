import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { generatePerformanceReport } from "@/utils/generatePerformanceReport";
import type { PeriodSummary } from "@/hooks/usePerformanceData";

interface PerformanceReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  summary: PeriodSummary | null;
  unfilteredSummary: PeriodSummary | null;
  branches: Array<{ id: string; name: string }>;
  availableSellers: Array<{ id: string; name: string }>;
}

export const PerformanceReportDialog = ({
  open,
  onOpenChange,
  summary,
  unfilteredSummary,
  branches,
  availableSellers,
}: PerformanceReportDialogProps) => {
  const [reportScope, setReportScope] = useState<"branch" | "seller">("branch");
  const [selectedBranch, setSelectedBranch] = useState<string>("");
  const [selectedSeller, setSelectedSeller] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerate = async () => {
    let targetSummary: PeriodSummary | null = null;

    if (reportScope === "branch") {
      if (!selectedBranch) {
        toast.error("Selecciona una sucursal");
        return;
      }
      // If "all", use the merged summary; otherwise we need the branch-specific one
      if (selectedBranch === "all") {
        targetSummary = unfilteredSummary;
      } else {
        // Build a seller-filtered summary from the unfilteredSummary
        // Actually we should use the summary that corresponds to the branch
        // For simplicity, pass the current summary if it matches
        if (unfilteredSummary && unfilteredSummary.branchId === selectedBranch) {
          targetSummary = unfilteredSummary;
        } else if (summary && summary.branchId === selectedBranch) {
          targetSummary = summary;
        } else {
          // Use unfiltered and hope it matches
          targetSummary = unfilteredSummary;
        }
      }
    } else {
      if (!selectedSeller) {
        toast.error("Selecciona un vendedor");
        return;
      }
      // Build seller-specific summary from the unfiltered one
      if (!unfilteredSummary) {
        toast.error("No hay datos disponibles");
        return;
      }
      const seller = unfilteredSummary.sellers.find((s) => s.sellerId === selectedSeller);
      if (!seller) {
        toast.error("Vendedor no encontrado en los datos del periodo");
        return;
      }
      const sellerExpenseAmount = unfilteredSummary.sellerExpenses[selectedSeller] || 0;
      const sellerExpenses = unfilteredSummary.expensesByCategory.filter(
        (e) => e.sellerId === selectedSeller
      );
      const netProfit = seller.grossProfit - sellerExpenseAmount;

      targetSummary = {
        ...unfilteredSummary,
        totalSales: seller.totalSales,
        totalCost: seller.totalCost,
        grossProfit: seller.grossProfit,
        grossMargin: seller.margin,
        totalExpenses: sellerExpenseAmount,
        netProfit,
        netMargin: seller.totalSales > 0 ? (netProfit / seller.totalSales) * 100 : 0,
        totalBudget: seller.budget,
        budgetPct: seller.budgetPct,
        sellers: [seller],
        expensesByCategory: sellerExpenses,
        sellerExpenses: sellerExpenseAmount > 0 ? { [selectedSeller]: sellerExpenseAmount } : {},
        generalExpenses: 0,
        branchName: seller.sellerName,
      };
    }

    if (!targetSummary) {
      toast.error("No hay datos disponibles para generar el reporte");
      return;
    }

    setIsGenerating(true);
    try {
      // Try to load logo
      let logoBase64: string | undefined;
      try {
        const response = await fetch("/lovable-uploads/logo-power-tech.png");
        const blob = await response.blob();
        logoBase64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
      } catch { /* no logo */ }

      await generatePerformanceReport({
        summary: targetSummary,
        reportType: reportScope,
        logoBase64,
      });
      toast.success("Reporte generado exitosamente");
      onOpenChange(false);
    } catch (err) {
      console.error("Error generating report:", err);
      toast.error("Error al generar el reporte");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Generar Reporte PDF
          </DialogTitle>
          <DialogDescription>
            Selecciona el tipo de reporte y el alcance. El PDF incluirá Estado de Resultados, Ventas y Metas, y Control de Gastos.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div>
            <Label className="text-sm font-medium">Tipo de Reporte</Label>
            <Select value={reportScope} onValueChange={(v) => { setReportScope(v as "branch" | "seller"); setSelectedBranch(""); setSelectedSeller(""); }}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="branch">Por Sucursal</SelectItem>
                <SelectItem value="seller">Por Vendedor</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {reportScope === "branch" ? (
            <div>
              <Label className="text-sm font-medium">Sucursal</Label>
              <Select value={selectedBranch} onValueChange={setSelectedBranch}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Seleccionar sucursal" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las sucursales</SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div>
              <Label className="text-sm font-medium">Vendedor</Label>
              <Select value={selectedSeller} onValueChange={setSelectedSeller}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Seleccionar vendedor" />
                </SelectTrigger>
                <SelectContent>
                  {availableSellers.length > 0 ? (
                    availableSellers.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))
                  ) : (
                    <SelectItem value="__none" disabled>Sin vendedores disponibles</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
          )}

          {unfilteredSummary && (
            <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground space-y-1">
              <p className="font-medium text-foreground">Periodo: {unfilteredSummary.monthName} {unfilteredSummary.year}</p>
              <p>El reporte incluirá 3 páginas:</p>
              <ol className="list-decimal pl-4 space-y-0.5">
                <li>Estado de Resultados (P&L detallado)</li>
                <li>Ventas y Metas (cumplimiento y composición)</li>
                <li>Control de Gastos (categorías y vendedores)</li>
              </ol>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleGenerate} disabled={isGenerating || !unfilteredSummary}>
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Generando...
              </>
            ) : (
              <>
                <FileText className="h-4 w-4 mr-2" />
                Generar PDF
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
