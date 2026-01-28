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
}

type InvoiceStatus = 'vigente' | 'por_vencer' | 'vencida';

interface InvoiceWithStatus extends Invoice {
  pendingAmount: number;
  daysToExpiry: number;
  status: InvoiceStatus;
}

const getInvoiceStatus = (daysToExpiry: number): InvoiceStatus => {
  // Days to expiry is negative if the invoice is still within due date
  // Positive if overdue
  if (daysToExpiry > 0) return 'vencida';
  if (daysToExpiry >= -7) return 'por_vencer';
  return 'vigente'; // <= -8 days
};

const getStatusLabel = (status: InvoiceStatus): string => {
  switch (status) {
    case 'vigente': return 'Vigente';
    case 'por_vencer': return 'Por Vencer';
    case 'vencida': return 'Vencida';
  }
};

export const generateClientAccountStatement = async (
  clientId: string,
  clientName: string,
  logoBase64?: string
): Promise<string> => {
  // Fetch pending invoices for this client
  const { data: invoicesData, error } = await supabase
    .from('invoices')
    .select(`
      id,
      invoice_number,
      due_date,
      amount,
      paid_amount,
      currency
    `)
    .eq('client_id', clientId)
    .neq('payment_status', 'paid')
    .order('due_date', { ascending: false });

  if (error) throw error;

  const today = new Date();

  // Process invoices and calculate status
  const processedInvoices: InvoiceWithStatus[] = (invoicesData || []).map((inv: any) => {
    const dueDate = new Date(inv.due_date + 'T12:00:00');
    const daysToExpiry = differenceInDays(today, dueDate);
    const pendingAmount = inv.amount - (inv.paid_amount || 0);
    
    return {
      id: inv.id,
      invoice_number: inv.invoice_number,
      due_date: inv.due_date,
      amount: inv.amount,
      paid_amount: inv.paid_amount || 0,
      currency: inv.currency,
      pendingAmount,
      daysToExpiry,
      status: getInvoiceStatus(daysToExpiry),
    };
  });

  // Split by currency and sort (from less overdue to more overdue = newer due dates first)
  const mxnInvoices = processedInvoices
    .filter(inv => inv.currency === 'MXN')
    .sort((a, b) => a.daysToExpiry - b.daysToExpiry); // Less overdue first (negative = newer due dates)

  const usdInvoices = processedInvoices
    .filter(inv => inv.currency === 'USD')
    .sort((a, b) => a.daysToExpiry - b.daysToExpiry);

  // Initialize PDF
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;

  // Colors
  const secondaryColor: [number, number, number] = [29, 54, 60]; // #1d363c
  
  // Row status colors (light tones)
  const greenLight: [number, number, number] = [230, 255, 230]; // Vigente
  const yellowLight: [number, number, number] = [255, 255, 230]; // Por Vencer
  const redLight: [number, number, number] = [255, 235, 235]; // Vencida

  const formattedDate = format(today, 'dd/MM/yyyy', { locale: es });

  // Format currency
  const formatMoney = (amount: number): string => {
    return new Intl.NumberFormat('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  // Calculate totals for a currency
  const calculateTotals = (invoices: InvoiceWithStatus[]) => {
    const totalOwed = invoices.reduce((sum, inv) => sum + inv.pendingAmount, 0);
    const totalOverdue = invoices
      .filter(inv => inv.status === 'vencida')
      .reduce((sum, inv) => sum + inv.pendingAmount, 0);
    return { totalOwed, totalOverdue };
  };

  // Get row color based on status
  const getRowColor = (status: InvoiceStatus): [number, number, number] => {
    switch (status) {
      case 'vigente': return greenLight;
      case 'por_vencer': return yellowLight;
      case 'vencida': return redLight;
    }
  };

  // Header function
  const addHeader = () => {
    // Logo - positioned on the left with correct aspect ratio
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

    // Text content area starts after logo
    const textStartX = logoX + logoWidth + 10;
    const textCenterX = textStartX + (pageWidth - textStartX - margin) / 2;

    // Title
    doc.setTextColor(...secondaryColor);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Estado de cuenta', textCenterX, 14, { align: 'center' });

    // Client name
    doc.setFontSize(13);
    doc.text(clientName.toUpperCase(), textCenterX, 23, { align: 'center' });

    // Issue date
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Fecha de emisión: ${formattedDate}`, textCenterX, 31, { align: 'center' });

    // Separator line
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, 38, pageWidth - margin, 38);

    return 45; // Starting Y position after header
  };

  // Add bank accounts footer - FIXED at bottom of first page only
  const addBankAccountsFooter = () => {
    // Delete any extra pages first
    while (doc.getNumberOfPages() > 1) {
      doc.deletePage(2);
    }
    
    // Make sure we're on page 1
    doc.setPage(1);
    
    const footerStartY = pageHeight - 42; // Position at bottom of page
    
    // Title
    doc.setTextColor(...secondaryColor);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('NUESTRAS CUENTAS BANCARIAS', pageWidth / 2, footerStartY, { align: 'center' });

    // Bank accounts table data - draw directly without autoTable to avoid page breaks
    const bankData = [
      ['Moneda', 'Banco', 'Sucursal', 'Suc.', 'Cuenta', 'CLABE'],
      ['M.N.', 'BANAMEX', 'LEÓN', '7010', '3334002', '002 060 701 033 340 029'],
      ['', 'BANCOMER', 'TORREÓN', '', '0143498964', '012 060 001 434 989 643'],
      ['', 'BANAMEX', 'TORREÓN', '4147', '72 898', '002 060 414 700 728 986'],
      ['DLLS', 'BANAMEX', 'TORREÓN', '4147', '900 0504', '002 060 414 790 005 046'],
    ];

    const tableStartY = footerStartY + 4;
    const rowHeight = 6;
    const colWidths = [22, 28, 28, 18, 28, 56];
    const tableWidth = colWidths.reduce((a, b) => a + b, 0);
    const tableStartX = (pageWidth - tableWidth) / 2;

    let currentY = tableStartY;

    bankData.forEach((row, rowIndex) => {
      let currentX = tableStartX;
      const isHeader = rowIndex === 0;

      row.forEach((cell, colIndex) => {
        const cellWidth = colWidths[colIndex];
        
        // Draw cell background
        if (isHeader) {
          doc.setFillColor(245, 245, 245);
        } else {
          doc.setFillColor(255, 255, 255);
        }
        doc.rect(currentX, currentY, cellWidth, rowHeight, 'F');
        
        // Draw cell border
        doc.setDrawColor(100, 100, 100);
        doc.setLineWidth(0.2);
        doc.rect(currentX, currentY, cellWidth, rowHeight, 'S');
        
        // Draw cell text
        doc.setFontSize(7);
        doc.setFont('helvetica', isHeader ? 'bold' : 'normal');
        doc.setTextColor(...secondaryColor);
        doc.text(cell, currentX + cellWidth / 2, currentY + rowHeight / 2 + 1.5, { align: 'center' });
        
        currentX += cellWidth;
      });

      currentY += rowHeight;
    });
  };

  // Start building PDF
  let yPosition = addHeader();

  // MXN Invoices Table
  if (mxnInvoices.length > 0) {
    doc.setTextColor(...secondaryColor);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Facturas en MXN', margin, yPosition);
    yPosition += 5;

    // Calculate totals for summary rows
    const mxnTotals = calculateTotals(mxnInvoices);

    // Create invoice rows (without summary rows - we'll add them separately)
    const mxnInvoiceRows = mxnInvoices.map(inv => [
      inv.invoice_number,
      format(new Date(inv.due_date + 'T12:00:00'), 'dd/MM/yyyy'),
      inv.daysToExpiry.toString(),
      getStatusLabel(inv.status),
      formatMoney(inv.pendingAmount),
    ]);

    // Add summary rows with merged cells (empty cells for columns 0-2)
    const mxnTableRows = [
      ...mxnInvoiceRows,
      ['', '', '', 'Saldo total adeudado:', formatMoney(mxnTotals.totalOwed)],
      ['', '', '', 'Saldo total vencido:', formatMoney(mxnTotals.totalOverdue)]
    ];

    autoTable(doc, {
      startY: yPosition,
      head: [['Factura', 'Fecha Vencimiento', 'Días Venc.', 'Status', 'Saldo']],
      body: mxnTableRows,
      margin: { left: margin, right: margin },
      tableWidth: 'auto',
      styles: {
        fontSize: 8,
        cellPadding: 1.5,
        lineColor: [200, 200, 200],
        lineWidth: 0.1,
        halign: 'center',
      },
      headStyles: {
        fillColor: [245, 245, 245],
        textColor: secondaryColor,
        fontStyle: 'bold',
        halign: 'center',
        cellPadding: 2,
      },
      didParseCell: (data) => {
        if (data.section === 'body') {
          const rowIndex = data.row.index;
          const invoiceCount = mxnInvoices.length;
          
          // Summary rows (last 2 rows)
          if (rowIndex >= invoiceCount) {
            if (data.column.index === 3 || data.column.index === 4) {
              data.cell.styles.fillColor = [240, 240, 240];
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.halign = 'center'; // Center both label and value
            } else {
              data.cell.styles.fillColor = [255, 255, 255];
              data.cell.styles.lineWidth = 0;
            }
          } else {
            // Regular invoice rows
            const status = mxnInvoices[rowIndex]?.status;
            if (status) {
              data.cell.styles.fillColor = getRowColor(status);
            }
          }
        }
      },
    });

    yPosition = (doc as any).lastAutoTable.finalY + 8;
  }

  // USD Invoices Table
  if (usdInvoices.length > 0) {
    doc.setTextColor(...secondaryColor);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Facturas en USD', margin, yPosition);
    yPosition += 5;

    // Calculate totals for summary rows
    const usdTotals = calculateTotals(usdInvoices);

    // Create invoice rows (without summary rows)
    const usdInvoiceRows = usdInvoices.map(inv => [
      inv.invoice_number,
      format(new Date(inv.due_date + 'T12:00:00'), 'dd/MM/yyyy'),
      inv.daysToExpiry.toString(),
      getStatusLabel(inv.status),
      formatMoney(inv.pendingAmount),
    ]);

    // Add summary rows with merged cells
    const usdTableRows = [
      ...usdInvoiceRows,
      ['', '', '', 'Saldo total adeudado:', formatMoney(usdTotals.totalOwed)],
      ['', '', '', 'Saldo total vencido:', formatMoney(usdTotals.totalOverdue)]
    ];

    autoTable(doc, {
      startY: yPosition,
      head: [['Factura', 'Fecha Vencimiento', 'Días Venc.', 'Status', 'Saldo']],
      body: usdTableRows,
      margin: { left: margin, right: margin },
      tableWidth: 'auto',
      styles: {
        fontSize: 8,
        cellPadding: 1.5,
        lineColor: [200, 200, 200],
        lineWidth: 0.1,
        halign: 'center',
      },
      headStyles: {
        fillColor: [245, 245, 245],
        textColor: secondaryColor,
        fontStyle: 'bold',
        halign: 'center',
        cellPadding: 2,
      },
      didParseCell: (data) => {
        if (data.section === 'body') {
          const rowIndex = data.row.index;
          const invoiceCount = usdInvoices.length;
          
          // Summary rows (last 2 rows)
          if (rowIndex >= invoiceCount) {
            if (data.column.index === 3 || data.column.index === 4) {
              data.cell.styles.fillColor = [240, 240, 240];
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.halign = 'center'; // Center both label and value
            } else {
              data.cell.styles.fillColor = [255, 255, 255];
              data.cell.styles.lineWidth = 0;
            }
          } else {
            // Regular invoice rows
            const status = usdInvoices[rowIndex]?.status;
            if (status) {
              data.cell.styles.fillColor = getRowColor(status);
            }
          }
        }
      },
    });

    yPosition = (doc as any).lastAutoTable.finalY + 3;

    // USD Exchange Rate Legend - centered on the page
    doc.setFillColor(255, 255, 235);
    doc.rect(margin, yPosition, pageWidth - 2 * margin, 18, 'F');
    
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(100, 80, 0);
    doc.text('Información Importante para pagos de facturas en USD:', pageWidth / 2, yPosition + 5, { align: 'center' });
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(80, 80, 80);
    const legendText = 'El tipo de cambio que Power Tech acepta para realizar pagos en moneda nacional de facturas denominadas en dólares será el publicado por el Banco de México en el Diario Oficial de la Federación del día hábil bancario inmediato anterior. Si se utilizara uno diferente a este, se le solicitará el pago complementario por la diferencia que esto pudiera causar.';
    
    const splitLegend = doc.splitTextToSize(legendText, pageWidth - 2 * margin - 4);
    doc.text(splitLegend, pageWidth / 2, yPosition + 10, { align: 'center' });
  }

  // Add bank accounts footer - fixed at bottom
  addBankAccountsFooter();

  // Save PDF (no page numbers - single page intent)
  const cleanClientName = clientName.replace(/\s+/g, '_').toUpperCase();
  const fileName = `EC_${cleanClientName}_${format(today, 'yyyy-MM-dd')}.pdf`;
  doc.save(fileName);

  return fileName;
};
