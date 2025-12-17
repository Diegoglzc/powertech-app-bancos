import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format, differenceInDays, eachDayOfInterval, eachWeekOfInterval, eachMonthOfInterval, startOfWeek, endOfWeek, startOfMonth, endOfMonth, getWeek } from 'date-fns';
import { es } from 'date-fns/locale';

interface CashFlowEntry {
  id: string;
  scheduled_date: string;
  executed_date: string | null;
  is_executed: boolean;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  description: string | null;
  category?: { name: string } | null;
  contact?: { name: string } | null;
  account?: { account_alias: string; currency: string } | null;
}

interface RecurringInstance {
  id: string;
  due_date: string;
  status: string;
  expected_amount: number;
  actual_amount: number | null;
  recurring_charge?: {
    description: string;
    currency: string;
    category?: { name: string } | null;
    contact?: { name: string } | null;
    bank_account?: { account_alias: string } | null;
  } | null;
}

interface BankMovement {
  id: string;
  movement_date: string;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  description: string | null;
  category?: { name: string } | null;
  contact?: { name: string } | null;
  account?: { account_alias: string; currency: string } | null;
}

export type ReportGranularity = 'daily' | 'weekly' | 'monthly';

// Categories that represent "real income" (client payments) - exact match
const REAL_INCOME_CATEGORIES = ['pago de cliente'];

export const determineGranularity = (startDate: Date, endDate: Date): ReportGranularity => {
  const days = differenceInDays(endDate, startDate);
  if (days <= 14) return 'daily';
  if (days <= 90) return 'weekly';
  return 'monthly';
};

export interface ExchangeRateInfo {
  rate: number;
  date: string;
  source: string;
}

export const generateCashFlowReport = async (
  startDate: string,
  endDate: string,
  entries: CashFlowEntry[],
  recurringInstances: RecurringInstance[],
  currency: 'MXN' | 'USD' | 'COMBINED',
  currentBalance: number,
  logoBase64?: string,
  forceGranularity?: ReportGranularity,
  bankMovements?: BankMovement[],
  exchangeRateInfo?: ExchangeRateInfo
) => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  let yPosition = margin;

  // Colors based on Power Tech branding
  const primaryColor: [number, number, number] = [191, 206, 77]; // #bfce4d
  const secondaryColor: [number, number, number] = [29, 54, 60]; // #1d363c
  const grayColor: [number, number, number] = [100, 100, 100];
  
  // Green tones for income
  const incomeGreenDark: [number, number, number] = [34, 139, 34]; // Forest green - Real
  const incomeGreenLight: [number, number, number] = [144, 238, 144]; // Light green - Proyectado
  
  // Red tones for expenses
  const expenseRedDark: [number, number, number] = [178, 34, 34]; // Fire brick - Real
  const expenseRedLight: [number, number, number] = [255, 127, 127]; // Light coral - Proyectado

  const start = new Date(startDate + 'T12:00:00');
  const end = new Date(endDate + 'T12:00:00');
  const granularity = forceGranularity || determineGranularity(start, end);

  // For combined reports, use MXN as display currency
  const displayCurrency = currency === 'COMBINED' ? 'MXN' : currency;

  // Format currency helper
  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: displayCurrency === 'USD' ? 'USD' : 'MXN',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  // Short format for axis labels
  const formatAxisValue = (amount: number): string => {
    if (amount >= 1000000) {
      return `${(amount / 1000000).toFixed(1)}M`;
    } else if (amount >= 1000) {
      return `${(amount / 1000).toFixed(0)}K`;
    }
    return amount.toFixed(0);
  };

  // Convert amount to MXN if needed (for combined reports)
  const convertToMXN = (amount: number, accountCurrency: string): number => {
    if (currency !== 'COMBINED') return amount;
    if (accountCurrency === 'USD' && exchangeRateInfo) {
      return amount * exchangeRateInfo.rate;
    }
    return amount;
  };

  // Filter data by currency AND date range (period only)
  const filteredEntries = entries.filter(e => {
    const inDateRange = e.scheduled_date >= startDate && e.scheduled_date <= endDate;
    if (currency === 'COMBINED') {
      return inDateRange && (e.account?.currency === 'MXN' || e.account?.currency === 'USD');
    }
    return e.account?.currency === currency && inDateRange;
  }).map(e => ({
    ...e,
    amount: convertToMXN(e.amount, e.account?.currency || 'MXN')
  }));

  const filteredInstances = recurringInstances.filter(i => {
    const inDateRange = i.due_date >= startDate && i.due_date <= endDate;
    if (currency === 'COMBINED') {
      return inDateRange && (i.recurring_charge?.currency === 'MXN' || i.recurring_charge?.currency === 'USD');
    }
    return i.recurring_charge?.currency === currency && inDateRange;
  }).map(i => ({
    ...i,
    expected_amount: convertToMXN(i.expected_amount, i.recurring_charge?.currency || 'MXN'),
    actual_amount: i.actual_amount ? convertToMXN(i.actual_amount, i.recurring_charge?.currency || 'MXN') : null
  }));
  
  // Filter bank movements by currency and date range
  const filteredMovements = (bankMovements || []).filter(m => {
    const inDateRange = m.movement_date >= startDate && m.movement_date <= endDate;
    if (currency === 'COMBINED') {
      return inDateRange && (m.account?.currency === 'MXN' || m.account?.currency === 'USD');
    }
    return m.account?.currency === currency && inDateRange;
  }).map(m => ({
    ...m,
    amount: convertToMXN(m.amount, m.account?.currency || 'MXN')
  }));

  // Currency display text
  const getCurrencyDisplayText = () => {
    if (currency === 'COMBINED') {
      return 'Combinado (MXN + USD)';
    }
    return currency;
  };

  // Header function for each page
  const addHeader = () => {
    doc.setFillColor(...secondaryColor);
    doc.rect(0, 0, pageWidth, 40, 'F');

    if (logoBase64) {
      try {
        doc.addImage(logoBase64, 'PNG', margin, 8, 40, 24);
      } catch {
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(18);
        doc.setFont('helvetica', 'bold');
        doc.text('POWER TECH', margin, 22);
      }
    } else {
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(18);
      doc.setFont('helvetica', 'bold');
      doc.text('POWER TECH', margin, 22);
    }

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('REPORTE DE FLUJO DE EFECTIVO', pageWidth - margin, 16, { align: 'right' });
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`${format(start, 'dd/MM/yyyy')} - ${format(end, 'dd/MM/yyyy')} (${getCurrencyDisplayText()})`, pageWidth - margin, 26, { align: 'right' });

    // Add exchange rate note for combined reports
    if (currency === 'COMBINED' && exchangeRateInfo) {
      doc.setFontSize(8);
      doc.text(`T.C. DOF: $${exchangeRateInfo.rate.toFixed(4)} MXN/USD (${exchangeRateInfo.date})`, pageWidth - margin, 34, { align: 'right' });
    }

    doc.setFillColor(...primaryColor);
    doc.rect(0, 40, pageWidth, 3, 'F');

    return 50;
  };

  // Footer function
  const addFooter = (pageNum: number, totalPages: number) => {
    const footerY = pageHeight - 10;
    
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, footerY - 5, pageWidth - margin, footerY - 5);
    
    doc.setFontSize(8);
    doc.setTextColor(...grayColor);
    doc.setFont('helvetica', 'normal');
    doc.text(`Generado el ${format(new Date(), "dd/MM/yyyy 'a las' HH:mm", { locale: es })}`, margin, footerY);
    doc.text(`Página ${pageNum} de ${totalPages}`, pageWidth - margin, footerY, { align: 'right' });
  };

  // Generate periods based on granularity
  const generatePeriods = () => {
    if (granularity === 'daily') {
      return eachDayOfInterval({ start, end }).map(date => ({
        label: format(date, 'dd/MM', { locale: es }),
        shortLabel: format(date, 'dd', { locale: es }),
        startDate: date,
        endDate: date,
      }));
    } else if (granularity === 'weekly') {
      return eachWeekOfInterval({ start, end }, { weekStartsOn: 1 }).map(weekStart => ({
        label: `Sem ${getWeek(weekStart, { weekStartsOn: 1 })}`,
        shortLabel: `S${getWeek(weekStart, { weekStartsOn: 1 })}`,
        startDate: startOfWeek(weekStart, { weekStartsOn: 1 }),
        endDate: endOfWeek(weekStart, { weekStartsOn: 1 }),
      }));
    } else {
      return eachMonthOfInterval({ start, end }).map(monthStart => ({
        label: format(monthStart, 'MMM yyyy', { locale: es }),
        shortLabel: format(monthStart, 'MMM', { locale: es }),
        startDate: startOfMonth(monthStart),
        endDate: endOfMonth(monthStart),
      }));
    }
  };

  /**
   * NEW LOGIC for Projected vs Real:
   * - "Projected" = ALL entries/instances that were scheduled for this period (whether executed or not)
   * - "Real/Executed" = bank_movements that actually happened
   * 
   * This means: if something was projected AND then executed, it counts in BOTH.
   * The goal is to measure projection accuracy (deviation between projected and actual).
   */
  const getPeriodData = (periodStart: Date, periodEnd: Date) => {
    const startStr = format(periodStart, 'yyyy-MM-dd');
    const endStr = format(periodEnd, 'yyyy-MM-dd');

    // REAL/EXECUTED: from bank movements
    const periodMovements = filteredMovements.filter(m => 
      m.movement_date >= startStr && m.movement_date <= endStr
    );
    
    const executedIncome = periodMovements.filter(m => m.type === 'income').reduce((s, m) => s + m.amount, 0);
    const executedExpense = periodMovements.filter(m => m.type === 'expense').reduce((s, m) => s + m.amount, 0);

    // PROJECTED: ALL cash_flow_entries scheduled for this period (regardless of is_executed)
    const periodEntries = filteredEntries.filter(e => 
      e.scheduled_date >= startStr && e.scheduled_date <= endStr
    );
    
    // Also include recurring instances (ALL, not just pending)
    const periodInstances = filteredInstances.filter(i => 
      i.due_date >= startStr && i.due_date <= endStr
    );

    // Projected = all scheduled entries + all recurring instances
    const projectedIncome = periodEntries
      .filter(e => e.type === 'income')
      .reduce((s, e) => s + e.amount, 0);
    
    const projectedExpense = periodEntries
      .filter(e => e.type === 'expense')
      .reduce((s, e) => s + e.amount, 0) +
      periodInstances.reduce((s, i) => s + i.expected_amount, 0);

    return { executedIncome, executedExpense, projectedIncome, projectedExpense };
  };

  // Calculate totals for the period
  const calculateTotals = () => {
    // Executed from bank movements
    const executedIncome = filteredMovements
      .filter(m => m.type === 'income')
      .reduce((sum, m) => sum + m.amount, 0);
    
    const executedExpense = filteredMovements
      .filter(m => m.type === 'expense')
      .reduce((sum, m) => sum + m.amount, 0);

    // Projected = ALL scheduled (entries + recurring instances)
    const projectedIncome = filteredEntries
      .filter(e => e.type === 'income')
      .reduce((sum, e) => sum + e.amount, 0);

    const projectedExpense = filteredEntries
      .filter(e => e.type === 'expense')
      .reduce((sum, e) => sum + e.amount, 0) +
      filteredInstances.reduce((sum, i) => sum + i.expected_amount, 0);

    // For balance calculation, only pending items affect future balance
    const pendingIncome = filteredEntries
      .filter(e => e.type === 'income' && !e.is_executed)
      .reduce((sum, e) => sum + e.amount, 0);

    const pendingExpense = filteredEntries
      .filter(e => e.type === 'expense' && !e.is_executed)
      .reduce((sum, e) => sum + e.amount, 0) +
      filteredInstances
        .filter(i => i.status === 'pending' || i.status === 'overdue')
        .reduce((sum, i) => sum + i.expected_amount, 0);

    return { executedIncome, executedExpense, projectedIncome, projectedExpense, pendingIncome, pendingExpense };
  };

  // Get category data for a specific period (executed only - from bank movements)
  const getPeriodCategoryData = (periodStart: Date, periodEnd: Date, type: 'income' | 'expense') => {
    const startStr = format(periodStart, 'yyyy-MM-dd');
    const endStr = format(periodEnd, 'yyyy-MM-dd');

    const periodMovements = filteredMovements.filter(m => 
      m.movement_date >= startStr && m.movement_date <= endStr &&
      m.type === type
    );

    const categoryTotals = new Map<string, number>();
    periodMovements.forEach(m => {
      const catName = m.category?.name || 'Sin categoría';
      categoryTotals.set(catName, (categoryTotals.get(catName) || 0) + m.amount);
    });

    return categoryTotals;
  };

  // Draw professional line chart - CLEAN, NO OVERFLOW
  const drawLineChart = (
    startX: number, 
    startY: number, 
    width: number, 
    height: number, 
    data: { label: string; projected: number; executed: number }[],
    title: string,
    colorProjected: [number, number, number],
    colorExecuted: [number, number, number]
  ) => {
    const chartMarginLeft = 45;
    const chartMarginRight = 15;
    const chartMarginTop = 20;
    const chartMarginBottom = 20;
    const chartWidth = width - chartMarginLeft - chartMarginRight;
    const chartHeight = height - chartMarginTop - chartMarginBottom;

    // Title
    doc.setFontSize(11);
    doc.setTextColor(...secondaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text(title, startX + width / 2, startY + 12, { align: 'center' });

    // Background
    doc.setFillColor(252, 252, 252);
    doc.setDrawColor(230, 230, 230);
    doc.setLineWidth(0.3);
    doc.roundedRect(startX + chartMarginLeft - 5, startY + chartMarginTop - 3, chartWidth + 10, chartHeight + 6, 2, 2, 'FD');

    const chartStartX = startX + chartMarginLeft;
    const chartStartY = startY + chartMarginTop;

    // Calculate max value for scaling
    const allValues = data.flatMap(d => [d.projected, d.executed]).filter(v => v > 0);
    let maxValue = allValues.length > 0 ? Math.max(...allValues) : 1000;
    
    // Round up to nice number
    const magnitude = Math.pow(10, Math.floor(Math.log10(maxValue || 1)));
    maxValue = Math.ceil(maxValue / magnitude) * magnitude * 1.15;
    if (maxValue === 0) maxValue = 1000;

    // Draw Y-axis labels and grid lines - 5 steps
    doc.setFont('helvetica', 'normal');
    const ySteps = 5;
    for (let i = 0; i <= ySteps; i++) {
      const y = chartStartY + (chartHeight * i / ySteps);
      const value = maxValue - (maxValue * i / ySteps);
      
      // Grid line
      doc.setDrawColor(240, 240, 240);
      doc.setLineWidth(0.2);
      doc.line(chartStartX, y, chartStartX + chartWidth, y);
      
      // Y-axis label
      doc.setFontSize(7);
      doc.setTextColor(130, 130, 130);
      doc.text(formatAxisValue(value), chartStartX - 6, y + 2, { align: 'right' });
    }

    // Collect points - CLAMP to chart area
    const pointSpacing = data.length > 1 ? chartWidth / (data.length - 1) : chartWidth / 2;
    
    const projectedPoints: { x: number; y: number; value: number }[] = [];
    const executedPoints: { x: number; y: number; value: number }[] = [];

    data.forEach((d, i) => {
      const x = data.length > 1 ? chartStartX + (i * pointSpacing) : chartStartX + chartWidth / 2;
      
      if (d.projected > 0) {
        const rawY = chartStartY + chartHeight - (d.projected / maxValue * chartHeight);
        const y = Math.max(chartStartY, Math.min(chartStartY + chartHeight, rawY));
        projectedPoints.push({ x, y, value: d.projected });
      }
      
      if (d.executed > 0) {
        const rawY = chartStartY + chartHeight - (d.executed / maxValue * chartHeight);
        const y = Math.max(chartStartY, Math.min(chartStartY + chartHeight, rawY));
        executedPoints.push({ x, y, value: d.executed });
      }
    });

    // Draw projected line (DASHED)
    if (projectedPoints.length > 0) {
      doc.setDrawColor(...colorProjected);
      doc.setLineWidth(0.6);
      
      if (projectedPoints.length > 1) {
        for (let i = 0; i < projectedPoints.length - 1; i++) {
          const dx = projectedPoints[i + 1].x - projectedPoints[i].x;
          const dy = projectedPoints[i + 1].y - projectedPoints[i].y;
          const totalLength = Math.sqrt(dx * dx + dy * dy);
          const dashLen = 4;
          const gapLen = 3;
          const segmentLen = dashLen + gapLen;
          const numSegments = Math.floor(totalLength / segmentLen);
          
          for (let s = 0; s < numSegments; s++) {
            const startRatio = (s * segmentLen) / totalLength;
            const endRatio = Math.min((s * segmentLen + dashLen) / totalLength, 1);
            doc.line(
              projectedPoints[i].x + dx * startRatio,
              projectedPoints[i].y + dy * startRatio,
              projectedPoints[i].x + dx * endRatio,
              projectedPoints[i].y + dy * endRatio
            );
          }
        }
      }
      
      // Hollow circles for projected - very small points
      projectedPoints.forEach((p) => {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(...colorProjected);
        doc.setLineWidth(0.5);
        doc.circle(p.x, p.y, 0.75, 'FD');
      });
    }

    // Draw executed line (SOLID)
    if (executedPoints.length > 0) {
      doc.setDrawColor(...colorExecuted);
      doc.setLineWidth(0.75);
      
      if (executedPoints.length > 1) {
        for (let i = 0; i < executedPoints.length - 1; i++) {
          doc.line(executedPoints[i].x, executedPoints[i].y, executedPoints[i + 1].x, executedPoints[i + 1].y);
        }
      }
      
      // Filled circles for executed - very small points
      executedPoints.forEach((p) => {
        doc.setFillColor(...colorExecuted);
        doc.circle(p.x, p.y, 0.75, 'F');
      });
    }

    // Draw x-axis labels
    doc.setFontSize(7);
    doc.setTextColor(130, 130, 130);
    doc.setFont('helvetica', 'normal');
    const maxLabels = Math.min(data.length, 12);
    const labelStep = Math.max(1, Math.ceil(data.length / maxLabels));
    data.forEach((d, i) => {
      if (i % labelStep === 0 || i === data.length - 1) {
        const x = data.length > 1 ? chartStartX + (i * pointSpacing) : chartStartX + chartWidth / 2;
        doc.text(d.label, x, chartStartY + chartHeight + 12, { align: 'center' });
      }
    });

    // Legend at bottom
    const legendY = startY + height - 5;
    const legendCenterX = startX + width / 2;
    doc.setFontSize(7);
    
    // Projected legend
    doc.setDrawColor(...colorProjected);
    doc.setLineWidth(0.8);
    doc.line(legendCenterX - 80, legendY, legendCenterX - 68, legendY);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...colorProjected);
    doc.circle(legendCenterX - 74, legendY, 0.75, 'FD');
    doc.setTextColor(80, 80, 80);
    doc.text('Proyectado', legendCenterX - 64, legendY + 2);
    
    // Executed legend
    doc.setDrawColor(...colorExecuted);
    doc.setLineWidth(1);
    doc.line(legendCenterX + 15, legendY, legendCenterX + 27, legendY);
    doc.setFillColor(...colorExecuted);
    doc.circle(legendCenterX + 21, legendY, 0.75, 'F');
    doc.setTextColor(80, 80, 80);
    doc.text('Realizado', legendCenterX + 31, legendY + 2);
  };

  // Draw stacked bar chart - CLEAN, NO OVERFLOW
  const drawStackedBarChart = (
    startX: number,
    startY: number,
    width: number,
    height: number,
    periodData: Map<string, Map<string, number>>,
    periodLabels: string[],
    title: string
  ) => {
    const chartMarginLeft = 45;
    const chartMarginRight = 15;
    const chartMarginTop = 20;
    const chartMarginBottom = 30;
    const chartWidth = width - chartMarginLeft - chartMarginRight;
    const chartHeight = height - chartMarginTop - chartMarginBottom;

    // Title
    doc.setFontSize(11);
    doc.setTextColor(...secondaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text(title, startX + width / 2, startY + 12, { align: 'center' });

    // Background
    doc.setFillColor(252, 252, 252);
    doc.setDrawColor(230, 230, 230);
    doc.setLineWidth(0.3);
    doc.roundedRect(startX + chartMarginLeft - 5, startY + chartMarginTop - 3, chartWidth + 10, chartHeight + 6, 2, 2, 'FD');

    const chartStartX = startX + chartMarginLeft;
    const chartStartY = startY + chartMarginTop;

    // Get all unique categories
    const allCategories = new Set<string>();
    periodData.forEach(cats => cats.forEach((_, cat) => allCategories.add(cat)));
    const categories = Array.from(allCategories);

    if (categories.length === 0) {
      doc.setFontSize(10);
      doc.setTextColor(...grayColor);
      doc.text('Sin datos para este período', startX + width / 2, startY + height / 2, { align: 'center' });
      return;
    }

    // Generate distinct colors for categories
    const categoryColors: [number, number, number][] = categories.map((_, i) => {
      const hues = [0, 210, 120, 45, 280, 180, 330, 60, 30, 150];
      const hue = hues[i % hues.length];
      const saturation = 0.65;
      const lightness = 0.5;
      const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
      const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
      const m = lightness - c / 2;
      let r = 0, g = 0, b = 0;
      if (hue < 60) { r = c; g = x; b = 0; }
      else if (hue < 120) { r = x; g = c; b = 0; }
      else if (hue < 180) { r = 0; g = c; b = x; }
      else if (hue < 240) { r = 0; g = x; b = c; }
      else if (hue < 300) { r = x; g = 0; b = c; }
      else { r = c; g = 0; b = x; }
      return [
        Math.round((r + m) * 255),
        Math.round((g + m) * 255),
        Math.round((b + m) * 255)
      ] as [number, number, number];
    });

    // Calculate totals per period
    const periodTotals = periodLabels.map(label => {
      const cats = periodData.get(label) || new Map();
      let total = 0;
      cats.forEach(v => total += v);
      return total;
    });
    
    // Round max to nice number
    let maxTotal = periodTotals.length > 0 ? Math.max(...periodTotals) : 1000;
    if (maxTotal > 0) {
      const magnitude = Math.pow(10, Math.floor(Math.log10(maxTotal || 1)));
      maxTotal = Math.ceil(maxTotal / magnitude) * magnitude * 1.15;
    } else {
      maxTotal = 1000;
    }

    // Draw Y-axis labels and grid lines - 5 steps
    doc.setFont('helvetica', 'normal');
    const ySteps = 5;
    for (let i = 0; i <= ySteps; i++) {
      const y = chartStartY + (chartHeight * i / ySteps);
      const value = maxTotal - (maxTotal * i / ySteps);
      
      // Grid line
      doc.setDrawColor(240, 240, 240);
      doc.setLineWidth(0.2);
      doc.line(chartStartX, y, chartStartX + chartWidth, y);
      
      // Y-axis label
      doc.setFontSize(7);
      doc.setTextColor(130, 130, 130);
      if (value >= 0) {
        doc.text(formatAxisValue(value), chartStartX - 6, y + 2, { align: 'right' });
      }
    }

    // Draw bars - CLAMP to chart area
    const barWidth = Math.min(chartWidth / periodLabels.length * 0.6, 30);
    const barSpacing = chartWidth / periodLabels.length;

    periodLabels.forEach((label, periodIdx) => {
      const cats = periodData.get(label) || new Map();
      const x = chartStartX + (periodIdx * barSpacing) + (barSpacing - barWidth) / 2;
      
      let currentY = chartStartY + chartHeight;
      const total = periodTotals[periodIdx];
      
      categories.forEach((cat, catIdx) => {
        const value = cats.get(cat) || 0;
        if (value > 0 && maxTotal > 0) {
          const barHeight = Math.min((value / maxTotal) * chartHeight, chartHeight);
          
          // Clamp bar to not exceed chart area
          const clampedY = Math.max(chartStartY, currentY - barHeight);
          const actualHeight = currentY - clampedY;
          
          if (actualHeight > 0) {
            doc.setFillColor(...categoryColors[catIdx]);
            doc.rect(x, clampedY, barWidth, actualHeight, 'F');
            
            // Show percentage if bar is tall enough
            const percentage = total > 0 ? (value / total * 100) : 0;
            if (actualHeight > 12) {
              doc.setFontSize(6);
              doc.setTextColor(255, 255, 255);
              doc.setFont('helvetica', 'bold');
              doc.text(`${percentage.toFixed(0)}%`, x + barWidth / 2, clampedY + actualHeight / 2 + 2, { align: 'center' });
            }
          }
          
          currentY = clampedY;
        }
      });
    });

    // X-axis labels
    doc.setFontSize(7);
    doc.setTextColor(130, 130, 130);
    doc.setFont('helvetica', 'normal');
    const maxLabels = Math.min(periodLabels.length, 12);
    const labelStep = Math.max(1, Math.ceil(periodLabels.length / maxLabels));
    periodLabels.forEach((label, i) => {
      if (i % labelStep === 0 || i === periodLabels.length - 1) {
        const x = chartStartX + (i * barSpacing) + barSpacing / 2;
        doc.text(label, x, chartStartY + chartHeight + 12, { align: 'center' });
      }
    });

    // Compact legend at the bottom
    const legendY = startY + height - 5;
    const legendItemWidth = Math.min((width - 20) / Math.max(categories.length, 1), 50);
    const totalLegendWidth = categories.length * legendItemWidth;
    const legendStartX = startX + (width - totalLegendWidth) / 2;
    
    doc.setFontSize(6);
    categories.forEach((cat, i) => {
      const x = legendStartX + (i * legendItemWidth);
      
      doc.setFillColor(...categoryColors[i]);
      doc.rect(x, legendY - 2, 5, 5, 'F');
      doc.setTextColor(80, 80, 80);
      const displayName = cat.length > 12 ? cat.substring(0, 11) + '…' : cat;
      doc.text(displayName, x + 7, legendY + 2);
    });
  };

  // ==================== START GENERATING PDF ====================
  
  // PAGE 1: Header + Executive Summary
  yPosition = addHeader();

  const totals = calculateTotals();
  const periods = generatePeriods();

  // === SECTION 1: Executive Summary ===
  doc.setFontSize(12);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('RESUMEN DEL PERÍODO', margin, yPosition);
  yPosition += 8;

  // Summary boxes
  const boxWidth = (pageWidth - margin * 2 - 15) / 4;
  const boxHeight = 28;

  // Current Balance
  doc.setFillColor(245, 247, 250);
  doc.roundedRect(margin, yPosition, boxWidth, boxHeight, 2, 2, 'F');
  doc.setFontSize(8);
  doc.setTextColor(...grayColor);
  doc.text('Saldo Actual', margin + 5, yPosition + 8);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...secondaryColor);
  doc.text(formatCurrency(currentBalance), margin + 5, yPosition + 20);

  // Total Income (executed)
  doc.setFillColor(240, 255, 240);
  doc.roundedRect(margin + boxWidth + 5, yPosition, boxWidth, boxHeight, 2, 2, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text('Ingresos Reales', margin + boxWidth + 10, yPosition + 8);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...incomeGreenDark);
  doc.text(formatCurrency(totals.executedIncome), margin + boxWidth + 10, yPosition + 20);

  // Total Expense (executed)
  doc.setFillColor(255, 240, 240);
  doc.roundedRect(margin + (boxWidth + 5) * 2, yPosition, boxWidth, boxHeight, 2, 2, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text('Egresos Reales', margin + (boxWidth + 5) * 2 + 5, yPosition + 8);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...expenseRedDark);
  doc.text(formatCurrency(totals.executedExpense), margin + (boxWidth + 5) * 2 + 5, yPosition + 20);

  // Projected Balance (using only pending items)
  const projectedBalance = currentBalance + totals.pendingIncome - totals.pendingExpense;
  doc.setFillColor(...primaryColor);
  doc.roundedRect(margin + (boxWidth + 5) * 3, yPosition, boxWidth, boxHeight, 2, 2, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...secondaryColor);
  doc.text('Saldo Proyectado', margin + (boxWidth + 5) * 3 + 5, yPosition + 8);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(formatCurrency(projectedBalance), margin + (boxWidth + 5) * 3 + 5, yPosition + 20);

  yPosition += boxHeight + 10;

  // === Daily Balance Chart ===
  // Draw simple line chart for daily balance
  const drawBalanceChart = (
    startX: number, 
    startY: number, 
    width: number, 
    height: number
  ) => {
    const chartMarginLeft = 45;
    const chartMarginRight = 15;
    const chartMarginTop = 18;
    const chartMarginBottom = 18;
    const chartWidth = width - chartMarginLeft - chartMarginRight;
    const chartHeight = height - chartMarginTop - chartMarginBottom;

    // Title
    doc.setFontSize(10);
    doc.setTextColor(...secondaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text('Saldo Diario del Período', startX + width / 2, startY + 10, { align: 'center' });

    // Background
    doc.setFillColor(252, 252, 252);
    doc.setDrawColor(230, 230, 230);
    doc.setLineWidth(0.3);
    doc.roundedRect(startX + chartMarginLeft - 5, startY + chartMarginTop - 3, chartWidth + 10, chartHeight + 6, 2, 2, 'FD');

    const chartStartX = startX + chartMarginLeft;
    const chartStartY = startY + chartMarginTop;

    // Calculate daily balances
    const dailyPeriods = eachDayOfInterval({ start, end });
    const dailyBalances: { date: Date; balance: number }[] = [];
    let runningBalance = currentBalance;
    
    // Sort movements by date
    const sortedMovements = [...filteredMovements].sort((a, b) => 
      a.movement_date.localeCompare(b.movement_date)
    );
    
    // Calculate balance for each day based on movements
    dailyPeriods.forEach(day => {
      const dayStr = format(day, 'yyyy-MM-dd');
      const dayMovements = sortedMovements.filter(m => m.movement_date === dayStr);
      
      dayMovements.forEach(m => {
        if (m.type === 'income') {
          runningBalance += m.amount;
        } else if (m.type === 'expense') {
          runningBalance -= m.amount;
        }
      });
      
      dailyBalances.push({ date: day, balance: runningBalance });
    });

    // If no data, show placeholder
    if (dailyBalances.length === 0) {
      doc.setFontSize(9);
      doc.setTextColor(...grayColor);
      doc.text('Sin datos de balance para el período', startX + width / 2, startY + height / 2, { align: 'center' });
      return;
    }

    // Calculate min/max for scaling
    const allBalances = dailyBalances.map(d => d.balance);
    let maxBalance = Math.max(...allBalances);
    let minBalance = Math.min(...allBalances);
    
    // Add padding
    const range = maxBalance - minBalance || 1000;
    maxBalance = maxBalance + range * 0.1;
    minBalance = Math.max(0, minBalance - range * 0.1);
    const adjustedRange = maxBalance - minBalance;

    // Draw Y-axis labels and grid lines
    doc.setFont('helvetica', 'normal');
    const ySteps = 4;
    for (let i = 0; i <= ySteps; i++) {
      const y = chartStartY + (chartHeight * i / ySteps);
      const value = maxBalance - (adjustedRange * i / ySteps);
      
      doc.setDrawColor(240, 240, 240);
      doc.setLineWidth(0.2);
      doc.line(chartStartX, y, chartStartX + chartWidth, y);
      
      doc.setFontSize(6);
      doc.setTextColor(130, 130, 130);
      doc.text(formatAxisValue(value), chartStartX - 5, y + 2, { align: 'right' });
    }

    // Draw line and points
    const pointSpacing = dailyBalances.length > 1 ? chartWidth / (dailyBalances.length - 1) : chartWidth / 2;
    const points: { x: number; y: number; balance: number }[] = [];

    dailyBalances.forEach((d, i) => {
      const x = dailyBalances.length > 1 ? chartStartX + (i * pointSpacing) : chartStartX + chartWidth / 2;
      const normalizedBalance = (d.balance - minBalance) / adjustedRange;
      const y = chartStartY + chartHeight - (normalizedBalance * chartHeight);
      points.push({ x, y: Math.max(chartStartY, Math.min(chartStartY + chartHeight, y)), balance: d.balance });
    });

    // Draw line
    if (points.length > 1) {
      doc.setDrawColor(...secondaryColor);
      doc.setLineWidth(0.6);
      for (let i = 0; i < points.length - 1; i++) {
        doc.line(points[i].x, points[i].y, points[i + 1].x, points[i + 1].y);
      }
    }

    // Draw points - very small
    points.forEach((p) => {
      doc.setFillColor(...primaryColor);
      doc.setDrawColor(...secondaryColor);
      doc.setLineWidth(0.3);
      doc.circle(p.x, p.y, 0.75, 'FD');
    });

    // X-axis labels
    doc.setFontSize(6);
    doc.setTextColor(130, 130, 130);
    const maxLabels = Math.min(dailyBalances.length, 10);
    const labelStep = Math.max(1, Math.ceil(dailyBalances.length / maxLabels));
    dailyBalances.forEach((d, i) => {
      if (i % labelStep === 0 || i === dailyBalances.length - 1) {
        const x = dailyBalances.length > 1 ? chartStartX + (i * pointSpacing) : chartStartX + chartWidth / 2;
        doc.text(format(d.date, 'dd/MM', { locale: es }), x, chartStartY + chartHeight + 10, { align: 'center' });
      }
    });
  };

  // Draw balance chart
  const balanceChartHeight = 65;
  drawBalanceChart(margin, yPosition, pageWidth - margin * 2, balanceChartHeight);
  yPosition += balanceChartHeight + 8;

  // === Real Income vs Other Income Analysis (moved to page 1) ===
  let realIncome = 0;
  let otherIncome = 0;

  filteredMovements
    .filter(m => m.type === 'income')
    .forEach(m => {
      const catName = (m.category?.name || '').toLowerCase().trim();
      const isRealIncome = REAL_INCOME_CATEGORIES.some(rc => catName === rc);
      if (isRealIncome) {
        realIncome += m.amount;
      } else {
        otherIncome += m.amount;
      }
    });

  const otherIncomePercentage = realIncome > 0 ? (otherIncome / realIncome) * 100 : (otherIncome > 0 ? 100 : 0);
  const hasAlert = otherIncomePercentage > 20;

  // Income source analysis box (compact for page 1)
  doc.setFillColor(hasAlert ? 255 : 245, hasAlert ? 245 : 247, hasAlert ? 245 : 250);
  doc.roundedRect(margin, yPosition, pageWidth - margin * 2, 32, 2, 2, 'F');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...secondaryColor);
  doc.text('ANÁLISIS DE FUENTES DE INGRESO', margin + 5, yPosition + 8);

  // Data in compact layout
  const col1X = margin + 10;
  const col2X = margin + 90;
  
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text('Ingresos Reales (Pago de Cliente):', col1X, yPosition + 18);
  doc.setTextColor(...incomeGreenDark);
  doc.setFont('helvetica', 'bold');
  doc.text(formatCurrency(realIncome), col1X, yPosition + 26);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text('Otros Ingresos:', col2X, yPosition + 18);
  if (hasAlert) {
    doc.setTextColor(...expenseRedDark);
  } else {
    doc.setTextColor(...secondaryColor);
  }
  doc.setFont('helvetica', 'bold');
  doc.text(`${formatCurrency(otherIncome)} (${otherIncomePercentage.toFixed(1)}%)`, col2X, yPosition + 26);

  // Alert badge (positioned to not overlap)
  if (hasAlert) {
    const alertX = pageWidth - margin - 50;
    doc.setFillColor(...expenseRedDark);
    doc.roundedRect(alertX, yPosition + 5, 45, 22, 2, 2, 'F');
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text('ALERTA', alertX + 22.5, yPosition + 13, { align: 'center' });
    doc.setFontSize(6);
    doc.setFont('helvetica', 'normal');
    doc.text('Alta dependencia', alertX + 22.5, yPosition + 19, { align: 'center' });
    doc.text('financiamientos (>20%)', alertX + 22.5, yPosition + 24, { align: 'center' });
  }

  yPosition += 38;

  // === Category Breakdown Tables (Income + Expense side by side) ===
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...secondaryColor);
  doc.text('DETALLE POR CATEGORÍA (REALIZADOS)', margin, yPosition);
  yPosition += 5;

  // Calculate category totals from bank movements
  const incomeCategoryTotals = new Map<string, number>();
  const expenseCategoryTotals = new Map<string, number>();
  
  filteredMovements.forEach(m => {
    const catName = m.category?.name || 'Sin categoría';
    if (m.type === 'income') {
      incomeCategoryTotals.set(catName, (incomeCategoryTotals.get(catName) || 0) + m.amount);
    } else if (m.type === 'expense') {
      expenseCategoryTotals.set(catName, (expenseCategoryTotals.get(catName) || 0) + m.amount);
    }
  });

  const totalIncomeForCategories = Array.from(incomeCategoryTotals.values()).reduce((a, b) => a + b, 0);
  const totalExpenseForCategories = Array.from(expenseCategoryTotals.values()).reduce((a, b) => a + b, 0);

  // Sort by amount descending
  const sortedIncomeCategories = Array.from(incomeCategoryTotals.entries()).sort((a, b) => b[1] - a[1]);
  const sortedExpenseCategories = Array.from(expenseCategoryTotals.entries()).sort((a, b) => b[1] - a[1]);

  const tableWidth = (pageWidth - margin * 2 - 10) / 2;
  
  // Income category table (left side)
  autoTable(doc, {
    startY: yPosition,
    head: [[{ content: 'Categoría de Ingreso', colSpan: 1 }, 'Monto', '% del Total']],
    body: sortedIncomeCategories.length > 0 
      ? sortedIncomeCategories.slice(0, 5).map(([cat, amount]) => [
          cat.length > 20 ? cat.substring(0, 20) + '...' : cat,
          formatCurrency(amount),
          totalIncomeForCategories > 0 ? `${((amount / totalIncomeForCategories) * 100).toFixed(1)}%` : '0%'
        ])
      : [['Sin datos', '-', '-']],
    margin: { left: margin, right: pageWidth - margin - tableWidth },
    tableWidth: tableWidth,
    styles: { fontSize: 7, cellPadding: 2 },
    headStyles: { fillColor: incomeGreenDark, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 250, 245] },
  });

  // Expense category table (right side)
  autoTable(doc, {
    startY: yPosition,
    head: [[{ content: 'Categoría de Egreso', colSpan: 1 }, 'Monto', '% del Total']],
    body: sortedExpenseCategories.length > 0 
      ? sortedExpenseCategories.slice(0, 5).map(([cat, amount]) => [
          cat.length > 20 ? cat.substring(0, 20) + '...' : cat,
          formatCurrency(amount),
          totalExpenseForCategories > 0 ? `${((amount / totalExpenseForCategories) * 100).toFixed(1)}%` : '0%'
        ])
      : [['Sin datos', '-', '-']],
    margin: { left: margin + tableWidth + 10, right: margin },
    tableWidth: tableWidth,
    styles: { fontSize: 7, cellPadding: 2 },
    headStyles: { fillColor: expenseRedDark, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [255, 245, 245] },
  });

  // ==================== PAGE 2: TENDENCIA (both line charts) ====================
  doc.addPage();
  yPosition = addHeader();

  doc.setFontSize(12);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('TENDENCIA: PROYECTADO VS REALIZADO', margin, yPosition);
  yPosition += 5;

  // Prepare data for line charts
  const lineChartData = periods.map(p => {
    const data = getPeriodData(p.startDate, p.endDate);
    return {
      label: p.shortLabel,
      projectedIncome: data.projectedIncome,
      executedIncome: data.executedIncome,
      projectedExpense: data.projectedExpense,
      executedExpense: data.executedExpense,
    };
  });

  const fullChartWidth = pageWidth - margin * 2;
  const lineChartHeight = 85; // Good height for line charts

  // Income line chart (GREEN tones)
  drawLineChart(
    margin,
    yPosition,
    fullChartWidth,
    lineChartHeight,
    lineChartData.map(d => ({ label: d.label, projected: d.projectedIncome, executed: d.executedIncome })),
    'Ingresos',
    incomeGreenLight,
    incomeGreenDark
  );

  yPosition += lineChartHeight + 10;

  // Expense line chart (RED tones)
  drawLineChart(
    margin,
    yPosition,
    fullChartWidth,
    lineChartHeight,
    lineChartData.map(d => ({ label: d.label, projected: d.projectedExpense, executed: d.executedExpense })),
    'Egresos',
    expenseRedLight,
    expenseRedDark
  );

  // ==================== PAGE 3: ANÁLISIS POR CATEGORÍA (both bar charts) ====================
  doc.addPage();
  yPosition = addHeader();

  doc.setFontSize(12);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('ANÁLISIS POR CATEGORÍA (REALIZADOS)', margin, yPosition);
  yPosition += 5;

  // Prepare category data per period from bank movements
  const incomeCategoryData = new Map<string, Map<string, number>>();
  const expenseCategoryData = new Map<string, Map<string, number>>();
  const periodLabels = periods.map(p => p.shortLabel);

  periods.forEach((p, idx) => {
    const incomeData = getPeriodCategoryData(p.startDate, p.endDate, 'income');
    const expenseData = getPeriodCategoryData(p.startDate, p.endDate, 'expense');
    incomeCategoryData.set(periodLabels[idx], incomeData);
    expenseCategoryData.set(periodLabels[idx], expenseData);
  });

  const stackedChartHeight = 85; // Good height for bar charts

  // Income stacked bar chart
  drawStackedBarChart(
    margin,
    yPosition,
    fullChartWidth,
    stackedChartHeight,
    incomeCategoryData,
    periodLabels,
    'Ingresos por Categoría'
  );

  yPosition += stackedChartHeight + 10;

  // Expense stacked bar chart
  drawStackedBarChart(
    margin,
    yPosition,
    fullChartWidth,
    stackedChartHeight,
    expenseCategoryData,
    periodLabels,
    'Egresos por Categoría'
  );

  // ==================== PAGE 4: Deviation table and category details ====================
  doc.addPage();
  yPosition = addHeader();

  // === DEVIATION TABLE PER PERIOD ===
  doc.setFontSize(11);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('DESVIACIÓN POR PERÍODO', margin, yPosition);
  yPosition += 5;

  // Build deviation table data
  const deviationTableData = lineChartData.map((d, idx) => {
    const incDev = d.projectedIncome > 0 
      ? ((d.executedIncome - d.projectedIncome) / d.projectedIncome * 100) 
      : (d.executedIncome > 0 ? 100 : 0);
    const expDev = d.projectedExpense > 0 
      ? ((d.executedExpense - d.projectedExpense) / d.projectedExpense * 100) 
      : (d.executedExpense > 0 ? 100 : 0);
    
    return [
      periods[idx].label,
      formatCurrency(d.projectedIncome),
      formatCurrency(d.executedIncome),
      `${incDev >= 0 ? '+' : ''}${incDev.toFixed(1)}%`,
      formatCurrency(d.projectedExpense),
      formatCurrency(d.executedExpense),
      `${expDev >= 0 ? '+' : ''}${expDev.toFixed(1)}%`,
    ];
  });

  // Calculate totals for footer row
  const totalProjIncome = lineChartData.reduce((sum, d) => sum + d.projectedIncome, 0);
  const totalExecIncome = lineChartData.reduce((sum, d) => sum + d.executedIncome, 0);
  const totalProjExpense = lineChartData.reduce((sum, d) => sum + d.projectedExpense, 0);
  const totalExecExpense = lineChartData.reduce((sum, d) => sum + d.executedExpense, 0);
  
  const totalIncDev = totalProjIncome > 0 
    ? ((totalExecIncome - totalProjIncome) / totalProjIncome * 100) 
    : (totalExecIncome > 0 ? 100 : 0);
  const totalExpDev = totalProjExpense > 0 
    ? ((totalExecExpense - totalProjExpense) / totalProjExpense * 100) 
    : (totalExecExpense > 0 ? 100 : 0);

  // Add totals row
  deviationTableData.push([
    'TOTAL',
    formatCurrency(totalProjIncome),
    formatCurrency(totalExecIncome),
    `${totalIncDev >= 0 ? '+' : ''}${totalIncDev.toFixed(1)}%`,
    formatCurrency(totalProjExpense),
    formatCurrency(totalExecExpense),
    `${totalExpDev >= 0 ? '+' : ''}${totalExpDev.toFixed(1)}%`,
  ]);

  autoTable(doc, {
    startY: yPosition,
    head: [[
      'Período',
      'Ing. Proy.',
      'Ing. Real',
      'Desv. %',
      'Egr. Proy.',
      'Egr. Real',
      'Desv. %'
    ]],
    body: deviationTableData,
    margin: { left: margin, right: margin },
    styles: { fontSize: 7, cellPadding: 2 },
    headStyles: { fillColor: secondaryColor, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7 },
    columnStyles: { 
      0: { cellWidth: 25 },
      1: { halign: 'right', cellWidth: 25 },
      2: { halign: 'right', cellWidth: 25 },
      3: { halign: 'right', cellWidth: 20 },
      4: { halign: 'right', cellWidth: 25 },
      5: { halign: 'right', cellWidth: 25 },
      6: { halign: 'right', cellWidth: 20 },
    },
    didParseCell: (data) => {
      // Style totals row
      if (data.section === 'body' && data.row.index === deviationTableData.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [245, 245, 245];
      }
      
      // Color deviation cells
      if (data.section === 'body') {
        const text = String(data.cell.text[0] || '');
        // Income deviation (column 3) - positive is good (green)
        if (data.column.index === 3) {
          if (text.startsWith('+')) {
            data.cell.styles.textColor = incomeGreenDark;
          } else if (text.startsWith('-')) {
            data.cell.styles.textColor = expenseRedDark;
          }
        }
        // Expense deviation (column 6) - negative is good (green)
        if (data.column.index === 6) {
          if (text.startsWith('-')) {
            data.cell.styles.textColor = incomeGreenDark;
          } else if (text.startsWith('+')) {
            data.cell.styles.textColor = expenseRedDark;
          }
        }
      }
    },
  });

  yPosition = (doc as any).lastAutoTable.finalY + 15;

  // Category summary tables
  doc.setFontSize(11);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('Detalle por Categoría (Realizados)', margin, yPosition);
  yPosition += 8;

  // Calculate executed totals by category from bank movements
  const executedIncomeByCategory = new Map<string, number>();
  const executedExpenseByCategory = new Map<string, number>();

  filteredMovements.filter(m => m.type === 'income').forEach(m => {
    const cat = m.category?.name || 'Sin categoría';
    executedIncomeByCategory.set(cat, (executedIncomeByCategory.get(cat) || 0) + m.amount);
  });

  filteredMovements.filter(m => m.type === 'expense').forEach(m => {
    const cat = m.category?.name || 'Sin categoría';
    executedExpenseByCategory.set(cat, (executedExpenseByCategory.get(cat) || 0) + m.amount);
  });

  // Income table
  if (executedIncomeByCategory.size > 0) {
    const incomeData = Array.from(executedIncomeByCategory.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([cat, amount]) => [
        cat,
        formatCurrency(amount),
        totals.executedIncome > 0 ? `${((amount / totals.executedIncome) * 100).toFixed(1)}%` : '0%'
      ]);

    autoTable(doc, {
      startY: yPosition,
      head: [['Categoría de Ingreso', 'Monto', '% del Total']],
      body: incomeData,
      margin: { left: margin, right: pageWidth / 2 + 5 },
      tableWidth: (pageWidth - margin * 2 - 10) / 2,
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: incomeGreenDark, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
    });
  }

  // Expense table (on the right)
  if (executedExpenseByCategory.size > 0) {
    const expenseData = Array.from(executedExpenseByCategory.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([cat, amount]) => [
        cat,
        formatCurrency(amount),
        totals.executedExpense > 0 ? `${((amount / totals.executedExpense) * 100).toFixed(1)}%` : '0%'
      ]);

    autoTable(doc, {
      startY: yPosition,
      head: [['Categoría de Egreso', 'Monto', '% del Total']],
      body: expenseData,
      margin: { left: pageWidth / 2 + 5, right: margin },
      tableWidth: (pageWidth - margin * 2 - 10) / 2,
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: expenseRedDark, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
    });
  }

  // Add footers to all pages
  const totalPages = doc.internal.pages.length - 1;
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    addFooter(i, totalPages);
  }

  // Save the PDF
  const fileName = `Reporte_Flujo_Efectivo_${startDate}_${endDate}_${currency}.pdf`;
  doc.save(fileName);
  
  return fileName;
};
