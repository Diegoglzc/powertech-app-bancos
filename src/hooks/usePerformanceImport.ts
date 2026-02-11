import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import {
  findMatchingBranch,
  findMatchingSeller,
} from "@/utils/importMatching";

const DEFAULT_SERVICE_COST_PERCENTAGE = 0.60;

// === Raw parsed data types ===

interface ImportInfo {
  year: number;
  month: number;
  branchName: string;
}

interface SaleRow {
  cliente: string;
  producto?: string;
  vendedor: string;
  monto: number;
  costo?: number;
  tipo: "producto" | "servicio" | "proyecto";
}

interface ExpenseRow {
  categoria: string;
  subcategoria?: string;
  sucursal?: string;
  colaborador?: string;
  monto: number;
}

interface BudgetRow {
  vendedor: string;
  meta: number;
}

interface ParsedData {
  info: ImportInfo | null;
  sales: SaleRow[];
  expenses: ExpenseRow[];
  budgets: BudgetRow[];
  errors: string[];
}

// === Match result types ===

export interface EntityMatch {
  id: string;
  name: string;
  matchType: "exact" | "fuzzy" | "variation";
}

export interface CollaboratorMatch extends EntityMatch {
  isSeller: boolean;
}

export interface MatchedSale extends SaleRow {
  sellerMatch: EntityMatch | null;
}

export interface MatchedExpense extends ExpenseRow {
  branchMatch: EntityMatch | null;
  collaboratorMatch: CollaboratorMatch | null;
  usesDefaultBranch: boolean;
}

export interface MatchedBudget extends BudgetRow {
  sellerMatch: EntityMatch | null;
}

export interface MatchResults {
  infoBranch: EntityMatch | null;
  sales: MatchedSale[];
  expenses: MatchedExpense[];
  budgets: MatchedBudget[];
  unmatchedBranches: string[];
  unmatchedCollaborators: string[];
}

export const usePerformanceImport = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [matchResults, setMatchResults] = useState<MatchResults | null>(null);
  const [serviceCostPercentage, setServiceCostPercentage] = useState(DEFAULT_SERVICE_COST_PERCENTAGE);
  const [appendMode, setAppendMode] = useState(false);
  const [dbBranches, setDbBranches] = useState<Array<{ id: string; name: string }>>([]);

  // ==========================================
  // PARSING
  // ==========================================

  const normalizeRow = (row: Record<string, unknown>): Record<string, unknown> => {
    const normalized: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(row)) {
      normalized[key.trim().toLowerCase()] = val;
    }
    return normalized;
  };

  const parseExcelFile = async (file: File): Promise<ParsedData> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: "array" });

          const errors: string[] = [];
          let info: ImportInfo | null = null;
          const sales: SaleRow[] = [];
          const expenses: ExpenseRow[] = [];
          const budgets: BudgetRow[] = [];

          // --- Info sheet ---
          if (workbook.SheetNames.includes("Info")) {
            const infoSheet = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets["Info"]);
             if (infoSheet.length > 0) {
              const row = normalizeRow(infoSheet[0]);
              const year = Number(row["año"] || row["anio"] || row["ano"]);
              const month = Number(row["mes"]);
              const branchName = String(row["sucursal"] || "").trim().toUpperCase();

              if (!year || !month || !branchName) {
                errors.push("Pestaña Info: Faltan campos obligatorios (Año, Mes, Sucursal)");
              } else {
                info = { year, month, branchName };
              }
            } else {
              errors.push("Pestaña Info: No se encontraron datos");
            }
          } else {
            errors.push("No se encontró la pestaña 'Info'");
          }

          // --- Ventas sheet ---
          if (workbook.SheetNames.includes("Ventas")) {
            const salesSheet = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets["Ventas"]);
            for (let i = 0; i < salesSheet.length; i++) {
              const row = normalizeRow(salesSheet[i]);
              const cliente = String(row["cliente"] || "").trim();
              const vendedor = String(row["vendedor"] || "").trim();
              const monto = Number(String(row["monto"] || 0).replace(/,/g, ""));
              const costoRaw = row["costo"];
              const costo = (costoRaw !== undefined && costoRaw !== "" && costoRaw !== null)
                ? Number(String(costoRaw).replace(/,/g, ""))
                : undefined;
              const tipoRaw = String(row["tipo"] || "producto").toLowerCase().trim();

              if (!cliente) { errors.push(`Ventas fila ${i + 2}: Cliente es obligatorio`); continue; }
              if (!vendedor) { errors.push(`Ventas fila ${i + 2}: Vendedor es obligatorio`); continue; }
              if (monto <= 0) { errors.push(`Ventas fila ${i + 2}: Monto debe ser mayor a 0`); continue; }

              let tipo: "producto" | "servicio" | "proyecto" = "producto";
              if (tipoRaw.includes("serv")) tipo = "servicio";
              else if (tipoRaw.includes("proy")) tipo = "proyecto";

              sales.push({
                cliente,
                producto: String(row["producto"] || "").trim() || undefined,
                vendedor,
                monto,
                costo,
                tipo,
              });
            }
          } else {
            errors.push("No se encontró la pestaña 'Ventas'");
          }

          // --- Gastos sheet (with Sucursal + Colaborador) ---
          if (workbook.SheetNames.includes("Gastos")) {
            const expensesSheet = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets["Gastos"]);
            for (let i = 0; i < expensesSheet.length; i++) {
              const row = normalizeRow(expensesSheet[i]);
              const categoria = String(row["categoria"] || row["categoría"] || "").trim();
              const monto = Number(String(row["monto"] || 0).replace(/,/g, ""));

              if (!categoria) { errors.push(`Gastos fila ${i + 2}: Categoría es obligatoria`); continue; }
              if (monto <= 0) { errors.push(`Gastos fila ${i + 2}: Monto debe ser mayor a 0`); continue; }

              const sucursal = String(row["sucursal"] || "").trim() || undefined;
              const colaborador = String(row["colaborador"] || row["vendedor"] || "").trim() || undefined;

              expenses.push({
                categoria,
                subcategoria: String(row["subcategoria"] || row["subcategoría"] || "").trim() || undefined,
                sucursal,
                colaborador,
                monto,
              });
            }
          } else {
            errors.push("No se encontró la pestaña 'Gastos'");
          }

          // --- Presupuestos sheet (optional) ---
          if (workbook.SheetNames.includes("Presupuestos")) {
            const budgetsSheet = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets["Presupuestos"]);
            for (let i = 0; i < budgetsSheet.length; i++) {
              const row = normalizeRow(budgetsSheet[i]);
              const vendedor = String(row["vendedor"] || "").trim();
              const metaRaw = row["meta"] ?? row["meta mensual"] ?? 0;
              const meta = Number(String(metaRaw).replace(/,/g, ""));

              if (!vendedor) { errors.push(`Presupuestos fila ${i + 2}: Vendedor es obligatorio`); continue; }
              if (isNaN(meta) || meta <= 0) { errors.push(`Presupuestos fila ${i + 2}: Meta debe ser mayor a 0`); continue; }

              budgets.push({ vendedor, meta });
            }
          }

          resolve({ info, sales, expenses, budgets, errors });
        } catch (error) {
          reject(error);
        }
      };

      reader.onerror = () => reject(new Error("Error leyendo el archivo"));
      reader.readAsArrayBuffer(file);
    });
  };

  // ==========================================
  // MATCHING
  // ==========================================

  const resolveMatches = async (data: ParsedData) => {
    const { data: branches } = await supabase
      .from("branches").select("id, name").eq("is_active", true);
    const { data: collaborators } = await supabase
      .from("collaborators").select("id, name, is_seller").eq("is_active", true);

    const branchList = branches || [];
    const collabList = collaborators || [];
    setDbBranches(branchList);

    // Match Info branch
    const infoBranchResult = data.info
      ? findMatchingBranch(data.info.branchName, branchList)
      : null;
    const infoBranch: EntityMatch | null = infoBranchResult
      ? { id: infoBranchResult.id, name: infoBranchResult.name, matchType: infoBranchResult.matchType }
      : null;

    // Match sales sellers (search all collaborators, not just sellers)
    const matchedSales: MatchedSale[] = data.sales.map(sale => {
      const match = findMatchingSeller(sale.vendedor, collabList);
      return {
        ...sale,
        sellerMatch: match
          ? { id: match.id, name: match.name, matchType: match.matchType }
          : null,
      };
    });

    // Match expenses (branches + all collaborators)
    const matchedExpenses: MatchedExpense[] = data.expenses.map(exp => {
      let branchMatch: EntityMatch | null = null;
      let usesDefaultBranch = false;

      if (exp.sucursal) {
        const result = findMatchingBranch(exp.sucursal, branchList);
        branchMatch = result
          ? { id: result.id, name: result.name, matchType: result.matchType }
          : null;
      } else if (infoBranch) {
        branchMatch = { ...infoBranch };
        usesDefaultBranch = true;
      }

      let collaboratorMatch: CollaboratorMatch | null = null;
      if (exp.colaborador) {
        const result = findMatchingSeller(exp.colaborador, collabList);
        if (result) {
          const collab = collabList.find(c => c.id === result.id);
          collaboratorMatch = {
            id: result.id,
            name: result.name,
            matchType: result.matchType,
            isSeller: collab?.is_seller || false,
          };
        }
      }

      return { ...exp, branchMatch, collaboratorMatch, usesDefaultBranch };
    });

    // Match budgets (search all collaborators)
    const matchedBudgets: MatchedBudget[] = data.budgets.map(b => {
      const match = findMatchingSeller(b.vendedor, collabList);
      return {
        ...b,
        sellerMatch: match
          ? { id: match.id, name: match.name, matchType: match.matchType }
          : null,
      };
    });

    // Collect unmatched entities
    const unmatchedBranchSet = new Set<string>();
    const unmatchedCollabSet = new Set<string>();

    if (data.info && !infoBranch) unmatchedBranchSet.add(data.info.branchName);
    matchedExpenses.forEach(e => {
      if (e.sucursal && !e.branchMatch) unmatchedBranchSet.add(e.sucursal);
    });

    matchedSales.forEach(s => {
      if (!s.sellerMatch) unmatchedCollabSet.add(s.vendedor);
    });
    matchedExpenses.forEach(e => {
      if (e.colaborador && !e.collaboratorMatch) unmatchedCollabSet.add(e.colaborador);
    });
    matchedBudgets.forEach(b => {
      if (!b.sellerMatch) unmatchedCollabSet.add(b.vendedor);
    });

    setMatchResults({
      infoBranch,
      sales: matchedSales,
      expenses: matchedExpenses,
      budgets: matchedBudgets,
      unmatchedBranches: [...unmatchedBranchSet],
      unmatchedCollaborators: [...unmatchedCollabSet],
    });
  };

  // ==========================================
  // FILE UPLOAD
  // ==========================================

  const handleFileUpload = async (file: File) => {
    setIsLoading(true);
    try {
      const parsed = await parseExcelFile(file);
      setParsedData(parsed);

      if (parsed.errors.length > 0) {
        toast.warning(`Se encontraron ${parsed.errors.length} advertencias.`);
      }

      await resolveMatches(parsed);
      toast.success("Archivo procesado correctamente");
    } catch (error) {
      console.error("Error parsing file:", error);
      toast.error("Error al procesar el archivo Excel");
    } finally {
      setIsLoading(false);
    }
  };

  // ==========================================
  // INLINE REGISTRATION
  // ==========================================

  const registerBranch = async (name: string): Promise<boolean> => {
    try {
      const { error } = await supabase
        .from("branches")
        .insert({ name: name.toUpperCase().trim() });

      if (error) {
        toast.error(`Error: ${error.message}`);
        return false;
      }

      toast.success(`Sucursal "${name.toUpperCase()}" registrada`);
      if (parsedData) await resolveMatches(parsedData);
      return true;
    } catch {
      toast.error("Error registrando sucursal");
      return false;
    }
  };

  const registerCollaborator = async (
    name: string,
    branchId: string,
    isSeller: boolean
  ): Promise<boolean> => {
    try {
      const { error } = await supabase
        .from("collaborators")
        .insert({
          name: name.toUpperCase().trim(),
          branch_id: branchId,
          is_seller: isSeller,
          payment_scheme: "nomina",
        });

      if (error) {
        toast.error(`Error: ${error.message}`);
        return false;
      }

      toast.success(`Colaborador "${name.toUpperCase()}" registrado`);
      if (parsedData) await resolveMatches(parsedData);
      return true;
    } catch {
      toast.error("Error registrando colaborador");
      return false;
    }
  };

  // ==========================================
  // IMPORT DATA
  // ==========================================

  const importData = async () => {
    if (!parsedData?.info || !matchResults?.infoBranch) {
      toast.error("Datos incompletos o sucursal principal no encontrada");
      return false;
    }

    setIsLoading(true);
    try {
      const { info } = parsedData;
      const mainBranchId = matchResults.infoBranch.id;

      // Find/create period
      const { data: existingPeriod } = await supabase
        .from("performance_periods")
        .select("id")
        .eq("year", info.year)
        .eq("month", info.month)
        .eq("branch_id", mainBranchId)
        .maybeSingle();

      let periodId: string;

      if (existingPeriod) {
        if (!appendMode) {
          await supabase.from("performance_sales").delete().eq("period_id", existingPeriod.id);
          await supabase.from("performance_expenses").delete().eq("period_id", existingPeriod.id);
          await supabase.from("performance_costs").delete().eq("period_id", existingPeriod.id);
          // Only delete budgets if the new import has budget data
          if (matchResults.budgets.length > 0) {
            await supabase.from("sales_budgets").delete().eq("period_id", existingPeriod.id);
          }
        }
        periodId = existingPeriod.id;
      } else {
        const { data: newPeriod, error } = await supabase
          .from("performance_periods")
          .insert({ year: info.year, month: info.month, branch_id: mainBranchId })
          .select("id")
          .single();
        if (error) throw error;
        periodId = newPeriod.id;
      }

      // Insert sales
      const salesInserts = matchResults.sales.map(sale => ({
        period_id: periodId,
        branch_id: mainBranchId,
        seller_id: sale.sellerMatch?.id || null,
        client_name: sale.cliente,
        product_name: sale.producto || null,
        amount: sale.monto,
        cost: sale.costo ?? (
          (sale.tipo === "servicio" || sale.tipo === "proyecto")
            ? sale.monto * serviceCostPercentage
            : 0
        ),
        currency: "MXN",
        sale_type: sale.tipo,
      }));

      if (salesInserts.length > 0) {
        const { error } = await supabase.from("performance_sales").insert(salesInserts);
        if (error) throw error;
      }

      // Insert expenses (skip those with unresolved branches)
      const validExpenses = matchResults.expenses.filter(e => e.branchMatch);
      const skippedExpenses = matchResults.expenses.filter(e => !e.branchMatch);

      const expensesInserts = validExpenses.map(exp => ({
        period_id: periodId,
        branch_id: exp.branchMatch!.id,
        seller_id: exp.collaboratorMatch?.isSeller ? exp.collaboratorMatch.id : null,
        category: exp.categoria,
        subcategory: exp.subcategoria || null,
        amount: exp.monto,
      }));

      if (expensesInserts.length > 0) {
        const { error } = await supabase.from("performance_expenses").insert(expensesInserts);
        if (error) throw error;
      }

      // Insert budgets
      const budgetInserts = matchResults.budgets.map(b => ({
        period_id: periodId,
        branch_id: mainBranchId,
        seller_id: b.sellerMatch?.id || null,
        budget_amount: b.meta,
        line_type: "general",
      }));

      if (budgetInserts.length > 0) {
        const { error } = await supabase.from("sales_budgets").insert(budgetInserts);
        if (error) throw error;
      }

      const modeLabel = appendMode ? "Complementados" : "Importados";
      let message = `${modeLabel}: ${salesInserts.length} ventas, ${expensesInserts.length} gastos, ${budgetInserts.length} presupuestos`;
      if (skippedExpenses.length > 0) {
        message += `. ${skippedExpenses.length} gastos omitidos (sucursal no resuelta)`;
      }
      toast.success(message);

      setParsedData(null);
      setMatchResults(null);
      return true;
    } catch (error) {
      console.error("Error importing:", error);
      toast.error("Error al importar los datos");
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  // ==========================================
  // UTILITIES
  // ==========================================

  const clearData = () => {
    setParsedData(null);
    setMatchResults(null);
  };

  const generateTemplate = () => {
    const workbook = XLSX.utils.book_new();

    const infoData = [{ "Año": 2025, "Mes": 1, "Sucursal": "TORREON" }];
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(infoData), "Info");

    const salesData = [
      { "Cliente": "CLIENTE EJEMPLO S.A.", "Producto": "Motor eléctrico 5HP", "Vendedor": "JUAN PEREZ", "Monto": 50000, "Costo": 35000, "Tipo": "Producto" },
      { "Cliente": "EMPRESA ABC", "Producto": "Mantenimiento preventivo", "Vendedor": "MARIA GARCIA", "Monto": 15000, "Costo": "", "Tipo": "Servicio" },
    ];
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(salesData), "Ventas");

    const expensesData = [
      { "Categoría": "Nómina", "Subcategoría": "Sueldos", "Sucursal": "TORREON", "Colaborador": "JUAN PEREZ", "Monto": 25000 },
      { "Categoría": "Renta", "Subcategoría": "", "Sucursal": "CHIHUAHUA", "Colaborador": "", "Monto": 15000 },
    ];
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(expensesData), "Gastos");

    const budgetsData = [
      { "Vendedor": "JUAN PEREZ", "Meta": 500000 },
      { "Vendedor": "MARIA GARCIA", "Meta": 400000 },
    ];
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(budgetsData), "Presupuestos");

    XLSX.writeFile(workbook, "plantilla_desempeno.xlsx");
    toast.success("Plantilla descargada");
  };

  const reResolveMatches = async () => {
    if (parsedData) await resolveMatches(parsedData);
  };

  return {
    isLoading,
    parsedData,
    matchResults,
    serviceCostPercentage,
    setServiceCostPercentage,
    appendMode,
    setAppendMode,
    dbBranches,
    handleFileUpload,
    importData,
    clearData,
    generateTemplate,
    registerBranch,
    registerCollaborator,
    reResolveMatches,
  };
};
