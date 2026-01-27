import { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Upload, FileSpreadsheet, AlertTriangle, CheckCircle2, XCircle, Loader2, Download, Info } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useClients } from '@/hooks/useClients';
import { useBranches } from '@/hooks/useBranches';
import { useVendedores } from '@/hooks/useVendedores';
import { useQueryClient } from '@tanstack/react-query';
import { findMatchingBranch, findMatchingSeller, findMatchingClient } from '@/utils/importMatching';

interface ImportedInvoice {
  invoice_number: string;
  client_name: string;
  branch_name: string;
  seller_name: string;
  amount: number;
  currency: 'MXN' | 'USD';
  issue_date: string;
  due_date: string;
  purchase_order: string;
  uuid_sat: string;
  // Validation results
  client_id?: string;
  branch_id?: string;
  seller_id?: string;
  // Matched names from DB (for display)
  matched_client_name?: string;
  matched_branch_name?: string;
  matched_seller_name?: string;
  // Match types
  client_match_type?: 'exact' | 'fuzzy';
  branch_match_type?: 'exact' | 'fuzzy' | 'variation';
  seller_match_type?: 'exact' | 'fuzzy';
  errors: string[];
  warnings: string[];
}

interface InvoiceImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const parseExcelDate = (value: unknown): string | null => {
  if (!value) return null;
  
  // If it's a number (Excel serial date)
  if (typeof value === 'number') {
    const date = new Date((value - 25569) * 86400 * 1000);
    return format(date, 'yyyy-MM-dd');
  }
  
  // If it's a string, try to parse it
  if (typeof value === 'string') {
    const trimmed = value.trim();
    
    // Try DD/MM/YYYY format
    const ddmmyyyy = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (ddmmyyyy) {
      const [, day, month, year] = ddmmyyyy;
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
    
    // Try YYYY-MM-DD format
    const yyyymmdd = trimmed.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    if (yyyymmdd) {
      const [, year, month, day] = yyyymmdd;
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
    
    // Try to parse as date
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      return format(parsed, 'yyyy-MM-dd');
    }
  }
  
  // If it's a Date object
  if (value instanceof Date && !isNaN(value.getTime())) {
    return format(value, 'yyyy-MM-dd');
  }
  
  return null;
};

export function InvoiceImportDialog({ open, onOpenChange }: InvoiceImportDialogProps) {
  const [step, setStep] = useState<'upload' | 'preview' | 'importing'>('upload');
  const [importedData, setImportedData] = useState<ImportedInvoice[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  
  const { clients } = useClients();
  const { data: branches = [] } = useBranches();
  const { vendedores } = useVendedores();

  const downloadTemplate = () => {
    const templateData = [
      {
        'Número de Factura': 'A0001',
        'Cliente': 'NOMBRE DEL CLIENTE',
        'Sucursal': 'MONTERREY',
        'Vendedor': 'NOMBRE DEL VENDEDOR',
        'Monto': 15000.00,
        'Moneda': 'MXN',
        'Fecha Emisión': '01/01/2025',
        'Fecha Vencimiento': '31/01/2025',
        'Orden de Compra': 'OC-12345',
        'UUID SAT': '12345678-1234-1234-1234-123456789012',
      },
      {
        'Número de Factura': 'B0002',
        'Cliente': 'OTRO CLIENTE SA DE CV',
        'Sucursal': 'GUADALAJARA',
        'Vendedor': 'OTRO VENDEDOR',
        'Monto': 25000.50,
        'Moneda': 'USD',
        'Fecha Emisión': '15/01/2025',
        'Fecha Vencimiento': '15/02/2025',
        'Orden de Compra': 'PO-67890',
        'UUID SAT': '',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    worksheet['!cols'] = [
      { wch: 20 }, // Número de Factura
      { wch: 30 }, // Cliente
      { wch: 20 }, // Sucursal
      { wch: 25 }, // Vendedor
      { wch: 15 }, // Monto
      { wch: 10 }, // Moneda
      { wch: 15 }, // Fecha Emisión
      { wch: 18 }, // Fecha Vencimiento
      { wch: 20 }, // Orden de Compra
      { wch: 40 }, // UUID SAT
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Facturas');
    XLSX.writeFile(workbook, 'plantilla_facturas.xlsx');
    toast.success('Plantilla descargada');
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet) as Record<string, unknown>[];

      if (jsonData.length === 0) {
        toast.error('El archivo está vacío');
        return;
      }

      // Parse and validate each row
      const parsedInvoices: ImportedInvoice[] = jsonData.map((row) => {
        const errors: string[] = [];
        const warnings: string[] = [];

        const invoiceNumber = String(row['Número de Factura'] || '').trim().toUpperCase();
        const clientName = String(row['Cliente'] || '').trim().toUpperCase();
        const branchName = String(row['Sucursal'] || '').trim();
        const sellerName = String(row['Vendedor'] || '').trim();
        const amount = Number(String(row['Monto'] || '0').replace(/,/g, '')) || 0;
        const currencyRaw = String(row['Moneda'] || 'MXN').trim().toUpperCase();
        const currency = currencyRaw === 'USD' ? 'USD' : 'MXN';
        const issueDate = parseExcelDate(row['Fecha Emisión']);
        const dueDate = parseExcelDate(row['Fecha Vencimiento']);
        const purchaseOrder = String(row['Orden de Compra'] || 'NA').trim();
        const uuidSat = String(row['UUID SAT'] || '').trim();

        // Validate required fields
        if (!invoiceNumber) errors.push('Número de factura requerido');
        if (!clientName) errors.push('Cliente requerido');
        if (!branchName) errors.push('Sucursal requerida');
        if (!sellerName) errors.push('Vendedor requerido');
        if (amount <= 0) errors.push('Monto debe ser mayor a 0');
        if (!issueDate) errors.push('Fecha de emisión inválida');
        if (!dueDate) errors.push('Fecha de vencimiento inválida');

        // Find matching client using flexible matching
        let matchedClient: { id: string; name: string; matchType: 'exact' | 'fuzzy' } | null = null;
        if (clientName) {
          matchedClient = findMatchingClient(clientName, clients);
          if (!matchedClient) {
            errors.push(`Cliente "${clientName}" no encontrado`);
          } else if (matchedClient.matchType === 'fuzzy') {
            warnings.push(`Cliente mapeado a "${matchedClient.name}"`);
          }
        }

        // Find matching branch using flexible matching (handles ERP format)
        let matchedBranch: { id: string; name: string; matchType: 'exact' | 'fuzzy' | 'variation' } | null = null;
        if (branchName) {
          matchedBranch = findMatchingBranch(branchName, branches);
          if (!matchedBranch) {
            errors.push(`Sucursal "${branchName}" no encontrada`);
          } else if (matchedBranch.matchType !== 'exact') {
            warnings.push(`Sucursal mapeada a "${matchedBranch.name}"`);
          }
        }

        // Find matching seller using flexible multi-part matching
        let matchedSeller: { id: string; name: string; matchType: 'exact' | 'fuzzy' } | null = null;
        if (sellerName) {
          matchedSeller = findMatchingSeller(sellerName, vendedores);
          if (!matchedSeller) {
            errors.push(`Vendedor "${sellerName}" no encontrado`);
          } else if (matchedSeller.matchType === 'fuzzy') {
            warnings.push(`Vendedor mapeado a "${matchedSeller.name}"`);
          }
        }

        // Warnings
        if (!uuidSat) warnings.push('UUID SAT vacío');
        if (purchaseOrder === 'NA' || !purchaseOrder) warnings.push('Sin orden de compra');

        return {
          invoice_number: invoiceNumber,
          client_name: clientName,
          branch_name: branchName,
          seller_name: sellerName,
          amount,
          currency,
          issue_date: issueDate || '',
          due_date: dueDate || '',
          purchase_order: purchaseOrder || 'NA',
          uuid_sat: uuidSat,
          client_id: matchedClient?.id,
          branch_id: matchedBranch?.id,
          seller_id: matchedSeller?.id,
          matched_client_name: matchedClient?.name,
          matched_branch_name: matchedBranch?.name,
          matched_seller_name: matchedSeller?.name,
          client_match_type: matchedClient?.matchType,
          branch_match_type: matchedBranch?.matchType,
          seller_match_type: matchedSeller?.matchType,
          errors,
          warnings,
        };
      });

      setImportedData(parsedInvoices);
      setStep('preview');
    } catch (error) {
      console.error('Error reading file:', error);
      toast.error('Error al leer el archivo');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const validInvoices = importedData.filter(inv => inv.errors.length === 0);
  const invalidInvoices = importedData.filter(inv => inv.errors.length > 0);

  const handleImport = async () => {
    if (validInvoices.length === 0) {
      toast.error('No hay facturas válidas para importar');
      return;
    }

    setIsImporting(true);
    setStep('importing');

    try {
      // Check for duplicate invoice numbers
      const invoiceNumbers = validInvoices.map(inv => inv.invoice_number);
      const { data: existing } = await supabase
        .from('invoices')
        .select('invoice_number')
        .in('invoice_number', invoiceNumbers);

      const existingNumbers = new Set((existing || []).map(e => e.invoice_number));
      const newInvoices = validInvoices.filter(
        inv => !existingNumbers.has(inv.invoice_number)
      );

      if (newInvoices.length === 0) {
        toast.warning('Todas las facturas ya existen en el sistema');
        setStep('preview');
        setIsImporting(false);
        return;
      }

      // Insert new invoices
      const invoicesToInsert = newInvoices.map(inv => ({
        invoice_number: inv.invoice_number,
        client_id: inv.client_id,
        branch_id: inv.branch_id,
        collaborator_id: inv.seller_id, // Uses collaborator_id field for seller
        amount: inv.amount,
        currency: inv.currency,
        issue_date: inv.issue_date,
        due_date: inv.due_date,
        purchase_order: inv.purchase_order,
        uuid_sat: inv.uuid_sat || null,
        payment_status: 'pending',
        status: 'pending' as const,
      }));

      const { error } = await supabase
        .from('invoices')
        .insert(invoicesToInsert);

      if (error) throw error;

      const duplicateCount = validInvoices.length - newInvoices.length;
      let message = `${newInvoices.length} factura(s) importada(s) correctamente`;
      if (duplicateCount > 0) {
        message += `. ${duplicateCount} duplicada(s) omitida(s)`;
      }
      
      toast.success(message);
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      onOpenChange(false);
      resetDialog();
    } catch (error) {
      console.error('Error importing invoices:', error);
      toast.error('Error al importar las facturas');
      setStep('preview');
    } finally {
      setIsImporting(false);
    }
  };

  const resetDialog = () => {
    setStep('upload');
    setImportedData([]);
  };

  const handleClose = () => {
    onOpenChange(false);
    resetDialog();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[85vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" />
            Importación Masiva de Facturas
          </DialogTitle>
          <DialogDescription>
            {step === 'upload' && 'Sube un archivo Excel con las facturas a importar'}
            {step === 'preview' && 'Revisa los datos antes de importar'}
            {step === 'importing' && 'Importando facturas...'}
          </DialogDescription>
        </DialogHeader>

        {step === 'upload' && (
          <div className="space-y-4">
            <div className="border-2 border-dashed rounded-lg p-8 text-center">
              <Upload className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-muted-foreground mb-4">
                Arrastra tu archivo Excel aquí o haz clic para seleccionar
              </p>
              <div className="flex items-center justify-center gap-2">
                <Button onClick={() => fileInputRef.current?.click()}>
                  <Upload className="h-4 w-4 mr-2" />
                  Seleccionar Archivo
                </Button>
                <Button variant="outline" onClick={downloadTemplate}>
                  <Download className="h-4 w-4 mr-2" />
                  Descargar Plantilla
                </Button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>

            <Alert>
              <AlertDescription>
                <strong>Columnas requeridas:</strong> Número de Factura, Cliente, Sucursal, Vendedor, Monto, Moneda, Fecha Emisión, Fecha Vencimiento
                <br />
                <strong>Columnas opcionales:</strong> Orden de Compra, UUID SAT
              </AlertDescription>
            </Alert>
          </div>
        )}

        {step === 'preview' && (
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-500" />
                <span className="font-medium">{validInvoices.length} para importar</span>
              </div>
              {invalidInvoices.length > 0 && (
                <div className="flex items-center gap-2">
                  <XCircle className="h-5 w-5 text-destructive" />
                  <span className="font-medium">{invalidInvoices.length} con errores</span>
                </div>
              )}
              {validInvoices.filter(inv => inv.warnings.length > 0).length > 0 && (
                <div className="flex items-center gap-2">
                  <Info className="h-5 w-5 text-amber-600 dark:text-amber-500" />
                  <span className="text-sm text-muted-foreground">
                    {validInvoices.filter(inv => inv.warnings.length > 0).length} con mapeos automáticos
                  </span>
                </div>
              )}
            </div>

            <ScrollArea className="h-[400px] border rounded-md">
              <TooltipProvider>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="sticky top-0 bg-background">Estado</TableHead>
                      <TableHead className="sticky top-0 bg-background">Factura</TableHead>
                      <TableHead className="sticky top-0 bg-background">Cliente</TableHead>
                      <TableHead className="sticky top-0 bg-background">Sucursal</TableHead>
                      <TableHead className="sticky top-0 bg-background">Vendedor</TableHead>
                      <TableHead className="sticky top-0 bg-background text-right">Monto</TableHead>
                      <TableHead className="sticky top-0 bg-background">Vencimiento</TableHead>
                      <TableHead className="sticky top-0 bg-background">Notas</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {importedData.map((invoice, index) => (
                      <TableRow 
                        key={index} 
                        className={
                          invoice.errors.length > 0 
                            ? 'bg-destructive/10' 
                            : invoice.warnings.length > 0 
                              ? 'bg-amber-50 dark:bg-amber-900/20' 
                              : ''
                        }
                      >
                        <TableCell>
                          {invoice.errors.length > 0 ? (
                            <XCircle className="h-5 w-5 text-destructive" />
                          ) : invoice.warnings.length > 0 ? (
                            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-500" />
                          ) : (
                            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-500" />
                          )}
                        </TableCell>
                        <TableCell className="font-medium">{invoice.invoice_number}</TableCell>
                        <TableCell className="max-w-[150px]">
                          {invoice.client_match_type === 'fuzzy' && invoice.matched_client_name ? (
                            <Tooltip>
                              <TooltipTrigger className="text-left">
                                <span className="truncate block text-amber-700 dark:text-amber-400">
                                  {invoice.matched_client_name}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>Original: {invoice.client_name}</p>
                                <p className="text-xs text-muted-foreground">Mapeado automáticamente</p>
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <span className="truncate block">{invoice.matched_client_name || invoice.client_name}</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {invoice.branch_match_type && invoice.branch_match_type !== 'exact' && invoice.matched_branch_name ? (
                            <Tooltip>
                              <TooltipTrigger className="text-left">
                                <span className="text-amber-700 dark:text-amber-400">
                                  {invoice.matched_branch_name}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>Original: {invoice.branch_name}</p>
                                <p className="text-xs text-muted-foreground">Mapeado automáticamente</p>
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            invoice.matched_branch_name || invoice.branch_name
                          )}
                        </TableCell>
                        <TableCell>
                          {invoice.seller_match_type === 'fuzzy' && invoice.matched_seller_name ? (
                            <Tooltip>
                              <TooltipTrigger className="text-left">
                                <span className="text-amber-700 dark:text-amber-400">
                                  {invoice.matched_seller_name}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>Original: {invoice.seller_name}</p>
                                <p className="text-xs text-muted-foreground">Mapeado automáticamente</p>
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            invoice.matched_seller_name || invoice.seller_name
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          ${invoice.amount.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                          <span className="text-xs text-muted-foreground ml-1">{invoice.currency}</span>
                        </TableCell>
                        <TableCell>
                          {invoice.due_date ? format(new Date(invoice.due_date + 'T00:00:00'), 'dd/MM/yyyy') : '-'}
                        </TableCell>
                        <TableCell className="max-w-[200px]">
                          {invoice.errors.length > 0 && (
                            <div className="text-xs text-destructive">
                              {invoice.errors.join(', ')}
                            </div>
                          )}
                          {invoice.errors.length === 0 && invoice.warnings.length > 0 && (
                            <div className="text-xs text-amber-600 dark:text-amber-400">
                              {invoice.warnings.filter(w => !w.includes('mapeado')).join(', ') || 'Mapeo automático'}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TooltipProvider>
            </ScrollArea>

            {invalidInvoices.length > 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  Las facturas con errores no serán importadas. Corrige el archivo y vuelve a intentar.
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}

        {step === 'importing' && (
          <div className="flex flex-col items-center justify-center py-12">
            <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
            <p className="text-muted-foreground">Importando {validInvoices.length} facturas...</p>
          </div>
        )}

        <DialogFooter>
          {step === 'upload' && (
            <Button variant="outline" onClick={handleClose}>
              Cancelar
            </Button>
          )}
          {step === 'preview' && (
            <>
              <Button variant="outline" onClick={() => setStep('upload')}>
                Volver
              </Button>
              <Button 
                onClick={handleImport} 
                disabled={validInvoices.length === 0}
              >
                Importar {validInvoices.length} Factura(s)
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
