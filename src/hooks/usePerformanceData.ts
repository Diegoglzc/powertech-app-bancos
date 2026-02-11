import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

export interface SellerSummary {
  sellerId: string | null;
  sellerName: string;
  totalSales: number;
  totalCost: number;
  grossProfit: number;
  margin: number;
  budget: number;
  budgetPct: number;
  productSales: number;
  serviceSales: number;
  projectSales: number;
}

export interface ExpenseCategory {
  category: string;
  subcategory: string | null;
  amount: number;
  sellerId: string | null;
  sellerName: string | null;
}

export interface PeriodSummary {
  periodId: string;
  year: number;
  month: number;
  monthName: string;
  branchId: string;
  branchName: string;
  totalSales: number;
  totalCost: number;
  grossProfit: number;
  grossMargin: number;
  totalExpenses: number;
  netProfit: number;
  netMargin: number;
  totalBudget: number;
  budgetPct: number;
  sellers: SellerSummary[];
  expensesByCategory: ExpenseCategory[];
  sellerExpenses: Record<string, number>;
  generalExpenses: number;
}

export function usePerformanceData() {
  const currentDate = new Date();
  const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(currentDate.getMonth() + 1);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("all");
  const [selectedSellerId, setSelectedSellerId] = useState<string>("all");
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [summary, setSummary] = useState<PeriodSummary | null>(null);
  const [filteredSummary, setFilteredSummary] = useState<PeriodSummary | null>(null);
  const [allBranchSummaries, setAllBranchSummaries] = useState<PeriodSummary[]>([]);

  const years = Array.from({ length: 5 }, (_, i) => currentDate.getFullYear() - 2 + i);

  useEffect(() => {
    const fetchBranches = async () => {
      const { data } = await supabase
        .from("branches")
        .select("id, name")
        .eq("is_active", true)
        .order("name");
      setBranches(data || []);
    };
    fetchBranches();
  }, []);

  // Cache collaborator-to-branch mapping
  const [collabBranchMap, setCollabBranchMap] = useState<Record<string, string>>({});

  useEffect(() => {
    const fetchCollabBranches = async () => {
      const { data } = await supabase
        .from("collaborators")
        .select("id, branch_id")
        .eq("is_active", true);
      const map: Record<string, string> = {};
      (data || []).forEach((c) => { map[c.id] = c.branch_id; });
      setCollabBranchMap(map);
    };
    fetchCollabBranches();
  }, []);

  const buildSummary = useCallback(
    async (periodIds: string[], year: number, month: number, branchId: string, branchName: string): Promise<PeriodSummary> => {
      // Fetch ALL data for the periods (no branch filter on sales/budgets since their branch_id may be the period's branch)
      const [salesRes, expensesRes, budgetsRes] = await Promise.all([
        supabase
          .from("performance_sales")
          .select("seller_id, amount, cost, sale_type")
          .in("period_id", periodIds),
        supabase
          .from("performance_expenses")
          .select("seller_id, category, subcategory, amount")
          .in("period_id", periodIds)
          .eq("branch_id", branchId),
        supabase
          .from("sales_budgets")
          .select("seller_id, budget_amount")
          .in("period_id", periodIds),
      ]);

      const allSales = salesRes.data || [];
      const expenses = expensesRes.data || [];
      const allBudgets = budgetsRes.data || [];

      // Filter sales and budgets by seller's actual branch (from collaborators)
      const sales = branchId === "all"
        ? allSales
        : allSales.filter((s) => {
            if (!s.seller_id) return true; // unassigned stays in all branches
            return collabBranchMap[s.seller_id] === branchId;
          });

      const budgets = branchId === "all"
        ? allBudgets
        : allBudgets.filter((b) => {
            if (!b.seller_id) return true;
            return collabBranchMap[b.seller_id] === branchId;
          });

      // Fetch seller names
      const sellerIds = new Set<string>();
      sales.forEach((s) => s.seller_id && sellerIds.add(s.seller_id));
      expenses.forEach((e) => e.seller_id && sellerIds.add(e.seller_id));
      budgets.forEach((b) => b.seller_id && sellerIds.add(b.seller_id));

      const sellerMap: Record<string, string> = {};
      if (sellerIds.size > 0) {
        const { data: collabs } = await supabase
          .from("collaborators")
          .select("id, name")
          .in("id", [...sellerIds]);
        (collabs || []).forEach((c) => {
          sellerMap[c.id] = c.name;
        });
      }

      // Aggregate per seller
      const sellerAgg: Record<
        string,
        { sales: number; cost: number; product: number; service: number; project: number; budget: number }
      > = {};

      const ensureSeller = (id: string | null) => {
        const key = id || "__unassigned__";
        if (!sellerAgg[key]) {
          sellerAgg[key] = { sales: 0, cost: 0, product: 0, service: 0, project: 0, budget: 0 };
        }
        return key;
      };

      sales.forEach((s) => {
        const key = ensureSeller(s.seller_id);
        sellerAgg[key].sales += s.amount;
        sellerAgg[key].cost += s.cost;
        if (s.sale_type === "producto") sellerAgg[key].product += s.amount;
        else if (s.sale_type === "servicio") sellerAgg[key].service += s.amount;
        else if (s.sale_type === "proyecto") sellerAgg[key].project += s.amount;
      });

      budgets.forEach((b) => {
        const key = ensureSeller(b.seller_id);
        sellerAgg[key].budget += b.budget_amount;
      });

      const sellers: SellerSummary[] = Object.entries(sellerAgg)
        .map(([key, agg]) => {
          const profit = agg.sales - agg.cost;
          return {
            sellerId: key === "__unassigned__" ? null : key,
            sellerName: key === "__unassigned__" ? "Sin asignar" : sellerMap[key] || "Desconocido",
            totalSales: agg.sales,
            totalCost: agg.cost,
            grossProfit: profit,
            margin: agg.sales > 0 ? (profit / agg.sales) * 100 : 0,
            budget: agg.budget,
            budgetPct: agg.budget > 0 ? (agg.sales / agg.budget) * 100 : 0,
            productSales: agg.product,
            serviceSales: agg.service,
            projectSales: agg.project,
          };
        })
        .sort((a, b) => b.totalSales - a.totalSales);

      // Expense aggregation
      const expensesByCategory: ExpenseCategory[] = [];
      const sellerExpenses: Record<string, number> = {};
      let generalExpenses = 0;

      expenses.forEach((e) => {
        expensesByCategory.push({
          category: e.category,
          subcategory: e.subcategory,
          amount: e.amount,
          sellerId: e.seller_id,
          sellerName: e.seller_id ? sellerMap[e.seller_id] || "Desconocido" : null,
        });
        if (e.seller_id) {
          sellerExpenses[e.seller_id] = (sellerExpenses[e.seller_id] || 0) + e.amount;
        } else {
          generalExpenses += e.amount;
        }
      });

      const totalSales = sellers.reduce((s, x) => s + x.totalSales, 0);
      const totalCost = sellers.reduce((s, x) => s + x.totalCost, 0);
      const grossProfit = totalSales - totalCost;
      const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
      const netProfit = grossProfit - totalExpenses;
      const totalBudget = budgets.reduce((s, b) => s + b.budget_amount, 0);

      return {
        periodId: periodIds[0] || "none",
        year,
        month,
        monthName: MONTHS[month - 1],
        branchId,
        branchName,
        totalSales,
        totalCost,
        grossProfit,
        grossMargin: totalSales > 0 ? (grossProfit / totalSales) * 100 : 0,
        totalExpenses,
        netProfit,
        netMargin: totalSales > 0 ? (netProfit / totalSales) * 100 : 0,
        totalBudget,
        budgetPct: totalBudget > 0 ? (totalSales / totalBudget) * 100 : 0,
        sellers,
        expensesByCategory,
        sellerExpenses,
        generalExpenses,
      };
    },
    [collabBranchMap]
  );

  const loadData = useCallback(async () => {
    if (branches.length === 0 || Object.keys(collabBranchMap).length === 0) return;
    setIsLoading(true);
    try {
      // Fetch all periods for this year/month
      const { data: periods } = await supabase
        .from("performance_periods")
        .select("id, year, month, branch_id")
        .eq("year", selectedYear)
        .eq("month", selectedMonth);

      if (!periods || periods.length === 0) {
        setSummary(null);
        setAllBranchSummaries([]);
        return;
      }

      const periodIds = periods.map((p) => p.id);

      // Discover branches: from expenses (already correct branch_id) + from sellers in sales/budgets
      const [salesSellers, expensesBranches, budgetSellers] = await Promise.all([
        supabase.from("performance_sales").select("seller_id").in("period_id", periodIds),
        supabase.from("performance_expenses").select("branch_id").in("period_id", periodIds),
        supabase.from("sales_budgets").select("seller_id").in("period_id", periodIds),
      ]);

      const branchIdSet = new Set<string>();
      // Add branches from expense records (already have correct branch_id)
      (expensesBranches.data || []).forEach((r) => branchIdSet.add(r.branch_id));
      // Add branches from sellers (via collaborator mapping)
      (salesSellers.data || []).forEach((r) => {
        if (r.seller_id && collabBranchMap[r.seller_id]) {
          branchIdSet.add(collabBranchMap[r.seller_id]);
        }
      });
      (budgetSellers.data || []).forEach((r) => {
        if (r.seller_id && collabBranchMap[r.seller_id]) {
          branchIdSet.add(collabBranchMap[r.seller_id]);
        }
      });

      const summaries: PeriodSummary[] = [];
      for (const branchId of branchIdSet) {
        const branch = branches.find((b) => b.id === branchId);
        if (!branch) continue;
        const s = await buildSummary(periodIds, selectedYear, selectedMonth, branchId, branch.name);
        if (s.totalSales > 0 || s.totalExpenses > 0 || s.totalBudget > 0) {
          summaries.push(s);
        }
      }

      setAllBranchSummaries(summaries);

      if (selectedBranchId === "all") {
        if (summaries.length === 0) {
          setSummary(null);
        } else {
          const merged = mergeSummaries(summaries, selectedYear, selectedMonth);
          setSummary(merged);
        }
      } else {
        const branchSummary = summaries.find((s) => s.branchId === selectedBranchId);
        setSummary(branchSummary || null);
      }
    } finally {
      setIsLoading(false);
    }
  }, [branches, selectedYear, selectedMonth, selectedBranchId, buildSummary, collabBranchMap]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // When seller filter changes, compute filtered summary
  useEffect(() => {
    if (!summary || selectedSellerId === "all") {
      setFilteredSummary(summary);
      return;
    }
    const seller = summary.sellers.find((s) => s.sellerId === selectedSellerId);
    if (!seller) {
      setFilteredSummary(null);
      return;
    }
    const sellerExpenseAmount = summary.sellerExpenses[selectedSellerId] || 0;
    const sellerExpenses = summary.expensesByCategory.filter(
      (e) => e.sellerId === selectedSellerId
    );
    const netProfit = seller.grossProfit - sellerExpenseAmount;

    setFilteredSummary({
      ...summary,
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
      sellerExpenses: sellerExpenseAmount > 0 ? { [selectedSellerId]: sellerExpenseAmount } : {},
      generalExpenses: 0,
      branchName: summary.branchName + ` — ${seller.sellerName}`,
    });
  }, [summary, selectedSellerId]);

  // Reset seller filter when branch changes
  useEffect(() => {
    setSelectedSellerId("all");
  }, [selectedBranchId]);

  // Available sellers for the dropdown (from unfiltered summary)
  const availableSellers = summary
    ? summary.sellers
        .filter((s) => s.sellerId !== null)
        .map((s) => ({ id: s.sellerId!, name: s.sellerName }))
    : [];

  return {
    selectedYear,
    setSelectedYear,
    selectedMonth,
    setSelectedMonth,
    selectedBranchId,
    setSelectedBranchId,
    selectedSellerId,
    setSelectedSellerId,
    branches,
    availableSellers,
    years,
    isLoading,
    summary: filteredSummary,
    unfilteredSummary: summary,
    allBranchSummaries,
    refetch: loadData,
    MONTHS,
  };
}

function mergeSummaries(summaries: PeriodSummary[], year: number, month: number): PeriodSummary {
  const sellerMap: Record<string, SellerSummary> = {};

  summaries.forEach((s) => {
    s.sellers.forEach((sel) => {
      const key = sel.sellerId || "__unassigned__";
      if (!sellerMap[key]) {
        sellerMap[key] = { ...sel };
      } else {
        sellerMap[key].totalSales += sel.totalSales;
        sellerMap[key].totalCost += sel.totalCost;
        sellerMap[key].grossProfit += sel.grossProfit;
        sellerMap[key].budget += sel.budget;
        sellerMap[key].productSales += sel.productSales;
        sellerMap[key].serviceSales += sel.serviceSales;
        sellerMap[key].projectSales += sel.projectSales;
      }
    });
  });

  const sellers = Object.values(sellerMap)
    .map((s) => ({
      ...s,
      margin: s.totalSales > 0 ? (s.grossProfit / s.totalSales) * 100 : 0,
      budgetPct: s.budget > 0 ? (s.totalSales / s.budget) * 100 : 0,
    }))
    .sort((a, b) => b.totalSales - a.totalSales);

  const allExpenses: ExpenseCategory[] = summaries.flatMap((s) => s.expensesByCategory);
  const sellerExpenses: Record<string, number> = {};
  let generalExpenses = 0;
  summaries.forEach((s) => {
    generalExpenses += s.generalExpenses;
    Object.entries(s.sellerExpenses).forEach(([k, v]) => {
      sellerExpenses[k] = (sellerExpenses[k] || 0) + v;
    });
  });

  const totalSales = sellers.reduce((s, x) => s + x.totalSales, 0);
  const totalCost = sellers.reduce((s, x) => s + x.totalCost, 0);
  const grossProfit = totalSales - totalCost;
  const totalExpenses = allExpenses.reduce((s, e) => s + e.amount, 0);
  const netProfit = grossProfit - totalExpenses;
  const totalBudget = sellers.reduce((s, x) => s + x.budget, 0);

  return {
    periodId: "merged",
    year,
    month,
    monthName: MONTHS[month - 1],
    branchId: "all",
    branchName: "Todas las sucursales",
    totalSales,
    totalCost,
    grossProfit,
    grossMargin: totalSales > 0 ? (grossProfit / totalSales) * 100 : 0,
    totalExpenses,
    netProfit,
    netMargin: totalSales > 0 ? (netProfit / totalSales) * 100 : 0,
    totalBudget,
    budgetPct: totalBudget > 0 ? (totalSales / totalBudget) * 100 : 0,
    sellers,
    expensesByCategory: allExpenses,
    sellerExpenses,
    generalExpenses,
  };
}
