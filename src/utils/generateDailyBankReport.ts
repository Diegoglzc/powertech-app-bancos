import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

interface Movement {
  id: string;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  description: string | null;
  reference: string | null;
  category?: { name: string } | null;
  contact?: { name: string } | null;
}

interface BankAccount {
  id: string;
  account_alias: string;
  account_number: string;
  currency: string;
  current_balance: number;
  banks?: { name: string } | null;
}

interface BankReportData {
  bank: string;
  accounts: {
    account: BankAccount;
    movements: Movement[];
    initialBalance: number;
    totalIncome: number;
    totalExpense: number;
    finalBalance: number;
  }[];
}

export const buildDailyBankReport = (
  reportDate: string,
  banksData: BankReportData[],
  logoBase64?: string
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

  const formattedDate = format(new Date(reportDate + 'T12:00:00'), "EEEE, d 'de' MMMM 'de' yyyy", { locale: es });
  const shortDate = format(new Date(reportDate + 'T12:00:00'), 'dd/MM/yyyy', { locale: es });

  // Header function for each page
  const addHeader = (isFirstPage: boolean = false) => {
    // Header background
    doc.setFillColor(...secondaryColor);
    doc.rect(0, 0, pageWidth, 40, 'F');

    // Logo placeholder or company name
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

    // Report title
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('REPORTE DIARIO DE BANCOS', pageWidth - margin, 16, { align: 'right' });
    
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text(formattedDate, pageWidth - margin, 26, { align: 'right' });

    // Accent line
    doc.setFillColor(...primaryColor);
    doc.rect(0, 40, pageWidth, 3, 'F');

    return 50; // Return starting Y position after header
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

  // Format currency
  const formatCurrency = (amount: number, currency: string): string => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: currency === 'USD' ? 'USD' : 'MXN',
      minimumFractionDigits: 2,
    }).format(amount);
  };

  // Start first page
  yPosition = addHeader(true);

  // Summary section
  doc.setFontSize(12);
  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.text('RESUMEN EJECUTIVO', margin, yPosition);
  yPosition += 8;

  // Calculate totals for summary
  let totalIncomeAll = 0;
  let totalExpenseAll = 0;
  let accountCount = 0;

  banksData.forEach(bankData => {
    bankData.accounts.forEach(acc => {
      totalIncomeAll += acc.totalIncome;
      totalExpenseAll += acc.totalExpense;
      accountCount++;
    });
  });

  // Summary box
  doc.setFillColor(245, 247, 250);
  doc.roundedRect(margin, yPosition, pageWidth - margin * 2, 25, 3, 3, 'F');

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  
  const colWidth = (pageWidth - margin * 2) / 4;
  doc.text('Fecha del Reporte', margin + 5, yPosition + 8);
  doc.text('Bancos', margin + colWidth, yPosition + 8);
  doc.text('Total Ingresos', margin + colWidth * 2, yPosition + 8);
  doc.text('Total Egresos', margin + colWidth * 3, yPosition + 8);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...secondaryColor);
  doc.setFontSize(11);
  doc.text(shortDate, margin + 5, yPosition + 18);
  doc.text(banksData.length.toString(), margin + colWidth, yPosition + 18);
  doc.setTextColor(34, 139, 34); // Green for income
  doc.text(formatCurrency(totalIncomeAll, 'MXN'), margin + colWidth * 2, yPosition + 18);
  doc.setTextColor(220, 53, 69); // Red for expense
  doc.text(formatCurrency(totalExpenseAll, 'MXN'), margin + colWidth * 3, yPosition + 18);

  yPosition += 35;

  // Process each bank - each bank on a separate page
  banksData.forEach((bankData, bankIndex) => {
    // Start new page for each bank (except first which already has header)
    if (bankIndex > 0) {
      doc.addPage();
      yPosition = addHeader();
    }

    // Sort accounts: MXN first, then USD, then others
    const sortedAccounts = [...bankData.accounts].sort((a, b) => {
      const currencyOrder: Record<string, number> = { 'MXN': 0, 'USD': 1, 'EUR': 2 };
      const orderA = currencyOrder[a.account.currency] ?? 99;
      const orderB = currencyOrder[b.account.currency] ?? 99;
      return orderA - orderB;
    });

    // Bank header
    doc.setFillColor(...secondaryColor);
    doc.roundedRect(margin, yPosition, pageWidth - margin * 2, 12, 2, 2, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(bankData.bank.toUpperCase(), margin + 5, yPosition + 8);
    
    // Account count
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`${sortedAccounts.length} cuenta(s)`, pageWidth - margin - 5, yPosition + 8, { align: 'right' });
    
    yPosition += 18;

    // Process each account
    sortedAccounts.forEach((accountData, accIndex) => {
      // Estimate space needed for this account (header + possible table)
      const estimatedHeight = 32 + (accountData.movements.length > 0 ? Math.min(accountData.movements.length * 12 + 30, 100) : 15);
      
      // Check if we need a new page - ensure account stays with bank header
      if (yPosition + estimatedHeight > pageHeight - 30) {
        doc.addPage();
        yPosition = addHeader();
        
        // Repeat bank header on new page for context
        doc.setFillColor(...secondaryColor);
        doc.roundedRect(margin, yPosition, pageWidth - margin * 2, 12, 2, 2, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.text(`${bankData.bank.toUpperCase()} (continuación)`, margin + 5, yPosition + 8);
        yPosition += 18;
      }

      // Account header with balance summary
      doc.setFillColor(245, 247, 250);
      doc.roundedRect(margin, yPosition, pageWidth - margin * 2, 28, 2, 2, 'F');

      doc.setTextColor(...secondaryColor);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(`${accountData.account.account_alias} (${accountData.account.currency})`, margin + 5, yPosition + 8);

      // Balance formula: Initial + Income - Expense = Final
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...grayColor);
      
      const balanceText = `Saldo Inicial: ${formatCurrency(accountData.initialBalance, accountData.account.currency)}`;
      doc.text(balanceText, margin + 5, yPosition + 17);
      
      // Income and Expense in center area
      doc.setTextColor(34, 139, 34);
      doc.text(`+ Ingresos: ${formatCurrency(accountData.totalIncome, accountData.account.currency)}`, margin + 75, yPosition + 12);
      doc.setTextColor(220, 53, 69);
      doc.text(`- Egresos: ${formatCurrency(accountData.totalExpense, accountData.account.currency)}`, margin + 75, yPosition + 20);
      
      // Final balance with highlight
      doc.setFillColor(...primaryColor);
      doc.roundedRect(pageWidth - margin - 55, yPosition + 3, 50, 20, 2, 2, 'F');
      doc.setTextColor(...secondaryColor);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.text('SALDO FINAL', pageWidth - margin - 50, yPosition + 10);
      doc.setFontSize(10);
      doc.text(formatCurrency(accountData.finalBalance, accountData.account.currency), pageWidth - margin - 50, yPosition + 19);

      yPosition += 32;

      // Movements table
      if (accountData.movements.length > 0) {
        // Sort movements: incomes first, then transfers, then expenses
        const sortedMovements = [...accountData.movements].sort((a, b) => {
          const typeOrder: Record<string, number> = { 'income': 0, 'transfer': 1, 'expense': 2 };
          return (typeOrder[a.type] ?? 1) - (typeOrder[b.type] ?? 1);
        });

        const tableData = sortedMovements.map(mov => {
          const typeLabel = mov.type === 'income' ? 'Ingreso' : mov.type === 'expense' ? 'Egreso' : 'Traspaso';
          const category = mov.category?.name || '-';
          const contact = mov.contact?.name || '-';

          // Prefer user-entered description.
          // Only append reference when it adds new info and is not an artificial recurring-charge ref (CR-xxxx).
          const desc = (mov.description ?? '').trim();
          const ref = (mov.reference ?? '').trim();

          const refIsArtificialRecurring = ref.toLowerCase().startsWith('cr-');
          const refIsAlreadyInDesc = !!desc && !!ref && desc.toLowerCase().includes(ref.toLowerCase());

          const description = !ref
            ? (desc || '-')
            : refIsArtificialRecurring
              ? (desc || '-')
              : refIsAlreadyInDesc
                ? (desc || '-')
                : (desc ? `${desc} • Ref: ${ref}` : `Ref: ${ref}`);

          const amount = mov.type === 'expense' 
            ? `- ${formatCurrency(mov.amount, accountData.account.currency)}`
            : `+ ${formatCurrency(mov.amount, accountData.account.currency)}`;
          
          return [typeLabel, category, contact, description, amount];
        });

        autoTable(doc, {
          startY: yPosition,
          head: [['Tipo', 'Categoría', 'Contacto', 'Descripción', 'Monto']],
          body: tableData,
          margin: { left: margin, right: margin },
          styles: {
            fontSize: 8,
            cellPadding: 3,
            overflow: 'linebreak',
          },
          headStyles: {
            fillColor: secondaryColor,
            textColor: [255, 255, 255],
            fontStyle: 'bold',
          },
          alternateRowStyles: {
            fillColor: [250, 250, 250],
          },
          columnStyles: {
            0: { cellWidth: 20 },
            1: { cellWidth: 35 },
            2: { cellWidth: 40 },
            3: { cellWidth: 50 },
            4: { cellWidth: 30, halign: 'right' },
          },
          didParseCell: (data) => {
            // Color amounts based on type
            if (data.column.index === 4 && data.section === 'body') {
              const text = data.cell.text[0] || '';
              if (text.startsWith('-')) {
                data.cell.styles.textColor = [220, 53, 69];
              } else if (text.startsWith('+')) {
                data.cell.styles.textColor = [34, 139, 34];
              }
            }
          },
        });

        yPosition = (doc as any).lastAutoTable.finalY + 10;
      } else {
        doc.setTextColor(...grayColor);
        doc.setFontSize(9);
        doc.setFont('helvetica', 'italic');
        doc.text('Sin movimientos registrados para esta fecha', margin + 5, yPosition);
        yPosition += 15;
      }
    });
  });

  // Add footers to all pages
  const totalPages = doc.internal.pages.length - 1;
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    addFooter(i, totalPages);
  }

  // Save the PDF
  const fileName = `Reporte_Diario_Bancos_${reportDate}.pdf`;
  return { fileName, blob: doc.output('blob'), save: () => { doc.save(fileName); } };
};

/** Reintento desde un clic, sin abrir otra pestaña ni reutilizar una URL revocada. */
export const downloadDailyBankReport = (file: { blob: Blob; fileName: string }) => {
  const url = URL.createObjectURL(new Blob([file.blob], { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = file.fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
};

/** Conserva el uso anterior para otras pantallas. */
export const generateDailyBankReport = async (
  reportDate: string, banksData: BankReportData[], logoBase64?: string,
) => {
  const { save, fileName } = buildDailyBankReport(reportDate, banksData, logoBase64);
  save();
  return fileName;
};
