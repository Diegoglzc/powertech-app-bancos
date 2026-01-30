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

interface SellerData {
  sellerId: string;
  sellerName: string;
  branchName: string;
  clients: Map<string, ClientAgingData>;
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

export const generateGeneralCollectionReport = async (
  logoBase64?: string,
  branchFilter?: string // Optional: filter by specific branch
): Promise<string> => {
  // Fetch all pending invoices with seller and branch info
  let query = supabase
    .from('invoices')
    .select(`
      id,
      invoice_number,
      due_date,
      amount,
      paid_amount,
      currency,
      client_id,
      clients!inner(name),
      seller_id,
      collaborator_id,
      collaborators!invoices_seller_id_fkey(id, name, branch_id, branches(name))
    `)
    .neq('payment_status', 'paid')
    .order('due_date');

  if (branchFilter) {
    query = query.eq('branch_id', branchFilter);
  }

  const { data: invoicesData, error } = await query;

  if (error) throw error;

  const today = new Date();
  
  // Group invoices by seller
  const sellersMap = new Map<string, SellerData>();

  (invoicesData || []).forEach((inv: any) => {
    const sellerId = inv.seller_id || inv.collaborator_id;
    if (!sellerId) return;

    const sellerInfo = inv.collaborators;
    if (!sellerInfo) return;

    const sellerKey = sellerId;
    
    if (!sellersMap.has(sellerKey)) {
      sellersMap.set(sellerKey, {
        sellerId,
        sellerName: sellerInfo.name || 'Vendedor desconocido',
        branchName: sellerInfo.branches?.name || 'Sin sucursal',
        clients: new Map(),
      });
    }

    const sellerData = sellersMap.get(sellerKey)!;
    const clientId = inv.client_id;
    const clientName = inv.clients?.name || 'Cliente desconocido';
    const currency = inv.currency as 'MXN' | 'USD' | 'EUR';
    const clientKey = `${clientId}-${currency}`;

    const pendingAmount = inv.amount - (inv.paid_amount || 0);
    const bucket = getAgingBucket(inv.due_date, today);

    if (!sellerData.clients.has(clientKey)) {
      sellerData.clients.set(clientKey, {
        clientId,
        clientName,
        currency,
        invoices: [],
        totals: { current: 0, bucket030: 0, bucket3160: 0, bucket6190: 0, bucket90plus: 0, total: 0 },
        isCritical: false,
      });
    }

    const clientData = sellerData.clients.get(clientKey)!;
    clientData.invoices.push({
      invoice_number: inv.invoice_number,
      due_date: inv.due_date,
      amount: inv.amount,
      pendingAmount,
      agingBucket: bucket,
    });

    clientData.totals.total += pendingAmount;
    switch (bucket) {
      case 'current': clientData.totals.current += pendingAmount; break;
      case '0-30': clientData.totals.bucket030 += pendingAmount; break;
      case '31-60': clientData.totals.bucket3160 += pendingAmount; break;
      case '61-90': clientData.totals.bucket6190 += pendingAmount; break;
      case '90+': clientData.totals.bucket90plus += pendingAmount; break;
    }
  });

  // Calculate critical status for each client
  sellersMap.forEach(seller => {
    seller.clients.forEach(client => {
      const overdueAmount = client.totals.bucket030 + client.totals.bucket3160 + client.totals.bucket6190 + client.totals.bucket90plus;
      client.isCritical = client.totals.total > 0 && (overdueAmount / client.totals.total) > 0.5;
    });
  });

  // Sort sellers: Torreón first, then alphabetically by branch name, then by seller name within branch
  const sortedSellers = Array.from(sellersMap.values()).sort((a, b) => {
    // Torreón goes first
    const aTorreon = a.branchName.toLowerCase().includes('torreón') || a.branchName.toLowerCase().includes('torreon');
    const bTorreon = b.branchName.toLowerCase().includes('torreón') || b.branchName.toLowerCase().includes('torreon');
    
    if (aTorreon && !bTorreon) return -1;
    if (!aTorreon && bTorreon) return 1;
    
    // Then sort by branch name alphabetically
    const branchCompare = a.branchName.localeCompare(b.branchName);
    if (branchCompare !== 0) return branchCompare;
    
    // Then by seller name within the same branch
    return a.sellerName.localeCompare(b.sellerName);
  });

  // Initialize PDF
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;

  // Colors
  const secondaryColor: [number, number, number] = [29, 54, 60]; // #1d363c
  const criticalColor: [number, number, number] = [220, 53, 69]; // Red
  
  // Column colors
  const greenLight: [number, number, number] = [230, 255, 230];
  const yellowLight: [number, number, number] = [255, 255, 230];
  const redLight: [number, number, number] = [255, 235, 235];

  const formattedDate = format(today, 'dd/MM/yyyy', { locale: es });

  const formatMoney = (amount: number): string => {
    if (amount === 0) return '';
    return new Intl.NumberFormat('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const formatPercent = (value: number): string => {
    return `${value.toFixed(1)}%`;
  };

  let currentPage = 1;
  let yPosition = margin;
  let isFirstSeller = true;

  // Header function for each seller section
  const addSellerHeader = (sellerData: SellerData) => {
    // Logo - positioned on the left
    const logoX = margin;
    const logoY = 6;
    const logoWidth = 32;
    const logoHeight = 28;
    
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

    const textStartX = logoX + logoWidth + 10;
    const textCenterX = textStartX + (pageWidth - textStartX - margin) / 2;

    // Title
    doc.setTextColor(...secondaryColor);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(branchFilter ? 'Reporte de Cobranza por Sucursal' : 'Reporte General de Cobranza', textCenterX, 14, { align: 'center' });

    // Seller name with branch
    doc.setFontSize(13);
    doc.text(`${sellerData.branchName.toUpperCase()} - ${sellerData.sellerName.toUpperCase()}`, textCenterX, 23, { align: 'center' });

    // Issue date
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Fecha de emisión: ${formattedDate}`, textCenterX, 31, { align: 'center' });

    // Separator line
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, 38, pageWidth - margin, 38);

    return 45;
  };

  const addFooter = (pageNum: number, totalPages: number) => {
    const footerY = pageHeight - 10;
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text(`Página ${pageNum} de ${totalPages}`, pageWidth / 2, footerY, { align: 'center' });
  };

  // Process each seller
  sortedSellers.forEach((sellerData) => {
    // Always start each seller on a new page (except the first one)
    if (!isFirstSeller) {
      doc.addPage();
      currentPage++;
    }
    isFirstSeller = false;

    yPosition = addSellerHeader(sellerData);

    // Group clients by client name for this seller
    const clientsGrouped = new Map<string, { clientName: string; tables: ClientAgingData[] }>();
    sellerData.clients.forEach((data) => {
      if (!clientsGrouped.has(data.clientId)) {
        clientsGrouped.set(data.clientId, { clientName: data.clientName, tables: [] });
      }
      clientsGrouped.get(data.clientId)!.tables.push(data);
    });

    // Sort tables within each client: MXN first, then USD
    clientsGrouped.forEach(client => {
      client.tables.sort((a, b) => {
        const order: Record<string, number> = { 'MXN': 0, 'USD': 1, 'EUR': 2 };
        return (order[a.currency] ?? 99) - (order[b.currency] ?? 99);
      });
    });

    // Convert to array sorted by client name
    const clientsArray = Array.from(clientsGrouped.values()).sort((a, b) => 
      a.clientName.localeCompare(b.clientName)
    );

    // Estimate height for a client
    const estimateClientHeight = (tables: ClientAgingData[]): number => {
      let height = 15;
      tables.forEach(tableData => {
        height += 10;
        if (tableData.isCritical) height += 8;
        height += (tableData.invoices.length + 3) * 8 + 15;
      });
      return height;
    };

    // Process each client
    clientsArray.forEach((client, clientIndex) => {
      const clientHeight = estimateClientHeight(client.tables);
      
      if (yPosition + clientHeight > pageHeight - 30) {
        doc.addPage();
        currentPage++;
        yPosition = addSellerHeader(sellerData);
      }

      // Client header
      doc.setTextColor(...secondaryColor);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(`Cliente: ${client.clientName}`, margin, yPosition);
      yPosition += 8;

      // Process each currency table for this client
      client.tables.forEach((tableData) => {
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(80, 80, 80);
        doc.text(`Moneda: ${tableData.currency}`, margin, yPosition);
        yPosition += 5;

        if (tableData.isCritical) {
          doc.setTextColor(...criticalColor);
          doc.setFontSize(10);
          doc.setFont('helvetica', 'bold');
          doc.text('Cobranza de cuenta crítica.', margin, yPosition);
          yPosition += 5;
        }

        const tableRows: (string | number)[][] = tableData.invoices.map(inv => [
          inv.invoice_number,
          format(new Date(inv.due_date + 'T12:00:00'), 'dd/MM/yyyy'),
          inv.agingBucket === 'current' ? formatMoney(inv.pendingAmount) : '',
          inv.agingBucket === '0-30' ? formatMoney(inv.pendingAmount) : '',
          inv.agingBucket === '31-60' ? formatMoney(inv.pendingAmount) : '',
          inv.agingBucket === '61-90' ? formatMoney(inv.pendingAmount) : '',
          inv.agingBucket === '90+' ? formatMoney(inv.pendingAmount) : '',
        ]);

        const totalsRow = [
          '',
          'Total',
          formatMoney(tableData.totals.current) || '0.00',
          formatMoney(tableData.totals.bucket030) || '0.00',
          formatMoney(tableData.totals.bucket3160) || '0.00',
          formatMoney(tableData.totals.bucket6190) || '0.00',
          formatMoney(tableData.totals.bucket90plus) || '0.00',
        ];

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
            2: { cellWidth: 24, halign: 'right', fillColor: greenLight },
            3: { cellWidth: 24, halign: 'right', fillColor: yellowLight },
            4: { cellWidth: 24, halign: 'right', fillColor: redLight },
            5: { cellWidth: 24, halign: 'right', fillColor: redLight },
            6: { cellWidth: 24, halign: 'right', fillColor: redLight },
          },
          didParseCell: (data) => {
            const rowCount = tableRows.length;
            if (data.row.index === rowCount || data.row.index === rowCount + 1) {
              data.cell.styles.fontStyle = 'bold';
              if (data.row.index === rowCount) {
                if (data.column.index === 2) {
                  data.cell.styles.fillColor = [210, 245, 210];
                } else if (data.column.index === 3) {
                  data.cell.styles.fillColor = [245, 245, 200];
                } else if (data.column.index >= 4) {
                  data.cell.styles.fillColor = [245, 215, 215];
                } else {
                  data.cell.styles.fillColor = [240, 240, 240];
                }
              }
            }
            if (data.section === 'head') {
              if (data.column.index === 2) {
                data.cell.styles.fillColor = [210, 245, 210];
              } else if (data.column.index === 3) {
                data.cell.styles.fillColor = [255, 255, 200];
              } else if (data.column.index >= 4) {
                data.cell.styles.fillColor = [255, 220, 220];
              }
            }
          },
        });

        yPosition = (doc as any).lastAutoTable.finalY + 12;
      });

      if (clientIndex < clientsArray.length - 1) {
        doc.setDrawColor(180, 180, 180);
        doc.line(margin, yPosition - 5, pageWidth - margin, yPosition - 5);
      }
    });
  });

  // Add footers to all pages
  const totalPages = doc.internal.pages.length - 1;
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    addFooter(i, totalPages);
  }

  // Save PDF
  const reportType = branchFilter ? 'RCS' : 'RGC';
  const fileName = `${reportType}_${format(today, 'yyyy-MM-dd')}.pdf`;
  doc.save(fileName);

  return fileName;
};
