import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { startOfMonth, endOfMonth, subMonths, addDays, differenceInDays, isAfter, isBefore, parseISO } from 'date-fns';

interface InvoiceData {
  id: string;
  invoice_number: string;
  amount: number;
  currency: 'MXN' | 'USD';
  due_date: string;
  issue_date: string;
  payment_status: string;
  paid_amount: number;
  branch_id: string | null;
  collaborator_id: string | null;
  client_id: string | null;
  collection_date: string | null;
}

export interface SellerKPIs {
  totalInvoices: number;
  totalPending: number;
  totalPendingAmount: number;
  totalPendingAmountUSD: number;
  collectionRate: number;
  collectionRateTrend: number | null;
  avgCollectionDays: number;
  overdueCount: number;
  paidCount: number;
  paidThisMonth: number;
  dueSoon: number; // next 7 days
  collectedThisMonth: number;
  collectedThisMonthUSD: number;
}

export interface ClientKPIs {
  totalActiveClients: number;
  totalPendingBalance: number;
  totalPendingBalanceUSD: number;
  clientsOnTime: number;
  clientsOnTimePercent: number;
  clientsOverdue: number;
  clientsOverduePercent: number;
  avgPaymentDays: number;
  avgPaymentDaysTrend: number | null;
  overdueAmount: number;
  overdueAmountUSD: number;
  dueSoonAmount: number;
  dueSoonAmountUSD: number;
  dueSoonCount: number;
}

export interface ManagerKPIs {
  collectedThisPeriod: number;
  collectedThisPeriodUSD: number;
  collectionTrend: number | null;
  totalPortfolio: number;
  totalPortfolioUSD: number;
  collectionEfficiency: number;
  efficiencyTrend: number | null;
  invoicesIssued: number;
  invoicesPaid: number;
  invoicesPaidPercent: number;
  invoicesOverdue: number;
  overdueAmount: number;
  avgCollectionDays: number;
  activeSellers: number;
  activeBranches: number;
  topSeller: { name: string; amount: number } | null;
}

// Fetch all invoices for KPI calculations
function useAllInvoices() {
  return useQuery({
    queryKey: ['invoices-for-kpis'],
    queryFn: async (): Promise<InvoiceData[]> => {
      const { data, error } = await supabase
        .from('invoices')
        .select('id, invoice_number, amount, currency, due_date, issue_date, payment_status, paid_amount, branch_id, collaborator_id, client_id, collection_date')
        .order('due_date');

      if (error) throw error;
      return (data || []) as InvoiceData[];
    },
  });
}

// Fetch collaborators for top seller calculation
function useCollaboratorsMap() {
  return useQuery({
    queryKey: ['collaborators-map'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('collaborators')
        .select('id, name')
        .eq('is_active', true);

      if (error) throw error;
      
      const map: Record<string, string> = {};
      (data || []).forEach((c: any) => {
        map[c.id] = c.name;
      });
      return map;
    },
  });
}

export function useSellerKPIs(branchId?: string, sellerId?: string): { data: SellerKPIs | null; isLoading: boolean } {
  const { data: invoices, isLoading } = useAllInvoices();

  const kpis = useMemo(() => {
    if (!invoices) return null;

    const today = new Date();
    const thisMonthStart = startOfMonth(today);
    const thisMonthEnd = endOfMonth(today);
    const lastMonthStart = startOfMonth(subMonths(today, 1));
    const lastMonthEnd = endOfMonth(subMonths(today, 1));
    const sevenDaysFromNow = addDays(today, 7);

    // Filter by branch and seller if provided
    let filtered = invoices;
    if (branchId) {
      filtered = filtered.filter(inv => inv.branch_id === branchId);
    }
    if (sellerId) {
      filtered = filtered.filter(inv => inv.collaborator_id === sellerId);
    }

    const totalInvoices = filtered.length;
    const pending = filtered.filter(inv => inv.payment_status !== 'paid');
    const paid = filtered.filter(inv => inv.payment_status === 'paid');
    const overdue = pending.filter(inv => isBefore(parseISO(inv.due_date), today));
    
    // Due in next 7 days (not overdue yet)
    const dueSoon = pending.filter(inv => {
      const dueDate = parseISO(inv.due_date);
      return isAfter(dueDate, today) && isBefore(dueDate, sevenDaysFromNow);
    });

    // Paid this month
    const paidThisMonth = paid.filter(inv => {
      if (!inv.collection_date) return false;
      const collDate = parseISO(inv.collection_date);
      return isAfter(collDate, thisMonthStart) && isBefore(collDate, thisMonthEnd);
    });

    // Calculate amounts
    const totalPendingAmount = pending.filter(i => i.currency === 'MXN').reduce((sum, i) => sum + (i.amount - i.paid_amount), 0);
    const totalPendingAmountUSD = pending.filter(i => i.currency === 'USD').reduce((sum, i) => sum + (i.amount - i.paid_amount), 0);
    
    const collectedThisMonth = paidThisMonth.filter(i => i.currency === 'MXN').reduce((sum, i) => sum + i.amount, 0);
    const collectedThisMonthUSD = paidThisMonth.filter(i => i.currency === 'USD').reduce((sum, i) => sum + i.amount, 0);

    // Collection rate (paid / total issued this month and last month)
    const issuedTotal = filtered.length;
    const collectionRate = issuedTotal > 0 ? Math.round((paid.length / issuedTotal) * 100) : 0;

    // Last month rate for trend
    const lastMonthPaid = paid.filter(inv => {
      if (!inv.collection_date) return false;
      const collDate = parseISO(inv.collection_date);
      return isAfter(collDate, lastMonthStart) && isBefore(collDate, lastMonthEnd);
    });
    const lastMonthTotal = filtered.filter(inv => {
      const issueDate = parseISO(inv.issue_date);
      return isAfter(issueDate, lastMonthStart) && isBefore(issueDate, lastMonthEnd);
    });
    const lastMonthRate = lastMonthTotal.length > 0 ? Math.round((lastMonthPaid.length / lastMonthTotal.length) * 100) : null;
    const collectionRateTrend = lastMonthRate !== null ? collectionRate - lastMonthRate : null;

    // Average collection days (for paid invoices with collection_date)
    const paidWithDates = paid.filter(inv => inv.collection_date);
    const avgCollectionDays = paidWithDates.length > 0
      ? Math.round(paidWithDates.reduce((sum, inv) => {
          return sum + differenceInDays(parseISO(inv.collection_date!), parseISO(inv.issue_date));
        }, 0) / paidWithDates.length)
      : 0;

    return {
      totalInvoices,
      totalPending: pending.length,
      totalPendingAmount,
      totalPendingAmountUSD,
      collectionRate,
      collectionRateTrend,
      avgCollectionDays,
      overdueCount: overdue.length,
      paidCount: paid.length,
      paidThisMonth: paidThisMonth.length,
      dueSoon: dueSoon.length,
      collectedThisMonth,
      collectedThisMonthUSD,
    };
  }, [invoices, branchId, sellerId]);

  return { data: kpis, isLoading };
}

export function useClientKPIs(branchId?: string, sellerId?: string, clientId?: string): { data: ClientKPIs | null; isLoading: boolean } {
  const { data: invoices, isLoading } = useAllInvoices();

  const kpis = useMemo(() => {
    if (!invoices) return null;

    const today = new Date();
    const sevenDaysFromNow = addDays(today, 7);

    // Filter
    let filtered = invoices;
    if (branchId) filtered = filtered.filter(inv => inv.branch_id === branchId);
    if (sellerId) filtered = filtered.filter(inv => inv.collaborator_id === sellerId);
    if (clientId) filtered = filtered.filter(inv => inv.client_id === clientId);

    // Get unique clients with pending invoices
    const clientsWithPending = new Set<string>();
    const clientsWithOverdue = new Set<string>();
    
    const pending = filtered.filter(inv => inv.payment_status !== 'paid');
    const paid = filtered.filter(inv => inv.payment_status === 'paid');
    
    pending.forEach(inv => {
      if (inv.client_id) {
        clientsWithPending.add(inv.client_id);
        if (isBefore(parseISO(inv.due_date), today)) {
          clientsWithOverdue.add(inv.client_id);
        }
      }
    });

    const totalActiveClients = clientsWithPending.size;
    const clientsOverdue = clientsWithOverdue.size;
    const clientsOnTime = totalActiveClients - clientsOverdue;

    // Amounts
    const pendingMXN = pending.filter(i => i.currency === 'MXN');
    const pendingUSD = pending.filter(i => i.currency === 'USD');
    
    const totalPendingBalance = pendingMXN.reduce((sum, i) => sum + (i.amount - i.paid_amount), 0);
    const totalPendingBalanceUSD = pendingUSD.reduce((sum, i) => sum + (i.amount - i.paid_amount), 0);

    const overdue = pending.filter(inv => isBefore(parseISO(inv.due_date), today));
    const overdueAmount = overdue.filter(i => i.currency === 'MXN').reduce((sum, i) => sum + (i.amount - i.paid_amount), 0);
    const overdueAmountUSD = overdue.filter(i => i.currency === 'USD').reduce((sum, i) => sum + (i.amount - i.paid_amount), 0);

    const dueSoon = pending.filter(inv => {
      const dueDate = parseISO(inv.due_date);
      return isAfter(dueDate, today) && isBefore(dueDate, sevenDaysFromNow);
    });
    const dueSoonAmount = dueSoon.filter(i => i.currency === 'MXN').reduce((sum, i) => sum + (i.amount - i.paid_amount), 0);
    const dueSoonAmountUSD = dueSoon.filter(i => i.currency === 'USD').reduce((sum, i) => sum + (i.amount - i.paid_amount), 0);

    // Average payment days
    const paidWithDates = paid.filter(inv => inv.collection_date);
    const avgPaymentDays = paidWithDates.length > 0
      ? Math.round(paidWithDates.reduce((sum, inv) => {
          return sum + differenceInDays(parseISO(inv.collection_date!), parseISO(inv.issue_date));
        }, 0) / paidWithDates.length)
      : 0;

    return {
      totalActiveClients,
      totalPendingBalance,
      totalPendingBalanceUSD,
      clientsOnTime,
      clientsOnTimePercent: totalActiveClients > 0 ? Math.round((clientsOnTime / totalActiveClients) * 100) : 0,
      clientsOverdue,
      clientsOverduePercent: totalActiveClients > 0 ? Math.round((clientsOverdue / totalActiveClients) * 100) : 0,
      avgPaymentDays,
      avgPaymentDaysTrend: null, // Could calculate vs last period
      overdueAmount,
      overdueAmountUSD,
      dueSoonAmount,
      dueSoonAmountUSD,
      dueSoonCount: dueSoon.length,
    };
  }, [invoices, branchId, sellerId, clientId]);

  return { data: kpis, isLoading };
}

export function useManagerKPIs(branchId?: string, period?: string): { data: ManagerKPIs | null; isLoading: boolean } {
  const { data: invoices, isLoading: invoicesLoading } = useAllInvoices();
  const { data: collaboratorsMap, isLoading: collabLoading } = useCollaboratorsMap();

  const kpis = useMemo(() => {
    if (!invoices || !collaboratorsMap) return null;

    const today = new Date();
    const thisMonthStart = startOfMonth(today);
    const thisMonthEnd = endOfMonth(today);
    const lastMonthStart = startOfMonth(subMonths(today, 1));
    const lastMonthEnd = endOfMonth(subMonths(today, 1));

    // Determine period range
    let periodStart: Date;
    let periodEnd: Date = today;
    
    switch (period) {
      case 'week':
        periodStart = addDays(today, -7);
        break;
      case 'quarter':
        periodStart = addDays(today, -90);
        break;
      case 'year':
        periodStart = addDays(today, -365);
        break;
      case 'month':
      default:
        periodStart = thisMonthStart;
        periodEnd = thisMonthEnd;
    }

    // Filter by branch
    let filtered = invoices;
    if (branchId) {
      filtered = filtered.filter(inv => inv.branch_id === branchId);
    }

    const pending = filtered.filter(inv => inv.payment_status !== 'paid');
    const paid = filtered.filter(inv => inv.payment_status === 'paid');
    const overdue = pending.filter(inv => isBefore(parseISO(inv.due_date), today));

    // Invoices issued in period
    const issuedInPeriod = filtered.filter(inv => {
      const issueDate = parseISO(inv.issue_date);
      return isAfter(issueDate, periodStart) && isBefore(issueDate, periodEnd);
    });

    // Collected in period
    const collectedInPeriod = paid.filter(inv => {
      if (!inv.collection_date) return false;
      const collDate = parseISO(inv.collection_date);
      return isAfter(collDate, periodStart) && isBefore(collDate, periodEnd);
    });

    const collectedThisPeriod = collectedInPeriod.filter(i => i.currency === 'MXN').reduce((sum, i) => sum + i.amount, 0);
    const collectedThisPeriodUSD = collectedInPeriod.filter(i => i.currency === 'USD').reduce((sum, i) => sum + i.amount, 0);

    // Last period for trend
    const lastPeriodCollected = paid.filter(inv => {
      if (!inv.collection_date) return false;
      const collDate = parseISO(inv.collection_date);
      return isAfter(collDate, lastMonthStart) && isBefore(collDate, lastMonthEnd);
    });
    const lastPeriodAmount = lastPeriodCollected.reduce((sum, i) => sum + i.amount, 0);
    const collectionTrend = lastPeriodAmount > 0 
      ? Math.round(((collectedThisPeriod - lastPeriodAmount) / lastPeriodAmount) * 100) 
      : null;

    // Total portfolio (all pending)
    const totalPortfolio = pending.filter(i => i.currency === 'MXN').reduce((sum, i) => sum + (i.amount - i.paid_amount), 0);
    const totalPortfolioUSD = pending.filter(i => i.currency === 'USD').reduce((sum, i) => sum + (i.amount - i.paid_amount), 0);

    // Efficiency: % of invoices paid on time (before due date)
    const paidOnTime = paid.filter(inv => {
      if (!inv.collection_date) return false;
      return isBefore(parseISO(inv.collection_date), parseISO(inv.due_date));
    });
    const collectionEfficiency = paid.length > 0 ? Math.round((paidOnTime.length / paid.length) * 100) : 0;

    // Overdue amount
    const overdueAmount = overdue.reduce((sum, i) => sum + (i.amount - i.paid_amount), 0);

    // Average collection days
    const paidWithDates = paid.filter(inv => inv.collection_date);
    const avgCollectionDays = paidWithDates.length > 0
      ? Math.round(paidWithDates.reduce((sum, inv) => {
          return sum + differenceInDays(parseISO(inv.collection_date!), parseISO(inv.issue_date));
        }, 0) / paidWithDates.length)
      : 0;

    // Active sellers and branches
    const activeSellers = new Set(filtered.map(inv => inv.collaborator_id).filter(Boolean)).size;
    const activeBranches = new Set(filtered.map(inv => inv.branch_id).filter(Boolean)).size;

    // Top seller by collected amount
    const sellerAmounts: Record<string, number> = {};
    collectedInPeriod.forEach(inv => {
      if (inv.collaborator_id) {
        sellerAmounts[inv.collaborator_id] = (sellerAmounts[inv.collaborator_id] || 0) + inv.amount;
      }
    });
    
    let topSeller: { name: string; amount: number } | null = null;
    let maxAmount = 0;
    for (const [sellerId, amount] of Object.entries(sellerAmounts)) {
      if (amount > maxAmount) {
        maxAmount = amount;
        topSeller = { name: collaboratorsMap[sellerId] || 'Desconocido', amount };
      }
    }

    return {
      collectedThisPeriod,
      collectedThisPeriodUSD,
      collectionTrend,
      totalPortfolio,
      totalPortfolioUSD,
      collectionEfficiency,
      efficiencyTrend: null,
      invoicesIssued: issuedInPeriod.length,
      invoicesPaid: paid.length,
      invoicesPaidPercent: filtered.length > 0 ? Math.round((paid.length / filtered.length) * 100) : 0,
      invoicesOverdue: overdue.length,
      overdueAmount,
      avgCollectionDays,
      activeSellers,
      activeBranches,
      topSeller,
    };
  }, [invoices, collaboratorsMap, branchId, period]);

  return { data: kpis, isLoading: invoicesLoading || collabLoading };
}

// Helper to format currency
export function formatCurrencyKPI(amount: number, currency: 'MXN' | 'USD' = 'MXN'): string {
  const prefix = currency === 'USD' ? 'US$' : '$';
  if (amount >= 1000000) {
    return `${prefix}${(amount / 1000000).toFixed(1)}M`;
  }
  if (amount >= 1000) {
    return `${prefix}${(amount / 1000).toFixed(0)}K`;
  }
  return `${prefix}${amount.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

export function formatFullCurrency(amount: number, currency: 'MXN' | 'USD' = 'MXN'): string {
  const prefix = currency === 'USD' ? 'US$' : '$';
  return `${prefix}${amount.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
