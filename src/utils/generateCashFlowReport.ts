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

export const generateCashFlowReport = async (
  startDate: string,
  endDate: string,
  entries: CashFlowEntry[],
  recurringInstances: RecurringInstance[],
  currency: 'MXN' | 'USD',
  currentBalance: number,
  logoBase64?: string,
  forceGranularity?: ReportGranularity,
  bankMovements?: BankMovement[]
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
  const lightGray: [number, number, number] = [248, 249, 250];
  
  // Green tones for income
  const incomeGreenDark: [number, number, number] = [34, 139, 34]; // Forest green - Real
  const incomeGreenLight: [number, number, number] = [144, 238, 144]; // Light green - Proyectado
  
  // Red tones for expenses
  const expenseRedDark: [number, number, number] = [178, 34, 34]; // Fire brick - Real
  const expenseRedLight: [number, number, number] = [255, 127, 127]; // Light coral - Proyectado

  const start = new Date(startDate + 'T12:00:00');
  const end = new Date(endDate + 'T12:00:00');
  const granularity = forceGranularity || determineGranularity(start, end);

  // Format currency helper
  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: currency === 'USD' ? 'USD' : 'MXN',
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

  // Filter data by currency AND date range (period only)
  const filteredEntries = entries.filter(e => 
    e.account?.currency === currency &&
    e.scheduled_date >= startDate &&
    e.scheduled_date <= endDate
  );
  const filteredInstances = recurringInstances.filter(i => 
    i.recurring_charge?.currency === currency &&
    i.due_date >= startDate &&
    i.due_date <= endDate
  );
  
  // Filter bank movements by currency and date range
  const filteredMovements = (bankMovements || []).filter(m =>
    m.account?.currency === currency &&
    m.movement_date >= startDate &&
    m.movement_date <= endDate
  );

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
    doc.text(`${format(start, 'dd/MM/yyyy')} - ${format(end, 'dd/MM/yyyy')} (${currency})`, pageWidth - margin, 26, { align: 'right' });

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

  // Calculate totals for the period only - using bank movements for executed
  const calculateTotals = () => {
    // Executed from bank movements
    const executedIncome = filteredMovements
      .filter(m => m.type === 'income')
      .reduce((sum, m) => sum + m.amount, 0);
    
    const executedExpense = filteredMovements
      .filter(m => m.type === 'expense')
      .reduce((sum, m) => sum + m.amount, 0);

    // Projected from cash flow entries (not executed)
    const projectedIncome = filteredEntries
      .filter(e => e.type === 'income' && !e.is_executed)
      .reduce((sum, e) => sum + e.amount, 0);

    const projectedExpense = filteredEntries
      .filter(e => e.type === 'expense' && !e.is_executed)
      .reduce((sum, e) => sum + e.amount, 0) +
      filteredInstances
        .filter(i => i.status === 'pending' || i.status === 'overdue')
        .reduce((sum, i) => sum + i.expected_amount, 0);

    return { executedIncome, executedExpense, projectedIncome, projectedExpense };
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

  // Get data for a specific period - using bank movements for executed
  const getPeriodData = (periodStart: Date, periodEnd: Date) => {
    const startStr = format(periodStart, 'yyyy-MM-dd');
    const endStr = format(periodEnd, 'yyyy-MM-dd');

    // Executed from bank movements
    const periodMovements = filteredMovements.filter(m => 
      m.movement_date >= startStr && m.movement_date <= endStr
    );
    
    const executedIncome = periodMovements.filter(m => m.type === 'income').reduce((s, m) => s + m.amount, 0);
    const executedExpense = periodMovements.filter(m => m.type === 'expense').reduce((s, m) => s + m.amount, 0);

    // Projected from entries
    const periodEntries = filteredEntries.filter(e => 
      e.scheduled_date >= startStr && e.scheduled_date <= endStr
    );
    const periodInstances = filteredInstances.filter(i => 
      i.due_date >= startStr && i.due_date <= endStr
    );

    const projectedIncome = periodEntries.filter(e => e.type === 'income' && !e.is_executed).reduce((s, e) => s + e.amount, 0);
    const projectedExpense = periodEntries.filter(e => e.type === 'expense' && !e.is_executed).reduce((s, e) => s + e.amount, 0) +
      periodInstances.filter(i => i.status === 'pending' || i.status === 'overdue').reduce((s, i) => s + i.expected_amount, 0);

    return { executedIncome, executedExpense, projectedIncome, projectedExpense };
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

  // Draw professional line chart - FULL WIDTH with Y-axis labels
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
    const chartMarginLeft = 45; // Space for Y-axis labels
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
    doc.setFillColor(...lightGray);
    doc.roundedRect(startX, startY + 16, width, height - 16, 3, 3, 'F');

    const chartStartX = startX + chartMarginLeft;
    const chartStartY = startY + chartMarginTop + 4;

    // Calculate max value for scaling
    const allValues = data.flatMap(d => [d.projected, d.executed]).filter(v => v > 0);
    const maxValue = allValues.length > 0 ? Math.max(...allValues) * 1.1 : 1000;

    // Draw Y-axis labels and grid lines
    doc.setFontSize(7);
    doc.setTextColor(...grayColor);
    const ySteps = 5;
    for (let i = 0; i <= ySteps; i++) {
      const y = chartStartY + (chartHeight * i / ySteps);
      const value = maxValue - (maxValue * i / ySteps);
      
      // Grid line
      doc.setDrawColor(220, 220, 220);
      doc.setLineWidth(0.2);
      doc.line(chartStartX, y, chartStartX + chartWidth, y);
      
      // Y-axis label
      doc.text(formatAxisValue(value), startX + chartMarginLeft - 5, y + 1, { align: 'right' });
    }

    // Draw data points and lines
    const pointSpacing = data.length > 1 ? chartWidth / (data.length - 1) : chartWidth / 2;
    
    const projectedPoints: { x: number; y: number; value: number }[] = [];
    const executedPoints: { x: number; y: number; value: number }[] = [];

    data.forEach((d, i) => {
      const x = data.length > 1 ? chartStartX + (i * pointSpacing) : chartStartX + chartWidth / 2;
      
      if (d.projected > 0) {
        const y = chartStartY + chartHeight - (d.projected / maxValue * chartHeight);
        projectedPoints.push({ x, y: Math.max(chartStartY, Math.min(chartStartY + chartHeight, y)), value: d.projected });
      }
      
      if (d.executed > 0) {
        const y = chartStartY + chartHeight - (d.executed / maxValue * chartHeight);
        executedPoints.push({ x, y: Math.max(chartStartY, Math.min(chartStartY + chartHeight, y)), value: d.executed });
      }
    });

    // Draw projected line (DASHED)
    if (projectedPoints.length > 0) {
      doc.setDrawColor(...colorProjected);
      doc.setLineWidth(1.5);
      
      if (projectedPoints.length > 1) {
        for (let i = 0; i < projectedPoints.length - 1; i++) {
          const dx = projectedPoints[i + 1].x - projectedPoints[i].x;
          const dy = projectedPoints[i + 1].y - projectedPoints[i].y;
          const dashLength = 4;
          const gapLength = 3;
          const totalLength = Math.sqrt(dx * dx + dy * dy);
          const steps = Math.floor(totalLength / (dashLength + gapLength));
          
          for (let s = 0; s < steps; s++) {
            const startRatio = (s * (dashLength + gapLength)) / totalLength;
            const endRatio = Math.min(((s * (dashLength + gapLength)) + dashLength) / totalLength, 1);
            doc.line(
              projectedPoints[i].x + dx * startRatio,
              projectedPoints[i].y + dy * startRatio,
              projectedPoints[i].x + dx * endRatio,
              projectedPoints[i].y + dy * endRatio
            );
          }
        }
      }
      
      // Draw projected points (hollow circles) with value labels
      projectedPoints.forEach((p, idx) => {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(...colorProjected);
        doc.setLineWidth(1.5);
        doc.circle(p.x, p.y, 3, 'FD');
        
        // Value label above the point
        doc.setFontSize(6);
        doc.setTextColor(...colorProjected);
        doc.setFont('helvetica', 'bold');
        const valueLabel = formatAxisValue(p.value);
        // Position above the point, offset slightly if not first/last to avoid overlap
        const labelY = Math.max(chartStartY + 5, p.y - 6);
        doc.text(valueLabel, p.x, labelY, { align: 'center' });
      });
    }

    // Draw executed line (SOLID)
    if (executedPoints.length > 0) {
      doc.setDrawColor(...colorExecuted);
      doc.setLineWidth(2);
      
      if (executedPoints.length > 1) {
        for (let i = 0; i < executedPoints.length - 1; i++) {
          doc.line(executedPoints[i].x, executedPoints[i].y, executedPoints[i + 1].x, executedPoints[i + 1].y);
        }
      }
      
      // Draw executed points (filled circles) with value labels
      executedPoints.forEach((p, idx) => {
        doc.setFillColor(...colorExecuted);
        doc.circle(p.x, p.y, 3, 'F');
        
        // Value label below the point
        doc.setFontSize(6);
        doc.setTextColor(...colorExecuted);
        doc.setFont('helvetica', 'bold');
        const valueLabel = formatAxisValue(p.value);
        // Position below the point
        const labelY = Math.min(chartStartY + chartHeight - 2, p.y + 9);
        doc.text(valueLabel, p.x, labelY, { align: 'center' });
      });
    }

    // Draw x-axis labels
    doc.setFontSize(7);
    doc.setTextColor(...grayColor);
    const maxLabels = Math.min(data.length, 12);
    const labelStep = Math.max(1, Math.ceil(data.length / maxLabels));
    data.forEach((d, i) => {
      if (i % labelStep === 0 || i === data.length - 1) {
        const x = data.length > 1 ? chartStartX + (i * pointSpacing) : chartStartX + chartWidth / 2;
        doc.text(d.label, x, chartStartY + chartHeight + 10, { align: 'center' });
      }
    });

    // Legend at the bottom right corner
    const legendY = startY + height - 6;
    const legendX = startX + width - 15;
    doc.setFontSize(7);
    
    // Executed legend (solid line)
    doc.setDrawColor(...colorExecuted);
    doc.setLineWidth(2);
    doc.line(legendX - 75, legendY, legendX - 60, legendY);
    doc.setFillColor(...colorExecuted);
    doc.circle(legendX - 67.5, legendY, 2, 'F');
    doc.setTextColor(...grayColor);
    doc.text('Realizado', legendX - 55, legendY + 1);
    
    // Projected legend (dashed line)
    doc.setDrawColor(...colorProjected);
    doc.setLineWidth(1.5);
    doc.line(legendX - 155, legendY, legendX - 148, legendY);
    doc.line(legendX - 145, legendY, legendX - 138, legendY);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...colorProjected);
    doc.circle(legendX - 146.5, legendY, 2, 'FD');
    doc.setTextColor(...grayColor);
    doc.text('Proyectado', legendX - 133, legendY + 1);
  };

  // Draw stacked bar chart for categories - FULL WIDTH with Y-axis labels and percentages
  const drawStackedBarChart = (
    startX: number,
    startY: number,
    width: number,
    height: number,
    periodData: Map<string, Map<string, number>>,
    periodLabels: string[],
    title: string
  ) => {
    const chartMarginLeft = 45; // Space for Y-axis labels
    const chartMarginRight = 15;
    const chartMarginTop = 20;
    const chartMarginBottom = 45; // Space for legend
    const chartWidth = width - chartMarginLeft - chartMarginRight;
    const chartHeight = height - chartMarginTop - chartMarginBottom;

    // Title
    doc.setFontSize(11);
    doc.setTextColor(...secondaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text(title, startX + width / 2, startY + 12, { align: 'center' });

    // Background
    doc.setFillColor(...lightGray);
    doc.roundedRect(startX, startY + 16, width, height - 16, 3, 3, 'F');

    const chartStartX = startX + chartMarginLeft;
    const chartStartY = startY + chartMarginTop + 4;

    // Get all unique categories
    const allCategories = new Set<string>();
    periodData.forEach(cats => cats.forEach((_, cat) => allCategories.add(cat)));
    const categories = Array.from(allCategories);

    if (categories.length === 0) {
      doc.setFontSize(9);
      doc.setTextColor(...grayColor);
      doc.text('Sin datos para este período', startX + width / 2, startY + height / 2, { align: 'center' });
      return;
    }

    // Generate distinct colors for categories
    const categoryColors: [number, number, number][] = categories.map((_, i) => {
      const hues = [0, 210, 120, 45, 280, 180, 330, 60, 30, 150]; // Various hues
      const hue = hues[i % hues.length];
      const saturation = 0.7;
      const lightness = 0.45;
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
    const maxTotal = periodTotals.length > 0 ? Math.max(...periodTotals) * 1.1 : 1000;

    // Draw Y-axis labels and grid lines
    doc.setFontSize(7);
    doc.setTextColor(...grayColor);
    const ySteps = 5;
    for (let i = 0; i <= ySteps; i++) {
      const y = chartStartY + (chartHeight * i / ySteps);
      const value = maxTotal - (maxTotal * i / ySteps);
      
      // Grid line
      doc.setDrawColor(220, 220, 220);
      doc.setLineWidth(0.2);
      doc.line(chartStartX, y, chartStartX + chartWidth, y);
      
      // Y-axis label
      if (value >= 0) {
        doc.text(formatAxisValue(value), startX + chartMarginLeft - 5, y + 1, { align: 'right' });
      }
    }

    // Draw bars
    const barWidth = Math.min(chartWidth / periodLabels.length * 0.65, 30);
    const barSpacing = chartWidth / periodLabels.length;

    periodLabels.forEach((label, periodIdx) => {
      const cats = periodData.get(label) || new Map();
      const x = chartStartX + (periodIdx * barSpacing) + (barSpacing - barWidth) / 2;
      
      let currentY = chartStartY + chartHeight;
      const total = periodTotals[periodIdx];
      
      categories.forEach((cat, catIdx) => {
        const value = cats.get(cat) || 0;
        if (value > 0 && maxTotal > 0) {
          const barHeight = (value / maxTotal) * chartHeight;
          const clampedBarHeight = Math.min(barHeight, chartHeight);
          
          doc.setFillColor(...categoryColors[catIdx]);
          doc.rect(x, currentY - clampedBarHeight, barWidth, clampedBarHeight, 'F');
          
          // Show percentage if bar is tall enough
          const percentage = total > 0 ? (value / total * 100) : 0;
          if (clampedBarHeight > 12) {
            doc.setFontSize(6);
            doc.setTextColor(255, 255, 255);
            doc.setFont('helvetica', 'bold');
            doc.text(`${percentage.toFixed(0)}%`, x + barWidth / 2, currentY - clampedBarHeight / 2 + 2, { align: 'center' });
          }
          
          currentY -= clampedBarHeight;
        }
      });
    });

    // X-axis labels
    doc.setFontSize(7);
    doc.setTextColor(...grayColor);
    doc.setFont('helvetica', 'normal');
    const maxLabels = Math.min(periodLabels.length, 12);
    const labelStep = Math.max(1, Math.ceil(periodLabels.length / maxLabels));
    periodLabels.forEach((label, i) => {
      if (i % labelStep === 0 || i === periodLabels.length - 1) {
        const x = chartStartX + (i * barSpacing) + barSpacing / 2;
        doc.text(label, x, chartStartY + chartHeight + 10, { align: 'center' });
      }
    });

    // Compact legend at the bottom - horizontal layout
    const legendStartY = startY + height - 12;
    const legendItemWidth = Math.min((width - 20) / categories.length, 60);
    const totalLegendWidth = Math.min(categories.length * legendItemWidth, width - 20);
    const legendStartX = startX + (width - totalLegendWidth) / 2;
    
    doc.setFontSize(6);
    categories.forEach((cat, i) => {
      const x = legendStartX + (i * legendItemWidth);
      
      doc.setFillColor(...categoryColors[i]);
      doc.rect(x, legendStartY - 3, 5, 5, 'F');
      doc.setTextColor(...grayColor);
      // Truncate long names
      const displayName = cat.length > 12 ? cat.substring(0, 11) + '…' : cat;
      doc.text(displayName, x + 7, legendStartY + 1);
    });
  };

  // Start first page
  yPosition = addHeader();

  const totals = calculateTotals();
  const periods = generatePeriods();

  // === SECTION 1: Executive Summary (Period-only data) ===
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

  // Total Income (only period)
  doc.setFillColor(240, 255, 240);
  doc.roundedRect(margin + boxWidth + 5, yPosition, boxWidth, boxHeight, 2, 2, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text('Total Ingresos (Período)', margin + boxWidth + 10, yPosition + 8);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...incomeGreenDark);
  doc.text(formatCurrency(totals.executedIncome + totals.projectedIncome), margin + boxWidth + 10, yPosition + 20);

  // Total Expense (only period)
  doc.setFillColor(255, 240, 240);
  doc.roundedRect(margin + (boxWidth + 5) * 2, yPosition, boxWidth, boxHeight, 2, 2, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text('Total Egresos (Período)', margin + (boxWidth + 5) * 2 + 5, yPosition + 8);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...expenseRedDark);
  doc.text(formatCurrency(totals.executedExpense + totals.projectedExpense), margin + (boxWidth + 5) * 2 + 5, yPosition + 20);

  // Projected Balance
  const projectedBalance = currentBalance + totals.executedIncome + totals.projectedIncome - totals.executedExpense - totals.projectedExpense;
  doc.setFillColor(...primaryColor);
  doc.roundedRect(margin + (boxWidth + 5) * 3, yPosition, boxWidth, boxHeight, 2, 2, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...secondaryColor);
  doc.text('Saldo Proyectado', margin + (boxWidth + 5) * 3 + 5, yPosition + 8);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(formatCurrency(projectedBalance), margin + (boxWidth + 5) * 3 + 5, yPosition + 20);

  yPosition += boxHeight + 12;

  // === SECTION 2: Line Charts - Projected vs Actual (STACKED VERTICALLY) ===
  doc.setFontSize(12);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('TENDENCIA: PROYECTADO VS REALIZADO', margin, yPosition);
  yPosition += 3;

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
  const lineChartHeight = 55; // Compact but readable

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

  yPosition += lineChartHeight + 3;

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

  yPosition += lineChartHeight + 12;

  // === SECTION 3: Stacked Bar Charts for Categories (STACKED VERTICALLY) ===
  doc.setFontSize(12);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('ANÁLISIS POR CATEGORÍA (REALIZADOS)', margin, yPosition);
  yPosition += 3;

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

  const stackedChartHeight = 65;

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

  yPosition += stackedChartHeight + 3;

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

  yPosition += stackedChartHeight + 10;

  // Check if we need a new page for the rest of content
  if (yPosition > pageHeight - 100) {
    doc.addPage();
    yPosition = addHeader();
  }

  // === Real Income vs Other Income Alert ===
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

  // Real vs Other Income indicator box
  doc.setFillColor(hasAlert ? 255 : 245, hasAlert ? 245 : 247, hasAlert ? 245 : 250);
  doc.roundedRect(margin, yPosition, pageWidth - margin * 2, 35, 2, 2, 'F');

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...secondaryColor);
  doc.text('ANÁLISIS DE FUENTES DE INGRESO (REALIZADOS)', margin + 5, yPosition + 10);

  // Two columns for the data
  const col1X = margin + 10;
  const col2X = margin + 95;
  
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text('Ingresos Reales (Pago de Cliente):', col1X, yPosition + 20);
  doc.setTextColor(...incomeGreenDark);
  doc.setFont('helvetica', 'bold');
  doc.text(formatCurrency(realIncome), col1X, yPosition + 28);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text('Otros Ingresos (Financiamientos, etc.):', col2X, yPosition + 20);
  if (hasAlert) {
    doc.setTextColor(...expenseRedDark);
  } else {
    doc.setTextColor(...secondaryColor);
  }
  doc.setFont('helvetica', 'bold');
  doc.text(`${formatCurrency(otherIncome)} (${otherIncomePercentage.toFixed(1)}% de ingresos reales)`, col2X, yPosition + 28);

  // Alert if other income > 20% of real income
  if (hasAlert) {
    const alertX = pageWidth - margin - 65;
    doc.setFillColor(...expenseRedDark);
    doc.roundedRect(alertX, yPosition + 8, 60, 20, 2, 2, 'F');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text('ALERTA', alertX + 30, yPosition + 17, { align: 'center' });
    doc.setFontSize(6);
    doc.setFont('helvetica', 'normal');
    doc.text('Dependencia alta de', alertX + 30, yPosition + 22, { align: 'center' });
    doc.text('financiamientos (>20%)', alertX + 30, yPosition + 26, { align: 'center' });
  }

  yPosition += 45;

  // Category summary tables
  doc.setFontSize(10);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('Detalle por Categoría (Realizados)', margin, yPosition);
  yPosition += 5;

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

  // Check if we need a new page
  if (yPosition > pageHeight - 80) {
    doc.addPage();
    yPosition = addHeader();
  }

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
