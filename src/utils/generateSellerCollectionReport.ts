import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format, differenceInDays } from 'date-fns';
import { es } from 'date-fns/locale';
import { supabase } from '@/integrations/supabase/client';

interface Invoice {
  id: string;
  invoice_number: string;
  due_date: string;
  amount: number;
  paid_amount: number;
  currency: 'MXN' | 'USD' | 'EUR';
  client_id: string;
  client_name: string;
}

interface ClientAgingData {
  clientId: string;
  clientName: string;
  currency: 'MXN' | 'USD' | 'EUR';
  invoices: {
    invoice_number: string;
    due_date: string;
    amount: number;
    pendingAmount: number;
    agingBucket: 'current' | '0-30' | '31-60' | '61-90' | '90+';
  }[];
  totals: {
    current: number;
    bucket030: number;
    bucket3160: number;
    bucket6190: number;
    bucket90plus: number;
    total: number;
  };
  isCritical: boolean;
}

const getAgingBucket = (dueDate: string, today: Date): 'current' | '0-30' | '31-60' | '61-90' | '90+' => {
  const due = new Date(dueDate + 'T12:00:00');
  const daysOverdue = differenceInDays(today, due);
  
  if (daysOverdue <= 0) return 'current';
  if (daysOverdue <= 30) return '0-30';
  if (daysOverdue <= 60) return '31-60';
  if (daysOverdue <= 90) return '61-90';
  return '90+';
};

export const generateSellerCollectionReport = async (
  sellerId: string,
  sellerName: string,
  logoBase64?: string
): Promise<string> => {
  // Fetch pending invoices for this seller
  const { data: invoicesData, error } = await supabase
    .from('invoices')
    .select(`
      id,
      invoice_number,
      due_date,
      amount,
      paid_amount,
      currency,
      client_id,
      clients!inner(name)
    `)
    .or(`seller_id.eq.${sellerId},collaborator_id.eq.${sellerId}`)
    .neq('payment_status', 'paid')
    .order('client_id')
    .order('due_date');

  if (error) throw error;

  const invoices: Invoice[] = (invoicesData || []).map((inv: any) => ({
    id: inv.id,
    invoice_number: inv.invoice_number,
    due_date: inv.due_date,
    amount: inv.amount,
    paid_amount: inv.paid_amount || 0,
    currency: inv.currency,
    client_id: inv.client_id,
    client_name: inv.clients?.name || 'Cliente desconocido',
  }));

  // Group by client and currency
  const today = new Date();
  const clientCurrencyMap = new Map<string, ClientAgingData>();

  invoices.forEach(inv => {
    const key = `${inv.client_id}-${inv.currency}`;
    const pendingAmount = inv.amount - inv.paid_amount;
    const bucket = getAgingBucket(inv.due_date, today);

    if (!clientCurrencyMap.has(key)) {
      clientCurrencyMap.set(key, {
        clientId: inv.client_id,
        clientName: inv.client_name,
        currency: inv.currency,
        invoices: [],
        totals: { current: 0, bucket030: 0, bucket3160: 0, bucket6190: 0, bucket90plus: 0, total: 0 },
        isCritical: false,
      });
    }

    const data = clientCurrencyMap.get(key)!;
    data.invoices.push({
      invoice_number: inv.invoice_number,
      due_date: inv.due_date,
      amount: inv.amount,
      pendingAmount,
      agingBucket: bucket,
    });

    // Update totals
    data.totals.total += pendingAmount;
    switch (bucket) {
      case 'current': data.totals.current += pendingAmount; break;
      case '0-30': data.totals.bucket030 += pendingAmount; break;
      case '31-60': data.totals.bucket3160 += pendingAmount; break;
      case '61-90': data.totals.bucket6190 += pendingAmount; break;
      case '90+': data.totals.bucket90plus += pendingAmount; break;
    }
  });

  // Calculate critical status (>50% overdue)
  clientCurrencyMap.forEach(data => {
    const overdueAmount = data.totals.bucket030 + data.totals.bucket3160 + data.totals.bucket6190 + data.totals.bucket90plus;
    data.isCritical = data.totals.total > 0 && (overdueAmount / data.totals.total) > 0.5;
  });

  // Group by client (for page organization)
  const clientsMap = new Map<string, { clientName: string; tables: ClientAgingData[] }>();
  clientCurrencyMap.forEach(data => {
    if (!clientsMap.has(data.clientId)) {
      clientsMap.set(data.clientId, { clientName: data.clientName, tables: [] });
    }
    clientsMap.get(data.clientId)!.tables.push(data);
  });

  // Sort tables within each client: MXN first, then USD
  clientsMap.forEach(client => {
    client.tables.sort((a, b) => {
      const order: Record<string, number> = { 'MXN': 0, 'USD': 1, 'EUR': 2 };
      return (order[a.currency] ?? 99) - (order[b.currency] ?? 99);
    });
  });

  // Convert to array sorted by client name
  const clientsArray = Array.from(clientsMap.values()).sort((a, b) => 
    a.clientName.localeCompare(b.clientName)
  );

  // Initialize PDF
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;

  // Colors
  const secondaryColor: [number, number, number] = [29, 54, 60]; // #1d363c
  const criticalColor: [number, number, number] = [220, 53, 69]; // Red
  
  // Column colors
  const greenLight: [number, number, number] = [230, 255, 230]; // Light green for Vigente
  const yellowLight: [number, number, number] = [255, 255, 230]; // Light yellow for 0-30
  const redLight: [number, number, number] = [255, 235, 235]; // Light red for 31-60, 61-90, 90+

  const formattedDate = format(today, 'dd/MM/yyyy', { locale: es });

  // Format currency
  const formatMoney = (amount: number, currency: string): string => {
    if (amount === 0) return '';
    return new Intl.NumberFormat('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const formatPercent = (value: number): string => {
    return `${value.toFixed(1)}%`;
  };

  // Header function (called on each page)
  const addHeader = () => {
    // Logo - positioned on the left with correct aspect ratio
    const logoX = margin;
    const logoY = 6;
    const logoWidth = 32;
    const logoHeight = 28; // More square-like proportion for this logo
    
    if (logoBase64) {
      try {
        doc.addImage(logoBase64, 'PNG', logoX, logoY, logoWidth, logoHeight);
      } catch {
        doc.setTextColor(...secondaryColor);
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('POWER TECH', logoX, 22);
      }
    } else {
      doc.setTextColor(...secondaryColor);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text('POWER TECH', logoX, 22);
    }

    // Text content area starts after logo
    const textStartX = logoX + logoWidth + 10;
    const textCenterX = textStartX + (pageWidth - textStartX - margin) / 2;

    // Title
    doc.setTextColor(...secondaryColor);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Reporte de Cobranza por Vendedor', textCenterX, 14, { align: 'center' });

    // Seller name
    doc.setFontSize(13);
    doc.text(sellerName.toUpperCase(), textCenterX, 23, { align: 'center' });

    // Issue date
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Fecha de emisión: ${formattedDate}`, textCenterX, 31, { align: 'center' });

    // Separator line
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, 38, pageWidth - margin, 38);

    return 45; // Starting Y position after header
  };

  // Footer function
  const addFooter = (pageNum: number, totalPages: number) => {
    const footerY = pageHeight - 10;
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text(`Página ${pageNum} de ${totalPages}`, pageWidth / 2, footerY, { align: 'center' });
  };

  let currentPage = 1;
  let yPosition = addHeader();

  // Calculate height needed for a client (all tables)
  const estimateClientHeight = (tables: ClientAgingData[]): number => {
    let height = 15; // Client header
    tables.forEach(tableData => {
      height += 10; // Currency label + spacing
      if (tableData.isCritical) height += 8;
      // Each row is approximately 8px, plus header and footer rows
      height += (tableData.invoices.length + 3) * 8 + 15;
    });
    return height;
  };

  // Process each client
  clientsArray.forEach((client, clientIndex) => {
    // Calculate total height needed for this client
    const clientHeight = estimateClientHeight(client.tables);
    
    // Check if we need a new page for this entire client
    // If client won't fit entirely, start on new page
    if (yPosition + clientHeight > pageHeight - 30) {
      doc.addPage();
      currentPage++;
      yPosition = addHeader();
    }

    // Client header
    doc.setTextColor(...secondaryColor);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(`Cliente: ${client.clientName}`, margin, yPosition);
    yPosition += 8;

    // Process each currency table for this client
    client.tables.forEach((tableData, tableIndex) => {
      // Currency label
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(80, 80, 80);
      doc.text(`Moneda: ${tableData.currency}`, margin, yPosition);
      yPosition += 5;

      // Critical account warning
      if (tableData.isCritical) {
        doc.setTextColor(...criticalColor);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.text('Cobranza de cuenta crítica.', margin, yPosition);
        yPosition += 5;
      }

      // Prepare table data
      const tableRows: (string | number)[][] = tableData.invoices.map(inv => {
        const row = [
          inv.invoice_number,
          format(new Date(inv.due_date + 'T12:00:00'), 'dd/MM/yyyy'),
          inv.agingBucket === 'current' ? formatMoney(inv.pendingAmount, tableData.currency) : '',
          inv.agingBucket === '0-30' ? formatMoney(inv.pendingAmount, tableData.currency) : '',
          inv.agingBucket === '31-60' ? formatMoney(inv.pendingAmount, tableData.currency) : '',
          inv.agingBucket === '61-90' ? formatMoney(inv.pendingAmount, tableData.currency) : '',
          inv.agingBucket === '90+' ? formatMoney(inv.pendingAmount, tableData.currency) : '',
        ];
        return row;
      });

      // Add totals row
      const totalsRow = [
        '',
        'Total',
        formatMoney(tableData.totals.current, tableData.currency) || '0.00',
        formatMoney(tableData.totals.bucket030, tableData.currency) || '0.00',
        formatMoney(tableData.totals.bucket3160, tableData.currency) || '0.00',
        formatMoney(tableData.totals.bucket6190, tableData.currency) || '0.00',
        formatMoney(tableData.totals.bucket90plus, tableData.currency) || '0.00',
      ];

      // Add percentage row
      const total = tableData.totals.total || 1;
      const percentRow = [
        '',
        '% del total',
        formatPercent((tableData.totals.current / total) * 100),
        formatPercent((tableData.totals.bucket030 / total) * 100),
        formatPercent((tableData.totals.bucket3160 / total) * 100),
        formatPercent((tableData.totals.bucket6190 / total) * 100),
        formatPercent((tableData.totals.bucket90plus / total) * 100),
      ];

      autoTable(doc, {
        startY: yPosition,
        head: [['Factura', 'F. Vencimiento', 'Vigente', '0-30', '31-60', '61-90', '90+']],
        body: [...tableRows, totalsRow, percentRow],
        margin: { left: margin, right: margin },
        styles: {
          fontSize: 8,
          cellPadding: 2,
          lineColor: [200, 200, 200],
          lineWidth: 0.1,
        },
        headStyles: {
          fillColor: [245, 245, 245],
          textColor: secondaryColor,
          fontStyle: 'bold',
          halign: 'center',
        },
        columnStyles: {
          0: { cellWidth: 28 },
          1: { cellWidth: 28, halign: 'center' },
          2: { cellWidth: 24, halign: 'right', fillColor: greenLight }, // Vigente - green
          3: { cellWidth: 24, halign: 'right', fillColor: yellowLight }, // 0-30 - yellow
          4: { cellWidth: 24, halign: 'right', fillColor: redLight }, // 31-60 - red
          5: { cellWidth: 24, halign: 'right', fillColor: redLight }, // 61-90 - red
          6: { cellWidth: 24, halign: 'right', fillColor: redLight }, // 90+ - red
        },
        didParseCell: (data) => {
          // Style totals and percent rows
          const rowCount = tableRows.length;
          if (data.row.index === rowCount || data.row.index === rowCount + 1) {
            data.cell.styles.fontStyle = 'bold';
            if (data.row.index === rowCount) {
              // Keep the column colors for totals row but make background slightly darker
              if (data.column.index === 2) {
                data.cell.styles.fillColor = [210, 245, 210]; // Darker green for total
              } else if (data.column.index === 3) {
                data.cell.styles.fillColor = [245, 245, 200]; // Darker yellow for total
              } else if (data.column.index >= 4) {
                data.cell.styles.fillColor = [245, 215, 215]; // Darker red for total
              } else {
                data.cell.styles.fillColor = [240, 240, 240];
              }
            }
          }
          // Highlight headers with matching colors
          if (data.section === 'head') {
            if (data.column.index === 2) {
              data.cell.styles.fillColor = [210, 245, 210]; // Green header
            } else if (data.column.index === 3) {
              data.cell.styles.fillColor = [255, 255, 200]; // Yellow header
            } else if (data.column.index >= 4) {
              data.cell.styles.fillColor = [255, 220, 220]; // Red header
            }
          }
        },
      });

      yPosition = (doc as any).lastAutoTable.finalY + 12;
    });

    // Add separator after each client
    if (clientIndex < clientsArray.length - 1) {
      doc.setDrawColor(180, 180, 180);
      doc.line(margin, yPosition - 5, pageWidth - margin, yPosition - 5);
    }
  });

  // Add footers to all pages
  const totalPages = doc.internal.pages.length - 1;
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    addFooter(i, totalPages);
  }

  // Save PDF
  const fileName = `RCV_${sellerName.replace(/\s+/g, '_').toUpperCase()}_${format(today, 'yyyy-MM-dd')}.pdf`;
  doc.save(fileName);

  return fileName;
};
