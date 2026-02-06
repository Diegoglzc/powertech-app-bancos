import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import * as XLSX from "xlsx";

// Default service/project cost percentage when no cost is provided
const DEFAULT_SERVICE_COST_PERCENTAGE = 0.60;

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
  vendedor?: string;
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

export const usePerformanceImport = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [serviceCostPercentage, setServiceCostPercentage] = useState(DEFAULT_SERVICE_COST_PERCENTAGE);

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
          
          // Parse Info sheet
          if (workbook.SheetNames.includes("Info")) {
            const infoSheet = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets["Info"]);
            if (infoSheet.length > 0) {
              const row = infoSheet[0];
              const year = Number(row["Año"] || row["Anio"] || row["año"] || row["anio"]);
              const month = Number(row["Mes"] || row["mes"]);
              const branchName = String(row["Sucursal"] || row["sucursal"] || "").trim().toUpperCase();
              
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
          
          // Parse Ventas sheet
          if (workbook.SheetNames.includes("Ventas")) {
            const salesSheet = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets["Ventas"]);
            for (let i = 0; i < salesSheet.length; i++) {
              const row = salesSheet[i];
              const cliente = String(row["Cliente"] || row["cliente"] || "").trim();
              const vendedor = String(row["Vendedor"] || row["vendedor"] || "").trim();
              const monto = Number(row["Monto"] || row["monto"] || 0);
              const costo = row["Costo"] !== undefined && row["Costo"] !== "" && row["Costo"] !== null 
                ? Number(row["Costo"]) 
                : (row["costo"] !== undefined && row["costo"] !== "" && row["costo"] !== null 
                  ? Number(row["costo"]) 
                  : undefined);
              const tipoRaw = String(row["Tipo"] || row["tipo"] || "producto").toLowerCase().trim();
              
              if (!cliente) {
                errors.push(`Ventas fila ${i + 2}: Cliente es obligatorio`);
                continue;
              }
              if (!vendedor) {
                errors.push(`Ventas fila ${i + 2}: Vendedor es obligatorio`);
                continue;
              }
              if (monto <= 0) {
                errors.push(`Ventas fila ${i + 2}: Monto debe ser mayor a 0`);
                continue;
              }
              
              let tipo: "producto" | "servicio" | "proyecto" = "producto";
              if (tipoRaw.includes("serv")) tipo = "servicio";
              else if (tipoRaw.includes("proy")) tipo = "proyecto";
              
              sales.push({
                cliente,
                producto: String(row["Producto"] || row["producto"] || "").trim() || undefined,
                vendedor,
                monto,
                costo,
                tipo,
              });
            }
          } else {
            errors.push("No se encontró la pestaña 'Ventas'");
          }
          
          // Parse Gastos sheet
          if (workbook.SheetNames.includes("Gastos")) {
            const expensesSheet = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets["Gastos"]);
            for (let i = 0; i < expensesSheet.length; i++) {
              const row = expensesSheet[i];
              const categoria = String(row["Categoria"] || row["Categoría"] || row["categoria"] || row["categoría"] || "").trim();
              const monto = Number(row["Monto"] || row["monto"] || 0);
              
              if (!categoria) {
                errors.push(`Gastos fila ${i + 2}: Categoría es obligatoria`);
                continue;
              }
              if (monto <= 0) {
                errors.push(`Gastos fila ${i + 2}: Monto debe ser mayor a 0`);
                continue;
              }
              
              expenses.push({
                categoria,
                subcategoria: String(row["Subcategoria"] || row["Subcategoría"] || row["subcategoria"] || row["subcategoría"] || "").trim() || undefined,
                vendedor: String(row["Vendedor"] || row["vendedor"] || "").trim() || undefined,
                monto,
              });
            }
          } else {
            errors.push("No se encontró la pestaña 'Gastos'");
          }
          
          // Parse Presupuestos sheet
          if (workbook.SheetNames.includes("Presupuestos")) {
            const budgetsSheet = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets["Presupuestos"]);
            for (let i = 0; i < budgetsSheet.length; i++) {
              const row = budgetsSheet[i];
              const vendedor = String(row["Vendedor"] || row["vendedor"] || "").trim();
              const meta = Number(row["Meta"] || row["meta"] || row["Meta Mensual"] || row["meta mensual"] || 0);
              
              if (!vendedor) {
                errors.push(`Presupuestos fila ${i + 2}: Vendedor es obligatorio`);
                continue;
              }
              if (meta <= 0) {
                errors.push(`Presupuestos fila ${i + 2}: Meta debe ser mayor a 0`);
                continue;
              }
              
              budgets.push({ vendedor, meta });
            }
          }
          // Presupuestos is optional, no error if missing
          
          resolve({ info, sales, expenses, budgets, errors });
        } catch (error) {
          reject(error);
        }
      };
      
      reader.onerror = () => reject(new Error("Error leyendo el archivo"));
      reader.readAsArrayBuffer(file);
    });
  };

  const handleFileUpload = async (file: File) => {
    setIsLoading(true);
    try {
      const parsed = await parseExcelFile(file);
      setParsedData(parsed);
      
      if (parsed.errors.length > 0) {
        toast.warning(`Se encontraron ${parsed.errors.length} advertencias. Revisa los detalles.`);
      } else {
        toast.success("Archivo procesado correctamente");
      }
    } catch (error) {
      console.error("Error parsing file:", error);
      toast.error("Error al procesar el archivo Excel");
    } finally {
      setIsLoading(false);
    }
  };

  const importData = async () => {
    if (!parsedData?.info) {
      toast.error("No hay datos para importar");
      return false;
    }

    setIsLoading(true);
    try {
      const { info, sales, expenses, budgets } = parsedData;
      
      // Find or validate branch
      const { data: branches } = await supabase
        .from("branches")
        .select("id, name")
        .eq("is_active", true);
      
      const branch = branches?.find(b => 
        b.name.toUpperCase().trim() === info.branchName.toUpperCase().trim()
      );
      
      if (!branch) {
        toast.error(`Sucursal "${info.branchName}" no encontrada`);
        return false;
      }

      // Get sellers for matching
      const { data: sellers } = await supabase
        .from("collaborators")
        .select("id, name")
        .eq("is_active", true)
        .eq("is_seller", true);

      // Check if period already exists
      const { data: existingPeriod } = await supabase
        .from("performance_periods")
        .select("id")
        .eq("year", info.year)
        .eq("month", info.month)
        .eq("branch_id", branch.id)
        .maybeSingle();

      let periodId: string;

      if (existingPeriod) {
        // Delete existing data for this period
        await supabase.from("performance_sales").delete().eq("period_id", existingPeriod.id);
        await supabase.from("performance_expenses").delete().eq("period_id", existingPeriod.id);
        await supabase.from("performance_costs").delete().eq("period_id", existingPeriod.id);
        await supabase.from("sales_budgets").delete().eq("period_id", existingPeriod.id);
        periodId = existingPeriod.id;
      } else {
        // Create new period
        const { data: newPeriod, error: periodError } = await supabase
          .from("performance_periods")
          .insert({ year: info.year, month: info.month, branch_id: branch.id })
          .select("id")
          .single();
        
        if (periodError) throw periodError;
        periodId = newPeriod.id;
      }

      // Import sales
      const salesInserts = sales.map(sale => {
        const seller = sellers?.find(s => 
          s.name.toUpperCase().includes(sale.vendedor.toUpperCase()) ||
          sale.vendedor.toUpperCase().includes(s.name.toUpperCase().split(" ")[0])
        );
        
        // Calculate cost: use provided cost, or apply fixed percentage for services/projects
        let finalCost = sale.costo;
        if (finalCost === undefined || finalCost === null) {
          if (sale.tipo === "servicio" || sale.tipo === "proyecto") {
            finalCost = sale.monto * serviceCostPercentage;
          } else {
            finalCost = 0; // Products should have explicit cost
          }
        }
        
        return {
          period_id: periodId,
          branch_id: branch.id,
          seller_id: seller?.id || null,
          client_name: sale.cliente,
          product_name: sale.producto || null,
          amount: sale.monto,
          cost: finalCost,
          currency: "MXN",
          sale_type: sale.tipo,
        };
      });

      if (salesInserts.length > 0) {
        const { error: salesError } = await supabase
          .from("performance_sales")
          .insert(salesInserts);
        if (salesError) throw salesError;
      }

      // Import expenses
      const expensesInserts = expenses.map(expense => {
        const seller = expense.vendedor 
          ? sellers?.find(s => 
              s.name.toUpperCase().includes(expense.vendedor!.toUpperCase()) ||
              expense.vendedor!.toUpperCase().includes(s.name.toUpperCase().split(" ")[0])
            )
          : null;
        
        return {
          period_id: periodId,
          branch_id: branch.id,
          seller_id: seller?.id || null,
          category: expense.categoria,
          subcategory: expense.subcategoria || null,
          amount: expense.monto,
        };
      });

      if (expensesInserts.length > 0) {
        const { error: expensesError } = await supabase
          .from("performance_expenses")
          .insert(expensesInserts);
        if (expensesError) throw expensesError;
      }

      // Import budgets
      const budgetInserts = budgets.map(budget => {
        const seller = sellers?.find(s => 
          s.name.toUpperCase().includes(budget.vendedor.toUpperCase()) ||
          budget.vendedor.toUpperCase().includes(s.name.toUpperCase().split(" ")[0])
        );
        
        return {
          period_id: periodId,
          branch_id: branch.id,
          seller_id: seller?.id || null,
          budget_amount: budget.meta,
          line_type: "general",
        };
      });

      if (budgetInserts.length > 0) {
        const { error: budgetsError } = await supabase
          .from("sales_budgets")
          .insert(budgetInserts);
        if (budgetsError) throw budgetsError;
      }

      toast.success(`Datos importados: ${sales.length} ventas, ${expenses.length} gastos, ${budgets.length} presupuestos`);
      setParsedData(null);
      return true;
    } catch (error) {
      console.error("Error importing data:", error);
      toast.error("Error al importar los datos");
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const clearData = () => {
    setParsedData(null);
  };

  const generateTemplate = () => {
    const workbook = XLSX.utils.book_new();
    
    // Info sheet
    const infoData = [
      { "Año": 2025, "Mes": 1, "Sucursal": "TORREON" }
    ];
    const infoSheet = XLSX.utils.json_to_sheet(infoData);
    XLSX.utils.book_append_sheet(workbook, infoSheet, "Info");
    
    // Ventas sheet
    const salesData = [
      { "Cliente": "CLIENTE EJEMPLO S.A.", "Producto": "Motor eléctrico 5HP", "Vendedor": "JUAN PEREZ", "Monto": 50000, "Costo": 35000, "Tipo": "Producto" },
      { "Cliente": "EMPRESA ABC", "Producto": "Mantenimiento preventivo", "Vendedor": "MARIA GARCIA", "Monto": 15000, "Costo": "", "Tipo": "Servicio" },
    ];
    const salesSheet = XLSX.utils.json_to_sheet(salesData);
    XLSX.utils.book_append_sheet(workbook, salesSheet, "Ventas");
    
    // Gastos sheet
    const expensesData = [
      { "Categoria": "Nómina", "Subcategoria": "Sueldos", "Vendedor": "JUAN PEREZ", "Monto": 25000 },
      { "Categoria": "Renta", "Subcategoria": "", "Vendedor": "", "Monto": 15000 },
    ];
    const expensesSheet = XLSX.utils.json_to_sheet(expensesData);
    XLSX.utils.book_append_sheet(workbook, expensesSheet, "Gastos");
    
    // Presupuestos sheet
    const budgetsData = [
      { "Vendedor": "JUAN PEREZ", "Meta": 500000 },
      { "Vendedor": "MARIA GARCIA", "Meta": 400000 },
    ];
    const budgetsSheet = XLSX.utils.json_to_sheet(budgetsData);
    XLSX.utils.book_append_sheet(workbook, budgetsSheet, "Presupuestos");
    
    // Download
    XLSX.writeFile(workbook, "plantilla_desempeno.xlsx");
    toast.success("Plantilla descargada");
  };

  return {
    isLoading,
    parsedData,
    serviceCostPercentage,
    setServiceCostPercentage,
    handleFileUpload,
    importData,
    clearData,
    generateTemplate,
  };
};
