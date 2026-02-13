import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { PeriodSummary } from "@/hooks/usePerformanceData";

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);

const PRIMARY: [number, number, number] = [191, 206, 77];
const SECONDARY: [number, number, number] = [29, 54, 60];
const WHITE: [number, number, number] = [255, 255, 255];
const LIGHT_BG: [number, number, number] = [245, 247, 235];
const RED_TEXT: [number, number, number] = [220, 38, 38];
const GREEN_TEXT: [number, number, number] = [22, 163, 74];

interface ReportOptions {
  summary: PeriodSummary;
  reportType: "branch" | "seller";
  logoBase64?: string;
  primaryColor?: [number, number, number];
  secondaryColor?: [number, number, number];
}

function drawHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  pageLabel: string,
  logoBase64?: string,
  primary = PRIMARY,
  secondary = SECONDARY
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;

  // Header bar
  doc.setFillColor(...secondary);
  doc.rect(0, 0, pageWidth, 28, "F");

  // Logo
  if (logoBase64) {
    try {
      doc.addImage(logoBase64, "PNG", margin, 4, 32, 20);
    } catch { /* ignore */ }
  }

  // Title
  doc.setTextColor(...WHITE);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(title, logoBase64 ? margin + 38 : margin, 14);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(subtitle, logoBase64 ? margin + 38 : margin, 22);

  // Page label badge
  doc.setFillColor(...primary);
  const labelWidth = doc.getTextWidth(pageLabel) + 10;
  doc.roundedRect(pageWidth - margin - labelWidth, 8, labelWidth, 12, 3, 3, "F");
  doc.setTextColor(...secondary);
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.text(pageLabel, pageWidth - margin - labelWidth + 5, 16);

  return 36;
}

function drawFooter(doc: jsPDF, pageNum: number, totalPages: number, secondary = SECONDARY) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...secondary);
  doc.setLineWidth(0.3);
  doc.line(15, pageHeight - 12, pageWidth - 15, pageHeight - 12);
  doc.setFontSize(7);
  doc.setTextColor(120, 120, 120);
  doc.text(`Generado el ${new Date().toLocaleDateString("es-MX")}`, 15, pageHeight - 7);
  doc.text(`Página ${pageNum} de ${totalPages}`, pageWidth - 15, pageHeight - 7, { align: "right" });
}

function drawKPICards(
  doc: jsPDF,
  y: number,
  items: { label: string; value: string; sub?: string; color?: [number, number, number] }[],
  primary = PRIMARY,
  secondary = SECONDARY
) {
  const margin = 15;
  const pageWidth = doc.internal.pageSize.getWidth();
  const usable = pageWidth - margin * 2;
  const cardW = (usable - (items.length - 1) * 4) / items.length;

  items.forEach((item, i) => {
    const x = margin + i * (cardW + 4);
    doc.setFillColor(...LIGHT_BG);
    doc.roundedRect(x, y, cardW, 22, 2, 2, "F");
    doc.setFontSize(7);
    doc.setTextColor(100, 100, 100);
    doc.text(item.label, x + 4, y + 7);
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...(item.color || secondary));
    doc.text(item.value, x + 4, y + 16);
    doc.setFont("helvetica", "normal");
    if (item.sub) {
      doc.setFontSize(6);
      doc.setTextColor(120, 120, 120);
      doc.text(item.sub, x + 4, y + 20);
    }
  });

  return y + 28;
}

// ─── PAGE 1: Estado de Resultados ─────────────────────────────

function drawPage1(doc: jsPDF, s: PeriodSummary, opts: ReportOptions) {
  const primary = opts.primaryColor || PRIMARY;
  const secondary = opts.secondaryColor || SECONDARY;
  const margin = 15;

  let y = drawHeader(doc, "Reporte de Desempeño", `${s.monthName} ${s.year} — ${s.branchName}`, "Estado de Resultados", opts.logoBase64, primary, secondary);

  // KPIs
  y = drawKPICards(doc, y, [
    { label: "Venta Total", value: formatCurrency(s.totalSales) },
    { label: "Utilidad Bruta", value: formatCurrency(s.grossProfit), sub: `Margen: ${s.grossMargin.toFixed(1)}%`, color: s.grossProfit >= 0 ? GREEN_TEXT : RED_TEXT },
    { label: "Gastos Operativos", value: formatCurrency(s.totalExpenses), color: RED_TEXT },
    { label: "Utilidad Neta", value: formatCurrency(s.netProfit), sub: `Margen: ${s.netMargin.toFixed(1)}%`, color: s.netProfit >= 0 ? GREEN_TEXT : RED_TEXT },
  ], primary, secondary);

  // P&L Table
  const product = s.sellers.reduce((a, x) => a + x.productSales, 0);
  const service = s.sellers.reduce((a, x) => a + x.serviceSales, 0);
  const project = s.sellers.reduce((a, x) => a + x.projectSales, 0);

  const pnlRows: any[][] = [];

  pnlRows.push([{ content: "Ventas Totales", styles: { fontStyle: "bold", fillColor: [235, 240, 220] } }, { content: formatCurrency(s.totalSales), styles: { fontStyle: "bold", halign: "right", fillColor: [235, 240, 220] } }, { content: "100%", styles: { fontStyle: "bold", halign: "right", fillColor: [235, 240, 220] } }]);

  if (product > 0) pnlRows.push(["   Productos", { content: formatCurrency(product), styles: { halign: "right" } }, { content: s.totalSales > 0 ? `${((product / s.totalSales) * 100).toFixed(1)}%` : "0%", styles: { halign: "right" } }]);
  if (service > 0) pnlRows.push(["   Servicios", { content: formatCurrency(service), styles: { halign: "right" } }, { content: s.totalSales > 0 ? `${((service / s.totalSales) * 100).toFixed(1)}%` : "0%", styles: { halign: "right" } }]);
  if (project > 0) pnlRows.push(["   Proyectos", { content: formatCurrency(project), styles: { halign: "right" } }, { content: s.totalSales > 0 ? `${((project / s.totalSales) * 100).toFixed(1)}%` : "0%", styles: { halign: "right" } }]);

  pnlRows.push(["(-) Costo de Ventas", { content: formatCurrency(s.totalCost), styles: { halign: "right", textColor: RED_TEXT } }, { content: s.totalSales > 0 ? `${((s.totalCost / s.totalSales) * 100).toFixed(1)}%` : "0%", styles: { halign: "right" } }]);

  pnlRows.push([{ content: "= Utilidad Bruta", styles: { fontStyle: "bold", fillColor: [235, 240, 220] } }, { content: formatCurrency(s.grossProfit), styles: { fontStyle: "bold", halign: "right", textColor: s.grossProfit >= 0 ? GREEN_TEXT : RED_TEXT, fillColor: [235, 240, 220] } }, { content: `${s.grossMargin.toFixed(1)}%`, styles: { fontStyle: "bold", halign: "right", fillColor: [235, 240, 220] } }]);

  pnlRows.push(["(-) Gastos Operativos", { content: formatCurrency(s.totalExpenses), styles: { halign: "right", textColor: RED_TEXT } }, { content: s.totalSales > 0 ? `${((s.totalExpenses / s.totalSales) * 100).toFixed(1)}%` : "0%", styles: { halign: "right" } }]);

  // Expense breakdown by category
  const catMap: Record<string, number> = {};
  s.expensesByCategory.forEach((e) => { catMap[e.category] = (catMap[e.category] || 0) + e.amount; });
  Object.entries(catMap)
    .sort(([, a], [, b]) => b - a)
    .forEach(([cat, amt]) => {
      pnlRows.push([`   ${cat}`, { content: formatCurrency(amt), styles: { halign: "right", fontSize: 7 } }, { content: s.totalSales > 0 ? `${((amt / s.totalSales) * 100).toFixed(1)}%` : "0%", styles: { halign: "right", fontSize: 7 } }]);
    });

  pnlRows.push([{ content: "= Utilidad Neta", styles: { fontStyle: "bold", fillColor: secondary, textColor: WHITE } }, { content: formatCurrency(s.netProfit), styles: { fontStyle: "bold", halign: "right", fillColor: secondary, textColor: s.netProfit >= 0 ? primary : [255, 100, 100] as [number, number, number] } }, { content: `${s.netMargin.toFixed(1)}%`, styles: { fontStyle: "bold", halign: "right", fillColor: secondary, textColor: WHITE } }]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Concepto", "Monto", "% Venta"]],
    body: pnlRows,
    headStyles: { fillColor: secondary, textColor: WHITE, fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 2.5 },
    columnStyles: { 0: { cellWidth: 90 }, 1: { cellWidth: 40 }, 2: { cellWidth: 25 } },
    theme: "grid",
    tableLineColor: [200, 200, 200],
    tableLineWidth: 0.2,
  });

  // Budget comparison if available
  if (s.totalBudget > 0) {
    const tableEndY = (doc as any).lastAutoTable.finalY + 8;
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...secondary);
    doc.text("Cumplimiento de Meta", margin, tableEndY);
    const pctColor = s.budgetPct >= 100 ? GREEN_TEXT : s.budgetPct >= 80 ? [200, 150, 0] as [number, number, number] : RED_TEXT;

    drawKPICards(doc, tableEndY + 3, [
      { label: "Meta", value: formatCurrency(s.totalBudget) },
      { label: "Venta Real", value: formatCurrency(s.totalSales) },
      { label: "Cumplimiento", value: `${s.budgetPct.toFixed(0)}%`, color: pctColor },
    ], primary, secondary);
  }

  drawFooter(doc, 1, 3, secondary);
}

// ─── PAGE 2: Ventas y Metas ──────────────────────────────────

function drawPage2(doc: jsPDF, s: PeriodSummary, opts: ReportOptions) {
  doc.addPage();
  const primary = opts.primaryColor || PRIMARY;
  const secondary = opts.secondaryColor || SECONDARY;
  const margin = 15;
  const pageWidth = doc.internal.pageSize.getWidth();

  let y = drawHeader(doc, "Reporte de Desempeño", `${s.monthName} ${s.year} — ${s.branchName}`, "Ventas y Metas", opts.logoBase64, primary, secondary);

  // KPIs
  y = drawKPICards(doc, y, [
    { label: "Meta Total", value: s.totalBudget > 0 ? formatCurrency(s.totalBudget) : "N/A" },
    { label: "Venta Actual", value: formatCurrency(s.totalSales) },
    { label: "Cumplimiento", value: s.totalBudget > 0 ? `${s.budgetPct.toFixed(0)}%` : "N/A", color: s.budgetPct >= 100 ? GREEN_TEXT : s.budgetPct >= 80 ? [200, 150, 0] as [number, number, number] : RED_TEXT },
  ], primary, secondary);

  // Seller performance table
  const sellers = s.sellers.filter((x) => x.sellerId !== null);

  const sellerRows = sellers.map((sel) => [
    sel.sellerName,
    { content: formatCurrency(sel.totalSales), styles: { halign: "right" as const } },
    { content: sel.budget > 0 ? formatCurrency(sel.budget) : "N/A", styles: { halign: "right" as const } },
    { content: sel.budget > 0 ? `${sel.budgetPct.toFixed(0)}%` : "—", styles: { halign: "right" as const, textColor: sel.budgetPct >= 100 ? GREEN_TEXT : sel.budgetPct >= 80 ? [200, 150, 0] as [number, number, number] : RED_TEXT } },
    { content: formatCurrency(sel.grossProfit), styles: { halign: "right" as const, textColor: sel.grossProfit >= 0 ? GREEN_TEXT : RED_TEXT } },
    { content: `${sel.margin.toFixed(1)}%`, styles: { halign: "right" as const } },
  ]);

  // Total row
  const totalBudget = sellers.reduce((a, x) => a + x.budget, 0);
  const totalSales = sellers.reduce((a, x) => a + x.totalSales, 0);
  const totalProfit = sellers.reduce((a, x) => a + x.grossProfit, 0);
  sellerRows.push([
    { content: "TOTAL", styles: { fontStyle: "bold" as const, fillColor: LIGHT_BG } },
    { content: formatCurrency(totalSales), styles: { halign: "right" as const, fontStyle: "bold" as const, fillColor: LIGHT_BG } },
    { content: totalBudget > 0 ? formatCurrency(totalBudget) : "N/A", styles: { halign: "right" as const, fontStyle: "bold" as const, fillColor: LIGHT_BG } },
    { content: totalBudget > 0 ? `${((totalSales / totalBudget) * 100).toFixed(0)}%` : "—", styles: { halign: "right" as const, fontStyle: "bold" as const, fillColor: LIGHT_BG } },
    { content: formatCurrency(totalProfit), styles: { halign: "right" as const, fontStyle: "bold" as const, fillColor: LIGHT_BG } },
    { content: totalSales > 0 ? `${((totalProfit / totalSales) * 100).toFixed(1)}%` : "0%", styles: { halign: "right" as const, fontStyle: "bold" as const, fillColor: LIGHT_BG } },
  ] as any);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Vendedor", "Venta", "Meta", "Cumpl.", "Utilidad", "Margen"]],
    body: sellerRows,
    headStyles: { fillColor: secondary, textColor: WHITE, fontSize: 7 },
    styles: { fontSize: 7, cellPadding: 2 },
    theme: "grid",
    tableLineColor: [200, 200, 200],
    tableLineWidth: 0.2,
  });

  // Sales by type breakdown (visual bar)
  const afterTable = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...secondary);
  doc.text("Composición de Ventas", margin, afterTable);

  const product = s.sellers.reduce((a, x) => a + x.productSales, 0);
  const service = s.sellers.reduce((a, x) => a + x.serviceSales, 0);
  const project = s.sellers.reduce((a, x) => a + x.projectSales, 0);
  const total = product + service + project;

  if (total > 0) {
    const barY = afterTable + 5;
    const barW = pageWidth - margin * 2;
    const barH = 10;

    const pctProduct = product / total;
    const pctService = service / total;

    // Product bar
    doc.setFillColor(...primary);
    doc.rect(margin, barY, barW * pctProduct, barH, "F");

    // Service bar
    doc.setFillColor(42, 138, 110);
    doc.rect(margin + barW * pctProduct, barY, barW * pctService, barH, "F");

    // Project bar
    doc.setFillColor(99, 102, 241);
    const projStart = margin + barW * (pctProduct + pctService);
    doc.rect(projStart, barY, barW * (1 - pctProduct - pctService), barH, "F");

    // Legend
    const legendY = barY + barH + 8;
    const items = [
      { label: `Producto: ${formatCurrency(product)} (${(pctProduct * 100).toFixed(0)}%)`, color: primary },
      { label: `Servicio: ${formatCurrency(service)} (${(pctService * 100).toFixed(0)}%)`, color: [42, 138, 110] as [number, number, number] },
      { label: `Proyecto: ${formatCurrency(project)} (${((project / total) * 100).toFixed(0)}%)`, color: [99, 102, 241] as [number, number, number] },
    ].filter((_, i) => [product, service, project][i] > 0);

    doc.setFontSize(7);
    let lx = margin;
    items.forEach((item) => {
      doc.setFillColor(...item.color);
      doc.rect(lx, legendY - 3, 4, 4, "F");
      doc.setTextColor(60, 60, 60);
      doc.text(item.label, lx + 6, legendY);
      lx += doc.getTextWidth(item.label) + 14;
    });
  }

  drawFooter(doc, 2, 3, secondary);
}

// ─── PAGE 3: Gastos ──────────────────────────────────────────

function drawPage3(doc: jsPDF, s: PeriodSummary, opts: ReportOptions) {
  doc.addPage();
  const primary = opts.primaryColor || PRIMARY;
  const secondary = opts.secondaryColor || SECONDARY;
  const margin = 15;

  let y = drawHeader(doc, "Reporte de Desempeño", `${s.monthName} ${s.year} — ${s.branchName}`, "Control de Gastos", opts.logoBase64, primary, secondary);

  // KPIs
  const sellerExpTotal = Object.values(s.sellerExpenses).reduce((a, b) => a + b, 0);
  y = drawKPICards(doc, y, [
    { label: "Gastos Totales", value: formatCurrency(s.totalExpenses), sub: s.totalSales > 0 ? `${((s.totalExpenses / s.totalSales) * 100).toFixed(1)}% de la venta` : "" },
    { label: "Gastos Generales", value: formatCurrency(s.generalExpenses) },
    { label: "Gastos de Vendedores", value: formatCurrency(sellerExpTotal) },
  ], primary, secondary);

  // Category expense table
  const catMap: Record<string, { total: number; subs: Record<string, number> }> = {};
  s.expensesByCategory.forEach((e) => {
    if (!catMap[e.category]) catMap[e.category] = { total: 0, subs: {} };
    catMap[e.category].total += e.amount;
    const subKey = e.subcategory || "General";
    catMap[e.category].subs[subKey] = (catMap[e.category].subs[subKey] || 0) + e.amount;
  });

  const categories = Object.entries(catMap).sort(([, a], [, b]) => b.total - a.total);

  const catRows: any[][] = [];
  categories.forEach(([cat, data]) => {
    catRows.push([
      { content: cat, styles: { fontStyle: "bold", fillColor: LIGHT_BG } },
      { content: formatCurrency(data.total), styles: { halign: "right", fontStyle: "bold", fillColor: LIGHT_BG } },
      { content: s.totalExpenses > 0 ? `${((data.total / s.totalExpenses) * 100).toFixed(1)}%` : "0%", styles: { halign: "right", fontStyle: "bold", fillColor: LIGHT_BG } },
    ]);
    Object.entries(data.subs)
      .sort(([, a], [, b]) => b - a)
      .forEach(([sub, amt]) => {
        catRows.push([
          `   ${sub}`,
          { content: formatCurrency(amt), styles: { halign: "right" } },
          { content: s.totalExpenses > 0 ? `${((amt / s.totalExpenses) * 100).toFixed(1)}%` : "0%", styles: { halign: "right" } },
        ]);
      });
  });

  catRows.push([
    { content: "TOTAL GASTOS", styles: { fontStyle: "bold", fillColor: secondary, textColor: WHITE } },
    { content: formatCurrency(s.totalExpenses), styles: { halign: "right", fontStyle: "bold", fillColor: secondary, textColor: primary } },
    { content: "100%", styles: { halign: "right", fontStyle: "bold", fillColor: secondary, textColor: WHITE } },
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Categoría / Subcategoría", "Monto", "% Total"]],
    body: catRows,
    headStyles: { fillColor: secondary, textColor: WHITE, fontSize: 7 },
    styles: { fontSize: 7, cellPadding: 2 },
    theme: "grid",
    tableLineColor: [200, 200, 200],
    tableLineWidth: 0.2,
  });

  // Seller expense breakdown
  const sellerExpEntries = Object.entries(s.sellerExpenses);
  if (sellerExpEntries.length > 0) {
    const afterY = (doc as any).lastAutoTable.finalY + 10;
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...secondary);
    doc.text("Gastos por Vendedor", margin, afterY);

    const sellerRows = sellerExpEntries
      .map(([sellerId, amount]) => {
        const seller = s.sellers.find((x) => x.sellerId === sellerId);
        return {
          name: seller?.sellerName || "Desconocido",
          amount,
          sales: seller?.totalSales || 0,
          pct: seller && seller.totalSales > 0 ? (amount / seller.totalSales) * 100 : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount);

    autoTable(doc, {
      startY: afterY + 4,
      margin: { left: margin, right: margin },
      head: [["Vendedor", "Gastos", "Ventas", "% Gasto/Venta"]],
      body: sellerRows.map((r) => [
        r.name,
        { content: formatCurrency(r.amount), styles: { halign: "right" as const } },
        { content: formatCurrency(r.sales), styles: { halign: "right" as const } },
        { content: `${r.pct.toFixed(1)}%`, styles: { halign: "right" as const, textColor: (r.pct <= 15 ? GREEN_TEXT : r.pct <= 30 ? [200, 150, 0] as [number, number, number] : RED_TEXT) } },
      ]),
      headStyles: { fillColor: secondary, textColor: WHITE, fontSize: 7 },
      styles: { fontSize: 7, cellPadding: 2 },
      theme: "grid",
      tableLineColor: [200, 200, 200],
      tableLineWidth: 0.2,
    });
  }

  drawFooter(doc, 3, 3, secondary);
}

// ─── MAIN EXPORT ─────────────────────────────────────────────

export async function generatePerformanceReport(opts: ReportOptions): Promise<void> {
  const doc = new jsPDF();
  const { summary } = opts;

  drawPage1(doc, summary, opts);
  drawPage2(doc, summary, opts);
  drawPage3(doc, summary, opts);

  const prefix = opts.reportType === "seller" ? "Vendedor" : "Sucursal";
  const safeName = summary.branchName.replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s]/g, "").trim().replace(/\s+/g, "_");
  doc.save(`Desempeno_${prefix}_${safeName}_${summary.monthName}_${summary.year}.pdf`);
}
