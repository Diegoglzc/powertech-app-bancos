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

interface CategorySummary {
  name: string;
  projected: number;
  executed: number;
}

export type ReportGranularity = 'daily' | 'weekly' | 'monthly';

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

  const start = new Date(startDate + 'T12:00:00');
  const end = new Date(endDate + 'T12:00:00');
  const granularity = forceGranularity || determineGranularity(start, end);

  // Format dates
  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: currency === 'USD' ? 'USD' : 'MXN',
      minimumFractionDigits: 2,
    }).format(amount);
  };

  // Filter data by currency
  const filteredEntries = entries.filter(e => e.account?.currency === currency);
  const filteredInstances = recurringInstances.filter(i => i.recurring_charge?.currency === currency);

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

  // Calculate totals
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

  // Calculate category summary
  const calculateCategorySummary = (): { income: CategorySummary[]; expense: CategorySummary[] } => {
    const incomeCats = new Map<string, { projected: number; executed: number }>();
    const expenseCats = new Map<string, { projected: number; executed: number }>();

    filteredEntries.forEach(e => {
      const catName = e.category?.name || 'Sin categoría';
      const map = e.type === 'income' ? incomeCats : expenseCats;
      const current = map.get(catName) || { projected: 0, executed: 0 };
      if (e.is_executed) {
        current.executed += e.amount;
      } else {
        current.projected += e.amount;
      }
      map.set(catName, current);
    });

    filteredInstances.forEach(i => {
      const catName = i.recurring_charge?.category?.name || 'Cargos Recurrentes';
      const current = expenseCats.get(catName) || { projected: 0, executed: 0 };
      if (i.status === 'paid') {
        current.executed += i.actual_amount || i.expected_amount;
      } else if (i.status === 'pending' || i.status === 'overdue') {
        current.projected += i.expected_amount;
      }
      expenseCats.set(catName, current);
    });

    return {
      income: Array.from(incomeCats.entries()).map(([name, data]) => ({ name, ...data })).sort((a, b) => (b.projected + b.executed) - (a.projected + a.executed)),
      expense: Array.from(expenseCats.entries()).map(([name, data]) => ({ name, ...data })).sort((a, b) => (b.projected + b.executed) - (a.projected + a.executed)),
    };
  };

  // Generate periods based on granularity
  const generatePeriods = () => {
    if (granularity === 'daily') {
      return eachDayOfInterval({ start, end }).map(date => ({
        label: format(date, 'EEE dd/MM', { locale: es }),
        startDate: date,
        endDate: date,
      }));
    } else if (granularity === 'weekly') {
      return eachWeekOfInterval({ start, end }, { weekStartsOn: 1 }).map(weekStart => ({
        label: `Sem ${getWeek(weekStart, { weekStartsOn: 1 })}`,
        startDate: startOfWeek(weekStart, { weekStartsOn: 1 }),
        endDate: endOfWeek(weekStart, { weekStartsOn: 1 }),
      }));
    } else {
      return eachMonthOfInterval({ start, end }).map(monthStart => ({
        label: format(monthStart, 'MMM yyyy', { locale: es }),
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

  // Start first page
  yPosition = addHeader();

  const totals = calculateTotals();
  const categorySummary = calculateCategorySummary();

  // Executive Summary
  doc.setFontSize(12);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('RESUMEN DE INGRESOS Y EGRESOS', margin, yPosition);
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

  // Total Income
  doc.setFillColor(240, 255, 240);
  doc.roundedRect(margin + boxWidth + 5, yPosition, boxWidth, boxHeight, 2, 2, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text('Total Ingresos', margin + boxWidth + 10, yPosition + 8);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...successColor);
  doc.text(formatCurrency(totals.executedIncome + totals.projectedIncome), margin + boxWidth + 10, yPosition + 20);

  // Total Expense
  doc.setFillColor(255, 240, 240);
  doc.roundedRect(margin + (boxWidth + 5) * 2, yPosition, boxWidth, boxHeight, 2, 2, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  doc.text('Total Egresos', margin + (boxWidth + 5) * 2 + 5, yPosition + 8);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...warningColor);
  doc.text(formatCurrency(totals.executedExpense + totals.projectedExpense), margin + (boxWidth + 5) * 2 + 5, yPosition + 20);

  // Projected Balance
  const projectedBalance = currentBalance + totals.projectedIncome - totals.projectedExpense;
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

  // Proyecciones vs Realizados
  doc.setFontSize(12);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('PROYECCIONES VS REALIZADOS', margin, yPosition);
  yPosition += 8;

  const comparisonData = [
    ['Concepto', 'Proyectado', 'Realizado', 'Diferencia'],
    ['Ingresos', formatCurrency(totals.projectedIncome + totals.executedIncome), formatCurrency(totals.executedIncome), formatCurrency(totals.executedIncome - (totals.projectedIncome + totals.executedIncome))],
    ['Egresos', formatCurrency(totals.projectedExpense + totals.executedExpense), formatCurrency(totals.executedExpense), formatCurrency((totals.projectedExpense + totals.executedExpense) - totals.executedExpense)],
    ['Neto', formatCurrency((totals.projectedIncome + totals.executedIncome) - (totals.projectedExpense + totals.executedExpense)), formatCurrency(totals.executedIncome - totals.executedExpense), ''],
  ];

  autoTable(doc, {
    startY: yPosition,
    head: [comparisonData[0]],
    body: comparisonData.slice(1),
    margin: { left: margin, right: margin },
    styles: { fontSize: 9, cellPadding: 4 },
    headStyles: { fillColor: secondaryColor, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 40 },
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
    },
  });

  yPosition = (doc as any).lastAutoTable.finalY + 15;

  // Análisis por Categoría
  doc.setFontSize(12);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('ANÁLISIS POR CATEGORÍA', margin, yPosition);
  yPosition += 8;

  // Income categories
  if (categorySummary.income.length > 0) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...successColor);
    doc.text('Ingresos por Categoría', margin, yPosition);
    yPosition += 5;

    const incomeTableData = categorySummary.income.map(c => [
      c.name,
      formatCurrency(c.projected),
      formatCurrency(c.executed),
      formatCurrency(c.projected + c.executed),
    ]);

    autoTable(doc, {
      startY: yPosition,
      head: [['Categoría', 'Proyectado', 'Realizado', 'Total']],
      body: incomeTableData,
      margin: { left: margin, right: margin },
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [34, 139, 34], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
      },
    });

    yPosition = (doc as any).lastAutoTable.finalY + 10;
  }

  // Check if need new page
  if (yPosition > pageHeight - 80) {
    doc.addPage();
    yPosition = addHeader();
  }

  // Expense categories
  if (categorySummary.expense.length > 0) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...warningColor);
    doc.text('Egresos por Categoría', margin, yPosition);
    yPosition += 5;

    const expenseTableData = categorySummary.expense.map(c => [
      c.name,
      formatCurrency(c.projected),
      formatCurrency(c.executed),
      formatCurrency(c.projected + c.executed),
    ]);

    autoTable(doc, {
      startY: yPosition,
      head: [['Categoría', 'Proyectado', 'Realizado', 'Total']],
      body: expenseTableData,
      margin: { left: margin, right: margin },
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [220, 53, 69], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
      },
    });

    yPosition = (doc as any).lastAutoTable.finalY + 15;
  }

  // Check if need new page for calendar grid
  if (yPosition > pageHeight - 100) {
    doc.addPage();
    yPosition = addHeader();
  }

  // Tendencia por Período (Calendar-like grid)
  doc.setFontSize(12);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  const granularityLabel = granularity === 'daily' ? 'Diaria' : granularity === 'weekly' ? 'Semanal' : 'Mensual';
  doc.text(`TENDENCIA ${granularityLabel.toUpperCase()}`, margin, yPosition);
  yPosition += 8;

  const periods = generatePeriods();
  
  // Create period data table
  const periodTableData = periods.map(p => {
    const data = getPeriodData(p.startDate, p.endDate);
    const netExecuted = data.executedIncome - data.executedExpense;
    const netProjected = data.projectedIncome - data.projectedExpense;
    return [
      p.label,
      formatCurrency(data.executedIncome),
      formatCurrency(data.projectedIncome),
      formatCurrency(data.executedExpense),
      formatCurrency(data.projectedExpense),
      formatCurrency(netExecuted + netProjected),
    ];
  });

  autoTable(doc, {
    startY: yPosition,
    head: [['Período', 'Ing. Real', 'Ing. Proy.', 'Egr. Real', 'Egr. Proy.', 'Neto']],
    body: periodTableData,
    margin: { left: margin, right: margin },
    styles: { fontSize: 7, cellPadding: 2 },
    headStyles: { fillColor: secondaryColor, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 25 },
      1: { halign: 'right', textColor: successColor },
      2: { halign: 'right', textColor: projectedColor, fontStyle: 'italic' },
      3: { halign: 'right', textColor: warningColor },
      4: { halign: 'right', textColor: projectedColor, fontStyle: 'italic' },
      5: { halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.column.index === 5 && data.section === 'body') {
        const text = data.cell.text[0] || '';
        const value = parseFloat(text.replace(/[^0-9.-]/g, ''));
        if (value < 0) {
          data.cell.styles.textColor = [220, 53, 69];
        } else {
          data.cell.styles.textColor = [34, 139, 34];
        }
      }
    },
  });

  yPosition = (doc as any).lastAutoTable.finalY + 10;

  // Legend
  doc.setFontSize(8);
  doc.setTextColor(...grayColor);
  doc.setFont('helvetica', 'italic');
  doc.text('* Los valores en azul/cursiva representan proyecciones pendientes de confirmar', margin, yPosition);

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
