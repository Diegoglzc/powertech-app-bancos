import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { 
  startOfMonth, 
  endOfMonth, 
  subMonths, 
  differenceInDays, 
  parseISO,
  isBefore,
  isAfter,
  format,
  startOfYear,
  endOfYear
} from 'date-fns';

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
  seller_id: string | null;
  client_id: string | null;
  collection_date: string | null;
}

interface ClientData {
  id: string;
  name: string;
}

interface CollaboratorData {
  id: string;
  name: string;
  branch_id: string;
}

interface BranchData {
  id: string;
  name: string;
}

// DSO KPI - Monthly with historical trend
export interface DSOData {
  current: number;
  history: { month: string; monthLabel: string; value: number }[];
}

// Collection Efficiency KPI
export interface EfficiencyData {
  current: number;
  history: { month: string; monthLabel: string; value: number }[];
}

// Aging bucket data
export interface AgingBucketData {
  current: number;
  bucket030: number;
  bucket3160: number;
  bucket6190: number;
  bucket90plus: number;
  total: number;
}

// Aging by seller/branch
export interface AgingByEntity {
  id: string;
  name: string;
  aging: AgingBucketData;
}

// Delinquency rate by seller
export interface DelinquencyRate {
  sellerId: string;
  sellerName: string;
  rate: number;
  overdueAmount: number;
  totalAmount: number;
}

// Client excess payment days
export interface ClientExcessDays {
  clientId: string;
  clientName: string;
  avgExcessDays: number;
  invoiceCount: number;
  hasActivityThisYear: boolean;
}

// Complete KPIs data
export interface CollectionKPIsData {
  dsoGeneral: DSOData;
  dsoByBranch: { branchId: string; branchName: string; data: DSOData }[];
  dsoByBranchSeller: { branchId: string; branchName: string; sellers: { sellerId: string; sellerName: string; data: DSOData }[] }[];
  efficiency: EfficiencyData;
  agingByBranch: AgingByEntity[];
  agingBySeller: AgingByEntity[];
  delinquencyBySeller: DelinquencyRate[];
  clientExcessDays: ClientExcessDays[];
  inactiveClients: ClientExcessDays[];
}

// Fetch all data needed for KPI calculations
function useKPIData() {
  return useQuery({
    queryKey: ['collection-kpis-data'],
    queryFn: async () => {
      const [invoicesRes, clientsRes, collaboratorsRes, branchesRes] = await Promise.all([
        supabase
          .from('invoices')
          .select('id, invoice_number, amount, currency, due_date, issue_date, payment_status, paid_amount, branch_id, collaborator_id, seller_id, client_id, collection_date')
          .order('issue_date'),
        supabase
          .from('clients')
          .select('id, name')
          .eq('is_active', true),
        supabase
          .from('collaborators')
          .select('id, name, branch_id')
          .eq('is_seller', true)
          .eq('is_active', true),
        supabase
          .from('branches')
          .select('id, name')
          .eq('is_active', true),
      ]);

      if (invoicesRes.error) throw invoicesRes.error;
      if (clientsRes.error) throw clientsRes.error;
      if (collaboratorsRes.error) throw collaboratorsRes.error;
      if (branchesRes.error) throw branchesRes.error;

      return {
        invoices: (invoicesRes.data || []) as InvoiceData[],
        clients: (clientsRes.data || []) as ClientData[],
        collaborators: (collaboratorsRes.data || []) as CollaboratorData[],
        branches: (branchesRes.data || []) as BranchData[],
      };
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

// Calculate DSO for a set of invoices in a given period
function calculateDSO(
  invoices: InvoiceData[],
  periodStart: Date,
  periodEnd: Date
): number {
  // Filter credit invoices (issue_date < due_date means credit sale)
  const creditInvoices = invoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    const dueDate = parseISO(inv.due_date);
    return isBefore(issueDate, dueDate); // Credit sale if issue < due
  });

  // Pending receivables at period end
  const pendingAtPeriodEnd = creditInvoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    // Invoice was issued before or during period
    if (isAfter(issueDate, periodEnd)) return false;
    // And is still pending (not paid or paid after period end)
    if (inv.payment_status === 'paid' && inv.collection_date) {
      const collectionDate = parseISO(inv.collection_date);
      return isAfter(collectionDate, periodEnd);
    }
    return inv.payment_status !== 'paid';
  });

  const pendingAmount = pendingAtPeriodEnd.reduce((sum, inv) => 
    sum + (inv.amount - inv.paid_amount), 0
  );

  // Credit sales in the period
  const salesInPeriod = creditInvoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    return !isBefore(issueDate, periodStart) && !isAfter(issueDate, periodEnd);
  });

  const totalCreditSales = salesInPeriod.reduce((sum, inv) => sum + inv.amount, 0);

  if (totalCreditSales === 0) return 0;

  // DSO = (Pending Receivables / Credit Sales) * 30 days
  const dso = (pendingAmount / totalCreditSales) * 30;
  return Math.round(dso * 10) / 10; // One decimal
}

// Calculate Collection Efficiency for a month
function calculateEfficiency(
  invoices: InvoiceData[],
  periodStart: Date,
  periodEnd: Date
): number {
  const prevMonthEnd = subMonths(periodStart, 0);
  prevMonthEnd.setDate(0); // Last day of previous month
  const prevMonthStart = startOfMonth(prevMonthEnd);

  // Initial balance: pending at start of period
  const initialBalance = invoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    if (isAfter(issueDate, prevMonthEnd)) return false;
    if (inv.payment_status === 'paid' && inv.collection_date) {
      const collDate = parseISO(inv.collection_date);
      return isAfter(collDate, prevMonthEnd);
    }
    return inv.payment_status !== 'paid';
  }).reduce((sum, inv) => sum + (inv.amount - inv.paid_amount), 0);

  // Credit sales in period
  const creditSalesInPeriod = invoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    const dueDate = parseISO(inv.due_date);
    return isBefore(issueDate, dueDate) && // Credit sale
           !isBefore(issueDate, periodStart) && 
           !isAfter(issueDate, periodEnd);
  }).reduce((sum, inv) => sum + inv.amount, 0);

  // Final balance: pending at end of period
  const finalBalance = invoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    if (isAfter(issueDate, periodEnd)) return false;
    if (inv.payment_status === 'paid' && inv.collection_date) {
      const collDate = parseISO(inv.collection_date);
      return isAfter(collDate, periodEnd);
    }
    return inv.payment_status !== 'paid';
  }).reduce((sum, inv) => sum + (inv.amount - inv.paid_amount), 0);

  // Current (non-overdue) balance at end of period
  const currentBalance = invoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    const dueDate = parseISO(inv.due_date);
    if (isAfter(issueDate, periodEnd)) return false;
    if (inv.payment_status === 'paid') return false;
    // Not overdue at period end
    return !isBefore(dueDate, periodEnd);
  }).reduce((sum, inv) => sum + (inv.amount - inv.paid_amount), 0);

  const numerator = initialBalance + creditSalesInPeriod - finalBalance;
  const denominator = initialBalance + creditSalesInPeriod - currentBalance;

  if (denominator <= 0) return 100; // Perfect efficiency if nothing to collect

  const efficiency = (numerator / denominator) * 100;
  return Math.min(100, Math.max(0, Math.round(efficiency * 10) / 10));
}

// Get aging bucket for an invoice
function getAgingBucket(dueDate: string, today: Date): keyof AgingBucketData {
  const due = parseISO(dueDate);
  const daysOverdue = differenceInDays(today, due);
  
  if (daysOverdue <= 0) return 'current';
  if (daysOverdue <= 30) return 'bucket030';
  if (daysOverdue <= 60) return 'bucket3160';
  if (daysOverdue <= 90) return 'bucket6190';
  return 'bucket90plus';
}

// Main hook for collection KPIs
export function useCollectionKPIs(): { data: CollectionKPIsData | null; isLoading: boolean } {
  const { data: kpiData, isLoading } = useKPIData();

  const kpis = useMemo(() => {
    if (!kpiData) return null;

    const { invoices, clients, collaborators, branches } = kpiData;
    const today = new Date();
    const currentMonthStart = startOfMonth(today);
    const currentMonthEnd = endOfMonth(today);
    const yearStart = startOfYear(today);
    const yearEnd = endOfYear(today);

    // Generate last 12 months for history
    const monthsHistory: { start: Date; end: Date; label: string; key: string }[] = [];
    for (let i = 11; i >= 0; i--) {
      const monthDate = subMonths(today, i);
      monthsHistory.push({
        start: startOfMonth(monthDate),
        end: endOfMonth(monthDate),
        label: format(monthDate, 'MMM yy'),
        key: format(monthDate, 'yyyy-MM'),
      });
    }

    // =====================
    // DSO General
    // =====================
    const currentDSO = calculateDSO(invoices, currentMonthStart, currentMonthEnd);
    const dsoHistory = monthsHistory.map(m => ({
      month: m.key,
      monthLabel: m.label,
      value: calculateDSO(invoices, m.start, m.end),
    }));

    const dsoGeneral: DSOData = {
      current: currentDSO,
      history: dsoHistory,
    };

    // =====================
    // DSO by Branch
    // =====================
    const dsoByBranch = branches.map(branch => {
      const branchInvoices = invoices.filter(inv => inv.branch_id === branch.id);
      const current = calculateDSO(branchInvoices, currentMonthStart, currentMonthEnd);
      const history = monthsHistory.map(m => ({
        month: m.key,
        monthLabel: m.label,
        value: calculateDSO(branchInvoices, m.start, m.end),
      }));

      return {
        branchId: branch.id,
        branchName: branch.name,
        data: { current, history },
      };
    });

    // =====================
    // DSO by Branch > Seller
    // =====================
    const dsoByBranchSeller = branches.map(branch => {
      const branchSellers = collaborators.filter(c => c.branch_id === branch.id);
      
      const sellers = branchSellers.map(seller => {
        const sellerInvoices = invoices.filter(inv => 
          inv.seller_id === seller.id || inv.collaborator_id === seller.id
        );
        const current = calculateDSO(sellerInvoices, currentMonthStart, currentMonthEnd);
        const history = monthsHistory.map(m => ({
          month: m.key,
          monthLabel: m.label,
          value: calculateDSO(sellerInvoices, m.start, m.end),
        }));

        return {
          sellerId: seller.id,
          sellerName: seller.name,
          data: { current, history },
        };
      });

      return {
        branchId: branch.id,
        branchName: branch.name,
        sellers,
      };
    });

    // =====================
    // Efficiency (General only)
    // =====================
    const currentEfficiency = calculateEfficiency(invoices, currentMonthStart, currentMonthEnd);
    const efficiencyHistory = monthsHistory.map(m => ({
      month: m.key,
      monthLabel: m.label,
      value: calculateEfficiency(invoices, m.start, m.end),
    }));

    const efficiency: EfficiencyData = {
      current: currentEfficiency,
      history: efficiencyHistory,
    };

    // =====================
    // Aging by Branch
    // =====================
    const pendingInvoices = invoices.filter(inv => inv.payment_status !== 'paid');
    
    const agingByBranch: AgingByEntity[] = branches.map(branch => {
      const branchPending = pendingInvoices.filter(inv => inv.branch_id === branch.id);
      const aging: AgingBucketData = {
        current: 0, bucket030: 0, bucket3160: 0, bucket6190: 0, bucket90plus: 0, total: 0
      };

      branchPending.forEach(inv => {
        const pendingAmount = inv.amount - inv.paid_amount;
        const bucket = getAgingBucket(inv.due_date, today);
        aging[bucket] += pendingAmount;
        aging.total += pendingAmount;
      });

      return { id: branch.id, name: branch.name, aging };
    });

    // =====================
    // Aging by Seller
    // =====================
    const agingBySeller: AgingByEntity[] = collaborators.map(seller => {
      const sellerPending = pendingInvoices.filter(inv => 
        inv.seller_id === seller.id || inv.collaborator_id === seller.id
      );
      const aging: AgingBucketData = {
        current: 0, bucket030: 0, bucket3160: 0, bucket6190: 0, bucket90plus: 0, total: 0
      };

      sellerPending.forEach(inv => {
        const pendingAmount = inv.amount - inv.paid_amount;
        const bucket = getAgingBucket(inv.due_date, today);
        aging[bucket] += pendingAmount;
        aging.total += pendingAmount;
      });

      return { id: seller.id, name: seller.name, aging };
    }).filter(s => s.aging.total > 0); // Only sellers with pending invoices

    // =====================
    // Delinquency Rate by Seller
    // =====================
    const delinquencyBySeller: DelinquencyRate[] = collaborators.map(seller => {
      const sellerPending = pendingInvoices.filter(inv => 
        inv.seller_id === seller.id || inv.collaborator_id === seller.id
      );
      
      let overdueAmount = 0;
      let totalAmount = 0;

      sellerPending.forEach(inv => {
        const pendingAmount = inv.amount - inv.paid_amount;
        totalAmount += pendingAmount;
        
        const dueDate = parseISO(inv.due_date);
        if (isBefore(dueDate, today)) {
          overdueAmount += pendingAmount;
        }
      });

      const rate = totalAmount > 0 ? (overdueAmount / totalAmount) * 100 : 0;

      return {
        sellerId: seller.id,
        sellerName: seller.name,
        rate: Math.round(rate * 10) / 10,
        overdueAmount,
        totalAmount,
      };
    }).filter(s => s.totalAmount > 0)
      .sort((a, b) => b.rate - a.rate);

    // =====================
    // Client Excess Payment Days
    // =====================
    const clientsMap = new Map(clients.map(c => [c.id, c.name]));
    const paidInvoices = invoices.filter(inv => 
      inv.payment_status === 'paid' && inv.collection_date
    );

    const clientPaymentData: Map<string, { totalExcess: number; count: number; hasActivity: boolean }> = new Map();

    // Initialize all clients
    clients.forEach(client => {
      clientPaymentData.set(client.id, { totalExcess: 0, count: 0, hasActivity: false });
    });

    // Calculate excess days for each paid invoice in current year
    paidInvoices.forEach(inv => {
      if (!inv.client_id || !inv.collection_date) return;

      const collectionDate = parseISO(inv.collection_date);
      // Check if payment was this year
      if (!isAfter(collectionDate, yearStart) || isAfter(collectionDate, yearEnd)) return;

      const issueDate = parseISO(inv.issue_date);
      const dueDate = parseISO(inv.due_date);

      // Payment terms = due_date - issue_date
      const paymentTerms = differenceInDays(dueDate, issueDate);
      // Actual payment days = collection_date - issue_date
      const actualPaymentDays = differenceInDays(collectionDate, issueDate);
      // Excess = actual - terms
      const excessDays = actualPaymentDays - paymentTerms;

      const clientData = clientPaymentData.get(inv.client_id);
      if (clientData) {
        clientData.totalExcess += excessDays;
        clientData.count += 1;
        clientData.hasActivity = true;
      }
    });

    // Check for invoices (even pending) in current year
    invoices.forEach(inv => {
      if (!inv.client_id) return;
      const issueDate = parseISO(inv.issue_date);
      if (isAfter(issueDate, yearStart) && !isAfter(issueDate, yearEnd)) {
        const clientData = clientPaymentData.get(inv.client_id);
        if (clientData) {
          clientData.hasActivity = true;
        }
      }
    });

    const clientExcessDays: ClientExcessDays[] = [];
    const inactiveClients: ClientExcessDays[] = [];

    clientPaymentData.forEach((data, clientId) => {
      const clientName = clientsMap.get(clientId) || 'Cliente desconocido';
      const avgExcessDays = data.count > 0 ? Math.round(data.totalExcess / data.count) : 0;

      const entry: ClientExcessDays = {
        clientId,
        clientName,
        avgExcessDays,
        invoiceCount: data.count,
        hasActivityThisYear: data.hasActivity,
      };

      if (data.hasActivity) {
        clientExcessDays.push(entry);
      } else {
        inactiveClients.push(entry);
      }
    });

    // Sort by excess days (highest first)
    clientExcessDays.sort((a, b) => b.avgExcessDays - a.avgExcessDays);
    inactiveClients.sort((a, b) => a.clientName.localeCompare(b.clientName));

    return {
      dsoGeneral,
      dsoByBranch,
      dsoByBranchSeller,
      efficiency,
      agingByBranch,
      agingBySeller,
      delinquencyBySeller,
      clientExcessDays,
      inactiveClients,
    };
  }, [kpiData]);

  return { data: kpis, isLoading };
}
