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

export type ReportGranularity = 'daily' | 'weekly' | 'monthly';

// Categories that represent "real income" (client payments)
const REAL_INCOME_CATEGORIES = ['pago de cliente', 'cobranza', 'venta', 'ventas', 'facturación', 'facturacion'];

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
  forceGranularity?: ReportGranularity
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
  const successColor: [number, number, number] = [34, 139, 34];
  const warningColor: [number, number, number] = [220, 53, 69];
  const projectedColor: [number, number, number] = [100, 149, 237]; // Cornflower blue for projected
  const lightGray: [number, number, number] = [240, 240, 240];

  const start = new Date(startDate + 'T12:00:00');
  const end = new Date(endDate + 'T12:00:00');
  const granularity = forceGranularity || determineGranularity(start, end);

  // Format currency helper
  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: currency === 'USD' ? 'USD' : 'MXN',
      minimumFractionDigits: 2,
    }).format(amount);
  };

  const formatShortCurrency = (amount: number): string => {
    if (Math.abs(amount) >= 1000000) {
      return `$${(amount / 1000000).toFixed(1)}M`;
    } else if (Math.abs(amount) >= 1000) {
      return `$${(amount / 1000).toFixed(0)}K`;
    }
    return `$${amount.toFixed(0)}`;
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

  // Calculate totals for the period only
  const calculateTotals = () => {
    const executedIncome = filteredEntries
      .filter(e => e.type === 'income' && e.is_executed)
      .reduce((sum, e) => sum + e.amount, 0);
    
    const executedExpense = filteredEntries
      .filter(e => e.type === 'expense' && e.is_executed)
      .reduce((sum, e) => sum + e.amount, 0) +
      filteredInstances
        .filter(i => i.status === 'paid')
        .reduce((sum, i) => sum + (i.actual_amount || i.expected_amount), 0);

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
        label: format(date, 'EEE dd/MM', { locale: es }),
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

  // Get data for a specific period
  const getPeriodData = (periodStart: Date, periodEnd: Date) => {
    const startStr = format(periodStart, 'yyyy-MM-dd');
    const endStr = format(periodEnd, 'yyyy-MM-dd');

    const periodEntries = filteredEntries.filter(e => 
      e.scheduled_date >= startStr && e.scheduled_date <= endStr
    );
    const periodInstances = filteredInstances.filter(i => 
      i.due_date >= startStr && i.due_date <= endStr
    );

    const executedIncome = periodEntries.filter(e => e.type === 'income' && e.is_executed).reduce((s, e) => s + e.amount, 0);
    const executedExpense = periodEntries.filter(e => e.type === 'expense' && e.is_executed).reduce((s, e) => s + e.amount, 0) +
      periodInstances.filter(i => i.status === 'paid').reduce((s, i) => s + (i.actual_amount || i.expected_amount), 0);
    const projectedIncome = periodEntries.filter(e => e.type === 'income' && !e.is_executed).reduce((s, e) => s + e.amount, 0);
    const projectedExpense = periodEntries.filter(e => e.type === 'expense' && !e.is_executed).reduce((s, e) => s + e.amount, 0) +
      periodInstances.filter(i => i.status === 'pending' || i.status === 'overdue').reduce((s, i) => s + i.expected_amount, 0);

    return { executedIncome, executedExpense, projectedIncome, projectedExpense };
  };

  // Get category data for a specific period (executed only)
  const getPeriodCategoryData = (periodStart: Date, periodEnd: Date, type: 'income' | 'expense') => {
    const startStr = format(periodStart, 'yyyy-MM-dd');
    const endStr = format(periodEnd, 'yyyy-MM-dd');

    const periodEntries = filteredEntries.filter(e => 
      e.scheduled_date >= startStr && e.scheduled_date <= endStr &&
      e.type === type &&
      e.is_executed
    );

    const categoryTotals = new Map<string, number>();
    periodEntries.forEach(e => {
      const catName = e.category?.name || 'Sin categoría';
      categoryTotals.set(catName, (categoryTotals.get(catName) || 0) + e.amount);
    });

    // For expenses, also include paid recurring instances
    if (type === 'expense') {
      const periodInstances = filteredInstances.filter(i => 
        i.due_date >= startStr && i.due_date <= endStr &&
        i.status === 'paid'
      );
      periodInstances.forEach(i => {
        const catName = i.recurring_charge?.category?.name || 'Cargos Recurrentes';
        categoryTotals.set(catName, (categoryTotals.get(catName) || 0) + (i.actual_amount || i.expected_amount));
      });
    }

    return categoryTotals;
  };

  // Draw line chart
  const drawLineChart = (
    startX: number, 
    startY: number, 
    width: number, 
    height: number, 
    data: { label: string; projected: number; executed: number }[],
    title: string,
    color: [number, number, number]
  ) => {
    const chartMargin = 25;
    const chartWidth = width - chartMargin * 2;
    const chartHeight = height - 35;

    // Title
    doc.setFontSize(10);
    doc.setTextColor(...secondaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text(title, startX + width / 2, startY, { align: 'center' });

    // Background
    doc.setFillColor(...lightGray);
    doc.roundedRect(startX, startY + 5, width, height - 5, 2, 2, 'F');

    const chartStartX = startX + chartMargin;
    const chartStartY = startY + 20;

    // Calculate max value for scaling
    const allValues = data.flatMap(d => [d.projected, d.executed]).filter(v => v > 0);
    const maxValue = Math.max(...allValues, 1);

    // Draw grid lines
    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(0.1);
    for (let i = 0; i <= 4; i++) {
      const y = chartStartY + (chartHeight * i / 4);
      doc.line(chartStartX, y, chartStartX + chartWidth, y);
    }

    // Draw data points and lines
    const pointSpacing = chartWidth / Math.max(data.length - 1, 1);
    
    // Projected line (dashed)
    const projectedPoints: { x: number; y: number; value: number }[] = [];
    const executedPoints: { x: number; y: number; value: number }[] = [];

    data.forEach((d, i) => {
      const x = chartStartX + (i * pointSpacing);
      
      if (d.projected > 0 || d.executed === 0) {
        const y = chartStartY + chartHeight - (d.projected / maxValue * chartHeight);
        projectedPoints.push({ x, y, value: d.projected });
      }
      
      if (d.executed > 0) {
        const y = chartStartY + chartHeight - (d.executed / maxValue * chartHeight);
        executedPoints.push({ x, y, value: d.executed });
      }
    });

    // Draw projected line (dashed, lighter color)
    if (projectedPoints.length > 1) {
      doc.setDrawColor(color[0], color[1], color[2]);
      doc.setLineWidth(0.3);
      for (let i = 0; i < projectedPoints.length - 1; i++) {
        // Dashed line effect
        const dx = projectedPoints[i + 1].x - projectedPoints[i].x;
        const dy = projectedPoints[i + 1].y - projectedPoints[i].y;
        const steps = 5;
        for (let s = 0; s < steps; s += 2) {
          const startRatio = s / steps;
          const endRatio = Math.min((s + 1) / steps, 1);
          doc.line(
            projectedPoints[i].x + dx * startRatio,
            projectedPoints[i].y + dy * startRatio,
            projectedPoints[i].x + dx * endRatio,
            projectedPoints[i].y + dy * endRatio
          );
        }
      }
      // Draw projected points
      projectedPoints.forEach(p => {
        doc.setFillColor(color[0], color[1], color[2]);
        doc.circle(p.x, p.y, 1.5, 'S');
      });
    }

    // Draw executed line (solid, darker color)
    if (executedPoints.length > 1) {
      doc.setDrawColor(color[0] * 0.7, color[1] * 0.7, color[2] * 0.7);
      doc.setLineWidth(0.8);
      for (let i = 0; i < executedPoints.length - 1; i++) {
        doc.line(executedPoints[i].x, executedPoints[i].y, executedPoints[i + 1].x, executedPoints[i + 1].y);
      }
      // Draw executed points
      executedPoints.forEach(p => {
        doc.setFillColor(color[0] * 0.7, color[1] * 0.7, color[2] * 0.7);
        doc.circle(p.x, p.y, 2, 'F');
      });
    }

    // Draw x-axis labels (only show some for clarity)
    doc.setFontSize(6);
    doc.setTextColor(...grayColor);
    const labelStep = Math.ceil(data.length / 7);
    data.forEach((d, i) => {
      if (i % labelStep === 0 || i === data.length - 1) {
        const x = chartStartX + (i * pointSpacing);
        doc.text(d.label, x, chartStartY + chartHeight + 8, { align: 'center' });
      }
    });

    // Legend
    const legendY = startY + height - 8;
    doc.setFontSize(6);
    
    // Projected legend
    doc.setDrawColor(color[0], color[1], color[2]);
    doc.setLineWidth(0.3);
    doc.line(startX + 10, legendY, startX + 20, legendY);
    doc.setTextColor(...grayColor);
    doc.text('Proyectado', startX + 22, legendY + 1);
    
    // Executed legend
    doc.setDrawColor(color[0] * 0.7, color[1] * 0.7, color[2] * 0.7);
    doc.setLineWidth(0.8);
    doc.line(startX + 50, legendY, startX + 60, legendY);
    doc.text('Realizado', startX + 62, legendY + 1);
  };

  // Draw stacked bar chart for categories
  const drawStackedBarChart = (
    startX: number,
    startY: number,
    width: number,
    height: number,
    periodData: Map<string, Map<string, number>>,
    periodLabels: string[],
    title: string,
    baseColor: [number, number, number]
  ) => {
    const chartMargin = 25;
    const chartWidth = width - chartMargin * 2;
    const chartHeight = height - 50;

    // Title
    doc.setFontSize(10);
    doc.setTextColor(...secondaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text(title, startX + width / 2, startY, { align: 'center' });

    // Background
    doc.setFillColor(...lightGray);
    doc.roundedRect(startX, startY + 5, width, height - 5, 2, 2, 'F');

    const chartStartX = startX + chartMargin;
    const chartStartY = startY + 20;

    // Get all unique categories
    const allCategories = new Set<string>();
    periodData.forEach(cats => cats.forEach((_, cat) => allCategories.add(cat)));
    const categories = Array.from(allCategories);

    // Generate colors for categories
    const categoryColors: [number, number, number][] = categories.map((_, i) => {
      const hueShift = (i * 40) % 360;
      // Simple color variation based on base color
      return [
        Math.min(255, Math.max(0, baseColor[0] + (hueShift % 100) - 50)),
        Math.min(255, Math.max(0, baseColor[1] + ((hueShift + 30) % 100) - 50)),
        Math.min(255, Math.max(0, baseColor[2] + ((hueShift + 60) % 100) - 50)),
      ];
    });

    // Calculate totals per period
    const periodTotals = periodLabels.map(label => {
      const cats = periodData.get(label) || new Map();
      let total = 0;
      cats.forEach(v => total += v);
      return total;
    });
    const maxTotal = Math.max(...periodTotals, 1);

    // Draw bars
    const barWidth = chartWidth / periodLabels.length * 0.7;
    const barSpacing = chartWidth / periodLabels.length;

    periodLabels.forEach((label, periodIdx) => {
      const cats = periodData.get(label) || new Map();
      const x = chartStartX + (periodIdx * barSpacing) + (barSpacing - barWidth) / 2;
      
      let currentY = chartStartY + chartHeight;
      const total = periodTotals[periodIdx];
      
      categories.forEach((cat, catIdx) => {
        const value = cats.get(cat) || 0;
        if (value > 0) {
          const barHeight = (value / maxTotal) * chartHeight;
          doc.setFillColor(...categoryColors[catIdx]);
          doc.rect(x, currentY - barHeight, barWidth, barHeight, 'F');
          currentY -= barHeight;

          // Show percentage if significant
          const percentage = (value / total * 100);
          if (percentage >= 15 && barHeight > 8) {
            doc.setFontSize(5);
            doc.setTextColor(255, 255, 255);
            doc.text(`${percentage.toFixed(0)}%`, x + barWidth / 2, currentY + barHeight / 2 + 2, { align: 'center' });
          }
        }
      });
    });

    // X-axis labels
    doc.setFontSize(6);
    doc.setTextColor(...grayColor);
    const labelStep = Math.ceil(periodLabels.length / 7);
    periodLabels.forEach((label, i) => {
      if (i % labelStep === 0 || i === periodLabels.length - 1) {
        const x = chartStartX + (i * barSpacing) + barSpacing / 2;
        doc.text(label, x, chartStartY + chartHeight + 8, { align: 'center' });
      }
    });

    // Legend (bottom of chart)
    const legendY = startY + height - 15;
    const legendX = startX + 10;
    const legendItemWidth = Math.min((width - 20) / categories.length, 40);
    
    categories.forEach((cat, i) => {
      const x = legendX + (i * legendItemWidth);
      doc.setFillColor(...categoryColors[i]);
      doc.rect(x, legendY, 4, 4, 'F');
      doc.setFontSize(5);
      doc.setTextColor(...grayColor);
      const shortName = cat.length > 8 ? cat.substring(0, 7) + '...' : cat;
      doc.text(shortName, x + 6, legendY + 3);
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
  doc.setTextColor(...successColor);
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
  doc.setTextColor(...warningColor);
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

  yPosition += boxHeight + 15;

  // === SECTION 2: Line Charts - Projected vs Actual ===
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

  const chartWidth = (pageWidth - margin * 2 - 10) / 2;
  const chartHeight = 55;

  // Income line chart
  drawLineChart(
    margin,
    yPosition,
    chartWidth,
    chartHeight,
    lineChartData.map(d => ({ label: d.label, projected: d.projectedIncome, executed: d.executedIncome })),
    'Ingresos',
    successColor
  );

  // Expense line chart
  drawLineChart(
    margin + chartWidth + 10,
    yPosition,
    chartWidth,
    chartHeight,
    lineChartData.map(d => ({ label: d.label, projected: d.projectedExpense, executed: d.executedExpense })),
    'Egresos',
    warningColor
  );

  yPosition += chartHeight + 15;

  // === SECTION 3: Stacked Bar Charts for Categories (Executed Only) ===
  doc.setFontSize(12);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('ANÁLISIS POR CATEGORÍA (REALIZADOS)', margin, yPosition);
  yPosition += 5;

  // Prepare category data per period
  const incomeCategoryData = new Map<string, Map<string, number>>();
  const expenseCategoryData = new Map<string, Map<string, number>>();
  const periodLabels = periods.map(p => p.shortLabel);

  periods.forEach((p, idx) => {
    const incomeData = getPeriodCategoryData(p.startDate, p.endDate, 'income');
    const expenseData = getPeriodCategoryData(p.startDate, p.endDate, 'expense');
    incomeCategoryData.set(periodLabels[idx], incomeData);
    expenseCategoryData.set(periodLabels[idx], expenseData);
  });

  // Draw stacked bar charts side by side
  const stackedChartHeight = 65;

  drawStackedBarChart(
    margin,
    yPosition,
    chartWidth,
    stackedChartHeight,
    incomeCategoryData,
    periodLabels,
    'Ingresos por Categoría',
    successColor
  );

  drawStackedBarChart(
    margin + chartWidth + 10,
    yPosition,
    chartWidth,
    stackedChartHeight,
    expenseCategoryData,
    periodLabels,
    'Egresos por Categoría',
    warningColor
  );

  yPosition += stackedChartHeight + 10;

  // === Real Income vs Other Income Alert ===
  // Calculate real income (client payments) vs other income
  let realIncome = 0;
  let otherIncome = 0;

  filteredEntries
    .filter(e => e.type === 'income' && e.is_executed)
    .forEach(e => {
      const catName = (e.category?.name || '').toLowerCase();
      const isRealIncome = REAL_INCOME_CATEGORIES.some(rc => catName.includes(rc));
      if (isRealIncome) {
        realIncome += e.amount;
      } else {
        otherIncome += e.amount;
      }
    });

  const totalRealizedIncome = realIncome + otherIncome;
  const otherIncomePercentage = totalRealizedIncome > 0 ? (otherIncome / totalRealizedIncome) * 100 : 0;
  const hasAlert = otherIncomePercentage > 20;

  // Real vs Other Income indicator box
  doc.setFillColor(hasAlert ? 255 : 245, hasAlert ? 245 : 247, hasAlert ? 245 : 250);
  doc.roundedRect(margin, yPosition, pageWidth - margin * 2, 35, 2, 2, 'F');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...secondaryColor);
  doc.text('ANÁLISIS DE FUENTES DE INGRESO (REALIZADOS)', margin + 5, yPosition + 8);

  // Two columns for the data
  const col1X = margin + 10;
  const col2X = margin + 90;
  
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text('Ingresos Reales (Clientes):', col1X, yPosition + 18);
  doc.setTextColor(...successColor);
  doc.setFont('helvetica', 'bold');
  doc.text(formatCurrency(realIncome), col1X, yPosition + 26);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text('Otros Ingresos (Financiamientos, etc.):', col2X, yPosition + 18);
  if (hasAlert) {
    doc.setTextColor(...warningColor);
  } else {
    doc.setTextColor(...secondaryColor);
  }
  doc.setFont('helvetica', 'bold');
  doc.text(`${formatCurrency(otherIncome)} (${otherIncomePercentage.toFixed(1)}%)`, col2X, yPosition + 26);

  // Alert if other income > 20%
  if (hasAlert) {
    const alertX = pageWidth - margin - 65;
    doc.setFillColor(...warningColor);
    doc.roundedRect(alertX, yPosition + 10, 60, 18, 2, 2, 'F');
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text('⚠ ALERTA', alertX + 30, yPosition + 17, { align: 'center' });
    doc.setFontSize(6);
    doc.setFont('helvetica', 'normal');
    doc.text('Dependencia de', alertX + 30, yPosition + 22, { align: 'center' });
    doc.text('financiamientos >20%', alertX + 30, yPosition + 26, { align: 'center' });
  }

  yPosition += 45;

  // Category summary table (executed only)
  doc.setFontSize(10);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('Detalle por Categoría', margin, yPosition);
  yPosition += 5;

  // Calculate executed totals by category
  const executedIncomeByCategory = new Map<string, number>();
  const executedExpenseByCategory = new Map<string, number>();

  filteredEntries.filter(e => e.type === 'income' && e.is_executed).forEach(e => {
    const cat = e.category?.name || 'Sin categoría';
    executedIncomeByCategory.set(cat, (executedIncomeByCategory.get(cat) || 0) + e.amount);
  });

  filteredEntries.filter(e => e.type === 'expense' && e.is_executed).forEach(e => {
    const cat = e.category?.name || 'Sin categoría';
    executedExpenseByCategory.set(cat, (executedExpenseByCategory.get(cat) || 0) + e.amount);
  });

  filteredInstances.filter(i => i.status === 'paid').forEach(i => {
    const cat = i.recurring_charge?.category?.name || 'Cargos Recurrentes';
    executedExpenseByCategory.set(cat, (executedExpenseByCategory.get(cat) || 0) + (i.actual_amount || i.expected_amount));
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
        `${((amount / totals.executedIncome) * 100).toFixed(1)}%`
      ]);

    autoTable(doc, {
      startY: yPosition,
      head: [['Categoría de Ingreso', 'Monto', '% del Total']],
      body: incomeData,
      margin: { left: margin, right: pageWidth / 2 + 5 },
      tableWidth: (pageWidth - margin * 2 - 10) / 2,
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: successColor, textColor: [255, 255, 255], fontStyle: 'bold' },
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
        `${((amount / totals.executedExpense) * 100).toFixed(1)}%`
      ]);

    autoTable(doc, {
      startY: yPosition,
      head: [['Categoría de Egreso', 'Monto', '% del Total']],
      body: expenseData,
      margin: { left: pageWidth / 2 + 5, right: margin },
      tableWidth: (pageWidth - margin * 2 - 10) / 2,
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: warningColor, textColor: [255, 255, 255], fontStyle: 'bold' },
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
