import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface PeriodSelectorProps {
  selectedYear: number;
  setSelectedYear: (y: number) => void;
  selectedMonth: number;
  setSelectedMonth: (m: number) => void;
  selectedBranchId: string;
  setSelectedBranchId: (id: string) => void;
  selectedSellerId?: string;
  setSelectedSellerId?: (id: string) => void;
  availableSellers?: Array<{ id: string; name: string }>;
  branches: Array<{ id: string; name: string }>;
  years: number[];
  MONTHS: string[];
  showAllBranches?: boolean;
  showSellerFilter?: boolean;
}

export const PeriodSelector = ({
  selectedYear,
  setSelectedYear,
  selectedMonth,
  setSelectedMonth,
  selectedBranchId,
  setSelectedBranchId,
  selectedSellerId,
  setSelectedSellerId,
  availableSellers = [],
  branches,
  years,
  MONTHS,
  showAllBranches = true,
  showSellerFilter = true,
}: PeriodSelectorProps) => {
  return (
    <div className="flex flex-wrap gap-4">
      <div>
        <Label className="text-xs text-muted-foreground">Sucursal</Label>
        <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
          <SelectTrigger className="w-48 mt-1">
            <SelectValue placeholder="Seleccionar" />
          </SelectTrigger>
          <SelectContent>
            {showAllBranches && <SelectItem value="all">Todas las sucursales</SelectItem>}
            {branches.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {showSellerFilter && setSelectedSellerId && availableSellers.length > 0 && (
        <div>
          <Label className="text-xs text-muted-foreground">Vendedor</Label>
          <Select value={selectedSellerId || "all"} onValueChange={setSelectedSellerId}>
            <SelectTrigger className="w-52 mt-1">
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los vendedores</SelectItem>
              {availableSellers.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <div>
        <Label className="text-xs text-muted-foreground">Año</Label>
        <Select value={String(selectedYear)} onValueChange={(v) => setSelectedYear(Number(v))}>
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
        <Label className="text-xs text-muted-foreground">Mes</Label>
        <Select value={String(selectedMonth)} onValueChange={(v) => setSelectedMonth(Number(v))}>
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
  );
};
