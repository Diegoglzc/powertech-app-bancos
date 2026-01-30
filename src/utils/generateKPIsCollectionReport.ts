import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { supabase } from '@/integrations/supabase/client';
import { 
  startOfMonth, 
  endOfMonth, 
  subMonths, 
  differenceInDays, 
  parseISO,
  isBefore,
  isAfter,
  startOfYear,
  endOfYear
} from 'date-fns';

interface InvoiceData {
  id: string;
  amount: number;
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

interface CollaboratorData {
  id: string;
  name: string;
  branch_id: string;
}

interface BranchData {
  id: string;
  name: string;
}

interface ClientData {
  id: string;
  name: string;
}

// Colors
const primaryColor: [number, number, number] = [29, 54, 60]; // #1d363c
const greenColor: [number, number, number] = [34, 197, 94]; // Green
const yellowColor: [number, number, number] = [234, 179, 8]; // Yellow
const redColor: [number, number, number] = [239, 68, 68]; // Red
const lightGreen: [number, number, number] = [220, 252, 231];
const lightYellow: [number, number, number] = [254, 249, 195];
const lightRed: [number, number, number] = [254, 226, 226];

// Utility functions
function calculateDSO(invoices: InvoiceData[], periodStart: Date, periodEnd: Date): number {
  const creditInvoices = invoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    const dueDate = parseISO(inv.due_date);
    return isBefore(issueDate, dueDate);
  });

  const pendingAtPeriodEnd = creditInvoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    if (isAfter(issueDate, periodEnd)) return false;
    if (inv.payment_status === 'paid' && inv.collection_date) {
      const collectionDate = parseISO(inv.collection_date);
      return isAfter(collectionDate, periodEnd);
    }
    return inv.payment_status !== 'paid';
  });

  const pendingAmount = pendingAtPeriodEnd.reduce((sum, inv) => 
    sum + (inv.amount - inv.paid_amount), 0
  );

  const salesInPeriod = creditInvoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    return !isBefore(issueDate, periodStart) && !isAfter(issueDate, periodEnd);
  });

  const totalCreditSales = salesInPeriod.reduce((sum, inv) => sum + inv.amount, 0);

  if (totalCreditSales === 0) return 0;
  return Math.round((pendingAmount / totalCreditSales) * 30 * 10) / 10;
}

function calculateEfficiency(invoices: InvoiceData[], periodStart: Date, periodEnd: Date): number {
  const prevMonthEnd = new Date(periodStart);
  prevMonthEnd.setDate(0);

  const initialBalance = invoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    if (isAfter(issueDate, prevMonthEnd)) return false;
    if (inv.payment_status === 'paid' && inv.collection_date) {
      const collDate = parseISO(inv.collection_date);
      return isAfter(collDate, prevMonthEnd);
    }
    return inv.payment_status !== 'paid';
  }).reduce((sum, inv) => sum + (inv.amount - inv.paid_amount), 0);

  const creditSalesInPeriod = invoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    const dueDate = parseISO(inv.due_date);
    return isBefore(issueDate, dueDate) &&
           !isBefore(issueDate, periodStart) && 
           !isAfter(issueDate, periodEnd);
  }).reduce((sum, inv) => sum + inv.amount, 0);

  const finalBalance = invoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    if (isAfter(issueDate, periodEnd)) return false;
    if (inv.payment_status === 'paid' && inv.collection_date) {
      const collDate = parseISO(inv.collection_date);
      return isAfter(collDate, periodEnd);
    }
    return inv.payment_status !== 'paid';
  }).reduce((sum, inv) => sum + (inv.amount - inv.paid_amount), 0);

  const currentBalance = invoices.filter(inv => {
    const issueDate = parseISO(inv.issue_date);
    const dueDate = parseISO(inv.due_date);
    if (isAfter(issueDate, periodEnd)) return false;
    if (inv.payment_status === 'paid') return false;
    return !isBefore(dueDate, periodEnd);
  }).reduce((sum, inv) => sum + (inv.amount - inv.paid_amount), 0);

  const numerator = initialBalance + creditSalesInPeriod - finalBalance;
  const denominator = initialBalance + creditSalesInPeriod - currentBalance;

  if (denominator <= 0) return 100;
  return Math.min(100, Math.max(0, Math.round((numerator / denominator) * 100 * 10) / 10));
}

function getAgingBucket(dueDate: string, today: Date): string {
  const due = parseISO(dueDate);
  const daysOverdue = differenceInDays(today, due);
  
  if (daysOverdue <= 0) return 'current';
  if (daysOverdue <= 30) return 'bucket030';
  if (daysOverdue <= 60) return 'bucket3160';
  if (daysOverdue <= 90) return 'bucket6190';
  return 'bucket90plus';
}

function formatMoney(amount: number): string {
  return new Intl.NumberFormat('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

function drawDSOZoneBackground(doc: jsPDF, x: number, y: number, width: number, height: number) {
  const zone35Height = height * 0.35;
  const zone45Height = height * 0.10;
  const zoneRedHeight = height * 0.55;

  // Red zone (top - DSO > 45)
  doc.setFillColor(254, 226, 226);
  doc.rect(x, y, width, zoneRedHeight, 'F');
  
  // Yellow zone (middle - DSO 35-45)
  doc.setFillColor(254, 249, 195);
  doc.rect(x, y + zoneRedHeight, width, zone45Height, 'F');
  
  // Green zone (bottom - DSO < 35)
  doc.setFillColor(220, 252, 231);
  doc.rect(x, y + zoneRedHeight + zone45Height, width, zone35Height, 'F');
}

function drawLineChart(
  doc: jsPDF, 
  data: { label: string; value: number }[], 
  x: number, 
  y: number, 
  width: number, 
  height: number,
  options: {
    title?: string;
    maxValue?: number;
    minValue?: number;
    color?: [number, number, number];
    showZones?: boolean;
    yLabel?: string;
  } = {}
) {
  const padding = 25;
  const chartX = x + padding;
  const chartY = y + 15;
  const chartWidth = width - padding - 10;
  const chartHeight = height - 30;

  const maxVal = options.maxValue || Math.max(...data.map(d => d.value), 60);
  const minVal = options.minValue || 0;
  const range = maxVal - minVal;

  // Draw DSO zones if requested
  if (options.showZones) {
    drawDSOZoneBackground(doc, chartX, chartY, chartWidth, chartHeight);
  }

  // Draw axes
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.3);
  doc.line(chartX, chartY, chartX, chartY + chartHeight); // Y axis
  doc.line(chartX, chartY + chartHeight, chartX + chartWidth, chartY + chartHeight); // X axis

  // Y-axis labels
  doc.setFontSize(6);
  doc.setTextColor(100, 100, 100);
  const ySteps = 5;
  for (let i = 0; i <= ySteps; i++) {
    const val = minVal + (range / ySteps) * (ySteps - i);
    const yPos = chartY + (chartHeight / ySteps) * i;
    doc.text(val.toFixed(0), chartX - 3, yPos + 1, { align: 'right' });
    doc.setDrawColor(220, 220, 220);
    doc.line(chartX, yPos, chartX + chartWidth, yPos);
  }

  // Draw line and points
  const color = options.color || [59, 130, 246];
  doc.setDrawColor(...color);
  doc.setLineWidth(1);
  
  const pointSpacing = chartWidth / Math.max(data.length - 1, 1);
  const points: { x: number; y: number }[] = [];

  data.forEach((d, i) => {
    const px = chartX + i * pointSpacing;
    const py = chartY + chartHeight - ((d.value - minVal) / range) * chartHeight;
    points.push({ x: px, y: py });
  });

  // Draw line
  if (points.length > 1) {
    for (let i = 1; i < points.length; i++) {
      doc.line(points[i - 1].x, points[i - 1].y, points[i].x, points[i].y);
    }
  }

  // Draw points
  doc.setFillColor(...color);
  points.forEach(p => {
    doc.circle(p.x, p.y, 1.5, 'F');
  });

  // X-axis labels
  doc.setFontSize(5);
  doc.setTextColor(100, 100, 100);
  data.forEach((d, i) => {
    const px = chartX + i * pointSpacing;
    doc.text(d.label, px, chartY + chartHeight + 5, { align: 'center' });
  });

  // Title
  if (options.title) {
    doc.setFontSize(9);
    doc.setTextColor(...primaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text(options.title, x + width / 2, y + 5, { align: 'center' });
  }

  // Y label
  if (options.yLabel) {
    doc.setFontSize(6);
    doc.setFont('helvetica', 'normal');
    doc.text(options.yLabel, x + 2, y + height / 2, { angle: 90 });
  }
}

function drawDualAxisChart(
  doc: jsPDF,
  dsoData: { label: string; value: number }[],
  efficiencyData: { label: string; value: number }[],
  x: number,
  y: number,
  width: number,
  height: number
) {
  const padding = 30;
  const chartX = x + padding;
  const chartY = y + 15;
  const chartWidth = width - padding * 2;
  const chartHeight = height - 35;

  // Background zones for DSO
  drawDSOZoneBackground(doc, chartX, chartY, chartWidth, chartHeight);

  // Draw axes
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.3);
  doc.line(chartX, chartY, chartX, chartY + chartHeight); // Left Y axis
  doc.line(chartX + chartWidth, chartY, chartX + chartWidth, chartY + chartHeight); // Right Y axis
  doc.line(chartX, chartY + chartHeight, chartX + chartWidth, chartY + chartHeight); // X axis

  // Left Y-axis (DSO) labels
  const dsoMax = 60;
  doc.setFontSize(6);
  doc.setTextColor(59, 130, 246); // Blue for DSO
  for (let i = 0; i <= 5; i++) {
    const val = (dsoMax / 5) * (5 - i);
    const yPos = chartY + (chartHeight / 5) * i;
    doc.text(val.toFixed(0), chartX - 3, yPos + 1, { align: 'right' });
  }
  doc.text('DSO', chartX - 8, chartY - 5);

  // Right Y-axis (Efficiency) labels
  doc.setTextColor(34, 197, 94); // Green for efficiency
  for (let i = 0; i <= 5; i++) {
    const val = (100 / 5) * (5 - i);
    const yPos = chartY + (chartHeight / 5) * i;
    doc.text(val.toFixed(0) + '%', chartX + chartWidth + 3, yPos + 1, { align: 'left' });
  }
  doc.text('CEI', chartX + chartWidth + 3, chartY - 5);

  // Draw DSO line
  const pointSpacing = chartWidth / Math.max(dsoData.length - 1, 1);
  const dsoPoints: { x: number; y: number }[] = dsoData.map((d, i) => ({
    x: chartX + i * pointSpacing,
    y: chartY + chartHeight - (d.value / dsoMax) * chartHeight,
  }));

  doc.setDrawColor(59, 130, 246);
  doc.setLineWidth(1.2);
  for (let i = 1; i < dsoPoints.length; i++) {
    doc.line(dsoPoints[i - 1].x, dsoPoints[i - 1].y, dsoPoints[i].x, dsoPoints[i].y);
  }
  doc.setFillColor(59, 130, 246);
  dsoPoints.forEach(p => doc.circle(p.x, p.y, 1.5, 'F'));

  // Draw Efficiency line
  const effPoints: { x: number; y: number }[] = efficiencyData.map((d, i) => ({
    x: chartX + i * pointSpacing,
    y: chartY + chartHeight - (d.value / 100) * chartHeight,
  }));

  doc.setDrawColor(34, 197, 94);
  doc.setLineWidth(1.2);
  for (let i = 1; i < effPoints.length; i++) {
    doc.line(effPoints[i - 1].x, effPoints[i - 1].y, effPoints[i].x, effPoints[i].y);
  }
  doc.setFillColor(34, 197, 94);
  effPoints.forEach(p => doc.circle(p.x, p.y, 1.5, 'F'));

  // X-axis labels
  doc.setFontSize(5);
  doc.setTextColor(100, 100, 100);
  dsoData.forEach((d, i) => {
    const px = chartX + i * pointSpacing;
    doc.text(d.label, px, chartY + chartHeight + 5, { align: 'center' });
  });

  // Title
  doc.setFontSize(9);
  doc.setTextColor(...primaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('Comparativo DSO vs Eficiencia de Cobro', x + width / 2, y + 5, { align: 'center' });

  // Legend
  const legendY = chartY + chartHeight + 12;
  doc.setFontSize(6);
  
  doc.setFillColor(59, 130, 246);
  doc.circle(chartX + 5, legendY, 2, 'F');
  doc.setTextColor(59, 130, 246);
  doc.text('DSO', chartX + 9, legendY + 1);

  doc.setFillColor(34, 197, 94);
  doc.circle(chartX + 30, legendY, 2, 'F');
  doc.setTextColor(34, 197, 94);
  doc.text('Eficiencia (CEI)', chartX + 34, legendY + 1);
}

function drawBarChart(
  doc: jsPDF,
  data: { name: string; values: number[] }[],
  labels: string[],
  x: number,
  y: number,
  width: number,
  height: number,
  title: string,
  colors: [number, number, number][]
) {
  const padding = 35;
  const chartX = x + padding;
  const chartY = y + 15;
  const chartWidth = width - padding - 10;
  const chartHeight = height - 40;

  const maxVal = Math.max(...data.flatMap(d => d.values), 1);

  // Draw axes
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.3);
  doc.line(chartX, chartY, chartX, chartY + chartHeight);
  doc.line(chartX, chartY + chartHeight, chartX + chartWidth, chartY + chartHeight);

  // Y-axis labels
  doc.setFontSize(5);
  doc.setTextColor(100, 100, 100);
  for (let i = 0; i <= 4; i++) {
    const val = (maxVal / 4) * (4 - i);
    const yPos = chartY + (chartHeight / 4) * i;
    doc.text('$' + formatMoney(val), chartX - 3, yPos + 1, { align: 'right' });
    doc.setDrawColor(230, 230, 230);
    doc.line(chartX, yPos, chartX + chartWidth, yPos);
  }

  // Draw bars
  const groupWidth = chartWidth / data.length;
  const barWidth = groupWidth / (labels.length + 1);
  const barPadding = barWidth * 0.5;

  data.forEach((group, gi) => {
    const groupX = chartX + gi * groupWidth + barPadding;
    
    group.values.forEach((val, vi) => {
      const barHeight = (val / maxVal) * chartHeight;
      const bx = groupX + vi * barWidth;
      const by = chartY + chartHeight - barHeight;

      doc.setFillColor(...colors[vi % colors.length]);
      doc.rect(bx, by, barWidth * 0.8, barHeight, 'F');
    });

    // Group label (entity name)
    doc.setFontSize(5);
    doc.setTextColor(60, 60, 60);
    const labelX = chartX + gi * groupWidth + groupWidth / 2;
    // Truncate long names
    const displayName = group.name.length > 12 ? group.name.substring(0, 11) + '...' : group.name;
    doc.text(displayName, labelX, chartY + chartHeight + 5, { align: 'center' });
  });

  // Title
  doc.setFontSize(9);
  doc.setTextColor(...primaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text(title, x + width / 2, y + 5, { align: 'center' });

  // Legend
  const legendY = chartY + chartHeight + 12;
  let legendX = chartX;
  doc.setFontSize(5);
  doc.setFont('helvetica', 'normal');
  
  labels.forEach((label, i) => {
    doc.setFillColor(...colors[i % colors.length]);
    doc.rect(legendX, legendY - 2, 4, 4, 'F');
    doc.setTextColor(60, 60, 60);
    doc.text(label, legendX + 6, legendY + 1);
    legendX += 25;
  });
}

export async function generateKPIsCollectionReport(logoBase64?: string): Promise<string> {
  // Fetch all data
  const [invoicesRes, collaboratorsRes, branchesRes, clientsRes] = await Promise.all([
    supabase.from('invoices').select('*').order('issue_date'),
    supabase.from('collaborators').select('id, name, branch_id').eq('is_seller', true).eq('is_active', true),
    supabase.from('branches').select('id, name').eq('is_active', true),
    supabase.from('clients').select('id, name').eq('is_active', true),
  ]);

  if (invoicesRes.error) throw invoicesRes.error;
  
  const invoices = invoicesRes.data as InvoiceData[];
  const collaborators = collaboratorsRes.data as CollaboratorData[];
  const branches = branchesRes.data as BranchData[];
  const clients = clientsRes.data as ClientData[];

  const today = new Date();
  const currentMonthStart = startOfMonth(today);
  const currentMonthEnd = endOfMonth(today);
  const yearStart = startOfYear(today);
  const yearEnd = endOfYear(today);

  // Generate 12 months history
  const monthsHistory: { start: Date; end: Date; label: string }[] = [];
  for (let i = 11; i >= 0; i--) {
    const monthDate = subMonths(today, i);
    monthsHistory.push({
      start: startOfMonth(monthDate),
      end: endOfMonth(monthDate),
      label: format(monthDate, 'MMM', { locale: es }),
    });
  }

  // Calculate all KPIs
  const currentDSO = calculateDSO(invoices, currentMonthStart, currentMonthEnd);
  const dsoHistory = monthsHistory.map(m => ({
    label: m.label,
    value: calculateDSO(invoices, m.start, m.end),
  }));

  const currentEfficiency = calculateEfficiency(invoices, currentMonthStart, currentMonthEnd);
  const efficiencyHistory = monthsHistory.map(m => ({
    label: m.label,
    value: calculateEfficiency(invoices, m.start, m.end),
  }));

  // Initialize PDF
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const formattedDate = format(today, 'dd/MM/yyyy', { locale: es });

  let pageNum = 1;

  // Header function
  const addHeader = () => {
    if (logoBase64) {
      try {
        doc.addImage(logoBase64, 'PNG', margin, 6, 32, 28);
      } catch {
        doc.setTextColor(...primaryColor);
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('POWER TECH', margin, 22);
      }
    }

    doc.setTextColor(...primaryColor);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    const textCenterX = margin + 32 + 10 + (pageWidth - margin - 32 - 10 - margin) / 2;
    doc.text('Reporte KPIs de Cobranza', textCenterX, 14, { align: 'center' });
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Fecha de emisión: ${formattedDate}`, textCenterX, 23, { align: 'center' });

    doc.setDrawColor(200, 200, 200);
    doc.line(margin, 38, pageWidth - margin, 38);

    return 45;
  };

  const addFooter = () => {
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text(`Página ${pageNum}`, pageWidth / 2, pageHeight - 10, { align: 'center' });
  };

  const newPage = () => {
    addFooter();
    doc.addPage();
    pageNum++;
    return addHeader();
  };

  let yPos = addHeader();

  // =====================
  // SECTION 1: DSO (Days Sales Outstanding)
  // =====================
  doc.setFontSize(12);
  doc.setTextColor(...primaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('1. DSO - Periodo Promedio de Cobro (Days Sales Outstanding)', margin, yPos);
  yPos += 8;

  // Current DSO value card
  const dsoBoxWidth = 50;
  const dsoBoxHeight = 25;
  const dsoColor = currentDSO < 35 ? greenColor : currentDSO <= 45 ? yellowColor : redColor;
  
  doc.setFillColor(...(currentDSO < 35 ? lightGreen : currentDSO <= 45 ? lightYellow : lightRed));
  doc.roundedRect(margin, yPos, dsoBoxWidth, dsoBoxHeight, 3, 3, 'F');
  doc.setTextColor(...dsoColor);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(currentDSO.toFixed(1), margin + dsoBoxWidth / 2, yPos + 12, { align: 'center' });
  doc.setFontSize(8);
  doc.text('días (mes actual)', margin + dsoBoxWidth / 2, yPos + 20, { align: 'center' });

  // DSO trend chart
  drawLineChart(doc, dsoHistory, margin + 55, yPos - 5, pageWidth - margin * 2 - 55, 50, {
    title: 'Tendencia DSO - Últimos 12 meses',
    maxValue: 60,
    minValue: 0,
    color: [59, 130, 246],
    showZones: true,
    yLabel: 'DSO (días)',
  });

  yPos += 50;

  // DSO explanation
  doc.setFontSize(8);
  doc.setTextColor(60, 60, 60);
  doc.setFont('helvetica', 'normal');
  const dsoExplanation = 'Mide el número de días que, en promedio, tarda la empresa en recuperar el pago de una venta. Mide liquidez, eficiencia operativa de cobranza y calidad de la cartera.';
  const dsoLines = doc.splitTextToSize(dsoExplanation, pageWidth - margin * 2);
  doc.text(dsoLines, margin, yPos);
  yPos += dsoLines.length * 4 + 5;

  // DSO HIGH explanation
  doc.setFillColor(...lightRed);
  doc.roundedRect(margin, yPos, (pageWidth - margin * 2) / 2 - 5, 35, 2, 2, 'F');
  doc.setTextColor(...redColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('DSO ALTO (Foco Rojo 🚩)', margin + 3, yPos + 6);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(80, 80, 80);
  doc.setFontSize(6);
  const highText = 'Un número alto (>45 días) indica problemas graves:\n• Capital de trabajo atrapado: Estamos financiando gratis a nuestros clientes.\n• Riesgo de incobrabilidad: Entre más tiempo pase sin cobrarse, más probable es que nunca se pague.';
  const highLines = doc.splitTextToSize(highText, (pageWidth - margin * 2) / 2 - 15);
  doc.text(highLines, margin + 3, yPos + 12);

  // DSO LOW explanation
  const lowX = margin + (pageWidth - margin * 2) / 2 + 5;
  doc.setFillColor(...lightGreen);
  doc.roundedRect(lowX, yPos, (pageWidth - margin * 2) / 2 - 5, 35, 2, 2, 'F');
  doc.setTextColor(...greenColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('DSO BAJO (Foco Verde ✅)', lowX + 3, yPos + 6);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(80, 80, 80);
  doc.setFontSize(6);
  const lowText = 'Un número bajo (<35 días, cerca de tus términos de crédito) es lo ideal:\n• Flujo de caja optimizado: El dinero regresa rápido y podemos reinvertirlo.\n• Eficiencia máxima: El proceso de cobro está aceitado y los clientes respetan los acuerdos.';
  const lowLines = doc.splitTextToSize(lowText, (pageWidth - margin * 2) / 2 - 15);
  doc.text(lowLines, lowX + 3, yPos + 12);

  yPos += 42;

  // =====================
  // SECTION 2: Collection Efficiency
  // =====================
  doc.setFontSize(12);
  doc.setTextColor(...primaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('2. Eficiencia de Cobro (CEI - Collection Efficiency Index)', margin, yPos);
  yPos += 8;

  // Current Efficiency value card
  const effColor = currentEfficiency >= 90 ? greenColor : currentEfficiency >= 70 ? yellowColor : redColor;
  
  doc.setFillColor(...(currentEfficiency >= 90 ? lightGreen : currentEfficiency >= 70 ? lightYellow : lightRed));
  doc.roundedRect(margin, yPos, dsoBoxWidth, dsoBoxHeight, 3, 3, 'F');
  doc.setTextColor(...effColor);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(currentEfficiency.toFixed(1) + '%', margin + dsoBoxWidth / 2, yPos + 12, { align: 'center' });
  doc.setFontSize(8);
  doc.text('mes actual', margin + dsoBoxWidth / 2, yPos + 20, { align: 'center' });

  // Efficiency trend chart
  drawLineChart(doc, efficiencyHistory, margin + 55, yPos - 5, pageWidth - margin * 2 - 55, 50, {
    title: 'Tendencia Eficiencia - Últimos 12 meses',
    maxValue: 100,
    minValue: 0,
    color: [34, 197, 94],
  });

  yPos += 50;

  doc.setFontSize(8);
  doc.setTextColor(60, 60, 60);
  doc.setFont('helvetica', 'normal');
  const effExplanation = 'Mide qué tan efectiva fue la gestión de cobranza sobre el dinero que realmente estaba disponible para ser cobrado en el periodo. Mientras más cercano esté a 100%, mejor la labor de cobranza.';
  const effLines = doc.splitTextToSize(effExplanation, pageWidth - margin * 2);
  doc.text(effLines, margin, yPos);
  yPos += effLines.length * 4 + 10;

  // =====================
  // SECTION 3: DSO vs Efficiency Combined Chart
  // =====================
  doc.setFontSize(12);
  doc.setTextColor(...primaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('3. Análisis Comparativo DSO vs Eficiencia de Cobro', margin, yPos);
  yPos += 5;

  drawDualAxisChart(doc, dsoHistory, efficiencyHistory, margin, yPos, pageWidth - margin * 2, 55);
  yPos += 58;

  // Interpretive text
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, yPos, pageWidth - margin * 2, 22, 2, 2, 'F');
  doc.setFontSize(7);
  doc.setTextColor(60, 60, 60);
  doc.setFont('helvetica', 'normal');
  doc.text('Interpretación del gráfico:', margin + 3, yPos + 5);
  doc.text('• Si el DSO sube y el CEI baja: Tenemos una crisis de cobranza.', margin + 3, yPos + 11);
  doc.text('• Si el DSO sube pero el CEI se mantiene alto: Nuestros términos de crédito son muy largos o las ventas bajaron, pero el cobrador es eficiente.', margin + 3, yPos + 17);
  yPos += 28;

  // New page for aging analysis
  yPos = newPage();

  // =====================
  // SECTION 4: Aging Analysis
  // =====================
  doc.setFontSize(12);
  doc.setTextColor(...primaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('4. Antigüedad de Saldos', margin, yPos);
  yPos += 5;

  doc.setFontSize(8);
  doc.setTextColor(60, 60, 60);
  doc.setFont('helvetica', 'normal');
  const agingExplanation = 'Indica si hay sucursales o vendedores con una carga importante de clientes con malas prácticas de pago en su cartera o si el vendedor o sucursal apoyan en el proceso de cobranza o no.';
  const agingLines = doc.splitTextToSize(agingExplanation, pageWidth - margin * 2);
  doc.text(agingLines, margin, yPos + 5);
  yPos += agingLines.length * 4 + 10;

  // Calculate aging by branch
  const pendingInvoices = invoices.filter(inv => inv.payment_status !== 'paid');
  
  const agingByBranch = branches.map(branch => {
    const branchPending = pendingInvoices.filter(inv => inv.branch_id === branch.id);
    const aging = { current: 0, bucket030: 0, bucket3160: 0, bucket6190: 0, bucket90plus: 0 };
    branchPending.forEach(inv => {
      const amt = inv.amount - inv.paid_amount;
      const bucket = getAgingBucket(inv.due_date, today);
      if (bucket === 'current') aging.current += amt;
      else if (bucket === 'bucket030') aging.bucket030 += amt;
      else if (bucket === 'bucket3160') aging.bucket3160 += amt;
      else if (bucket === 'bucket6190') aging.bucket6190 += amt;
      else aging.bucket90plus += amt;
    });
    return { name: branch.name, values: [aging.current, aging.bucket030, aging.bucket3160, aging.bucket6190, aging.bucket90plus] };
  }).filter(b => b.values.reduce((a, b) => a + b, 0) > 0);

  // Draw aging by branch chart
  if (agingByBranch.length > 0) {
    drawBarChart(
      doc,
      agingByBranch,
      ['Vigente', '0-30', '31-60', '61-90', '90+'],
      margin,
      yPos,
      pageWidth - margin * 2,
      55,
      'Antigüedad de Saldos por Sucursal',
      [greenColor, yellowColor, [249, 115, 22], redColor, [127, 29, 29]]
    );
    yPos += 60;
  }

  // Calculate aging by seller
  const agingBySeller = collaborators.map(seller => {
    const sellerPending = pendingInvoices.filter(inv => 
      inv.seller_id === seller.id || inv.collaborator_id === seller.id
    );
    const aging = { current: 0, bucket030: 0, bucket3160: 0, bucket6190: 0, bucket90plus: 0 };
    sellerPending.forEach(inv => {
      const amt = inv.amount - inv.paid_amount;
      const bucket = getAgingBucket(inv.due_date, today);
      if (bucket === 'current') aging.current += amt;
      else if (bucket === 'bucket030') aging.bucket030 += amt;
      else if (bucket === 'bucket3160') aging.bucket3160 += amt;
      else if (bucket === 'bucket6190') aging.bucket6190 += amt;
      else aging.bucket90plus += amt;
    });
    return { 
      name: seller.name, 
      values: [aging.current, aging.bucket030, aging.bucket3160, aging.bucket6190, aging.bucket90plus],
      total: aging.current + aging.bucket030 + aging.bucket3160 + aging.bucket6190 + aging.bucket90plus,
    };
  }).filter(s => s.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 10); // Top 10 sellers

  if (agingBySeller.length > 0) {
    drawBarChart(
      doc,
      agingBySeller,
      ['Vigente', '0-30', '31-60', '61-90', '90+'],
      margin,
      yPos,
      pageWidth - margin * 2,
      55,
      'Antigüedad de Saldos por Vendedor (Top 10)',
      [greenColor, yellowColor, [249, 115, 22], redColor, [127, 29, 29]]
    );
    yPos += 62;
  }

  // =====================
  // SECTION 5: Delinquency Rate by Seller
  // =====================
  doc.setFontSize(12);
  doc.setTextColor(...primaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('5. Tasa de Morosidad por Vendedor', margin, yPos);
  yPos += 8;

  const delinquencyData = collaborators.map(seller => {
    const sellerPending = pendingInvoices.filter(inv => 
      inv.seller_id === seller.id || inv.collaborator_id === seller.id
    );
    let overdueAmt = 0, totalAmt = 0;
    sellerPending.forEach(inv => {
      const amt = inv.amount - inv.paid_amount;
      totalAmt += amt;
      if (isBefore(parseISO(inv.due_date), today)) overdueAmt += amt;
    });
    const rate = totalAmt > 0 ? (overdueAmt / totalAmt) * 100 : 0;
    return { name: seller.name, rate, overdueAmt, totalAmt };
  }).filter(s => s.totalAmt > 0)
    .sort((a, b) => b.rate - a.rate);

  if (delinquencyData.length > 0) {
    autoTable(doc, {
      startY: yPos,
      head: [['Vendedor', 'Cartera Total', 'Cartera Vencida', '% Morosidad']],
      body: delinquencyData.slice(0, 15).map(d => [
        d.name,
        '$' + formatMoney(d.totalAmt),
        '$' + formatMoney(d.overdueAmt),
        d.rate.toFixed(1) + '%',
      ]),
      margin: { left: margin, right: margin },
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: primaryColor, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 50 },
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 3) {
          const rate = parseFloat(data.cell.text[0]);
          if (rate > 50) data.cell.styles.textColor = redColor;
          else if (rate > 30) data.cell.styles.textColor = yellowColor;
          else data.cell.styles.textColor = greenColor;
        }
      },
    });
    yPos = (doc as any).lastAutoTable.finalY + 10;
  }

  // Check if we need a new page
  if (yPos > pageHeight - 80) {
    yPos = newPage();
  }

  // =====================
  // SECTION 6: Client Excess Payment Days
  // =====================
  doc.setFontSize(12);
  doc.setTextColor(...primaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('6. Días Excedentes de Pago por Cliente', margin, yPos);
  yPos += 8;

  // Calculate excess days
  const clientsMap = new Map(clients.map(c => [c.id, c.name]));
  const paidInvoices = invoices.filter(inv => inv.payment_status === 'paid' && inv.collection_date);
  
  const clientPaymentStats: Map<string, { totalExcess: number; count: number; hasActivity: boolean }> = new Map();
  clients.forEach(c => clientPaymentStats.set(c.id, { totalExcess: 0, count: 0, hasActivity: false }));

  paidInvoices.forEach(inv => {
    if (!inv.client_id || !inv.collection_date) return;
    const collDate = parseISO(inv.collection_date);
    if (!isAfter(collDate, yearStart) || isAfter(collDate, yearEnd)) return;

    const issueDate = parseISO(inv.issue_date);
    const dueDate = parseISO(inv.due_date);
    const paymentTerms = differenceInDays(dueDate, issueDate);
    const actualDays = differenceInDays(collDate, issueDate);
    const excess = actualDays - paymentTerms;

    const stats = clientPaymentStats.get(inv.client_id);
    if (stats) {
      stats.totalExcess += excess;
      stats.count++;
      stats.hasActivity = true;
    }
  });

  invoices.forEach(inv => {
    if (!inv.client_id) return;
    const issueDate = parseISO(inv.issue_date);
    if (isAfter(issueDate, yearStart) && !isAfter(issueDate, yearEnd)) {
      const stats = clientPaymentStats.get(inv.client_id);
      if (stats) stats.hasActivity = true;
    }
  });

  const activeClients: { name: string; avgExcess: number; count: number }[] = [];
  const inactiveClients: { name: string }[] = [];

  clientPaymentStats.forEach((stats, clientId) => {
    const name = clientsMap.get(clientId) || 'Desconocido';
    if (stats.hasActivity) {
      const avg = stats.count > 0 ? Math.round(stats.totalExcess / stats.count) : 0;
      activeClients.push({ name, avgExcess: avg, count: stats.count });
    } else {
      inactiveClients.push({ name });
    }
  });

  activeClients.sort((a, b) => b.avgExcess - a.avgExcess);

  if (activeClients.length > 0) {
    autoTable(doc, {
      startY: yPos,
      head: [['Cliente', 'Días Excedentes Promedio', 'Facturas Pagadas']],
      body: activeClients.slice(0, 20).map(c => [
        c.name.length > 40 ? c.name.substring(0, 37) + '...' : c.name,
        c.avgExcess > 0 ? '+' + c.avgExcess + ' días' : c.avgExcess + ' días',
        c.count.toString(),
      ]),
      margin: { left: margin, right: margin },
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: primaryColor, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 80 },
        1: { halign: 'center' },
        2: { halign: 'center' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 1) {
          const text = data.cell.text[0];
          const days = parseInt(text.replace(/[^\d-]/g, ''));
          if (days > 15) data.cell.styles.textColor = redColor;
          else if (days > 5) data.cell.styles.textColor = yellowColor;
          else data.cell.styles.textColor = greenColor;
        }
      },
    });
    yPos = (doc as any).lastAutoTable.finalY + 15;
  }

  // Check if we need a new page for inactive clients
  if (yPos > pageHeight - 60 && inactiveClients.length > 0) {
    yPos = newPage();
  }

  // Inactive clients section
  if (inactiveClients.length > 0) {
    doc.setFontSize(11);
    doc.setTextColor(...primaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text('Clientes Inactivos', margin, yPos);
    yPos += 4;

    doc.setFontSize(7);
    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'normal');
    doc.text('Clientes sin movimientos en el año actual. Considerar para prospección especializada.', margin, yPos + 4);
    yPos += 10;

    const inactiveRows = inactiveClients.slice(0, 30).map(c => [c.name]);
    autoTable(doc, {
      startY: yPos,
      head: [['Nombre del Cliente']],
      body: inactiveRows,
      margin: { left: margin, right: margin },
      styles: { fontSize: 7, cellPadding: 2, textColor: [100, 100, 100] },
      headStyles: { fillColor: [200, 200, 200], textColor: [60, 60, 60], fontStyle: 'bold' },
    });
  }

  // Add footer to last page
  addFooter();

  // Save PDF
  const fileName = `Reporte_KPIs_Cobranza_${format(today, 'yyyy-MM-dd')}.pdf`;
  doc.save(fileName);

  return fileName;
}
