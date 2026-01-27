import { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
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
import { ScrollArea } from '@/components/ui/scroll-area';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Upload, FileSpreadsheet, AlertTriangle, CheckCircle2, XCircle, Loader2, Download } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useContacts } from '@/hooks/useContacts';
import { useQueryClient } from '@tanstack/react-query';

interface ImportedSupplier {
  name: string;
  rfc: string;
  email: string;
  phone: string;
  address: string;
  bank_account: string;
  payment_terms: string;
  credit_limit: number | null;
  // Validation results
  errors: string[];
  warnings: string[];
  isDuplicate: boolean;
}

interface SuppliersImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SuppliersImportDialog({ open, onOpenChange }: SuppliersImportDialogProps) {
  const [step, setStep] = useState<'upload' | 'preview' | 'importing'>('upload');
  const [importedData, setImportedData] = useState<ImportedSupplier[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  
  const { data: allContacts = [] } = useContacts();
  const suppliers = allContacts.filter(c => c.type === 'supplier');

  const downloadTemplate = () => {
    const templateData = [
      {
        'Nombre': 'PROVEEDOR EJEMPLO SA DE CV',
        'RFC': 'PEJ210101AB1',
        'Email': 'contacto@proveedor.com',
        'Teléfono': '8112345678',
        'Dirección': 'AV. INDUSTRIA 456, COL. CENTRO, MONTERREY, NL',
        'Cuenta Bancaria / CLABE': '012345678901234567',
        'Condiciones de Pago': '30 días',
        'Límite de Crédito': 50000,
      },
      {
        'Nombre': 'SERVICIOS PROFESIONALES DEL NORTE',
        'RFC': 'SPN190215XYZ',
        'Email': 'info@serviciosnorte.mx',
        'Teléfono': '8187654321',
        'Dirección': 'CALLE REFORMA 789, COL. AMERICANA, GUADALAJARA, JAL',
        'Cuenta Bancaria / CLABE': '987654321098765432',
        'Condiciones de Pago': 'Contado',
        'Límite de Crédito': '',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    worksheet['!cols'] = [
      { wch: 40 }, // Nombre
      { wch: 15 }, // RFC
      { wch: 30 }, // Email
      { wch: 15 }, // Teléfono
      { wch: 50 }, // Dirección
      { wch: 25 }, // Cuenta Bancaria
      { wch: 20 }, // Condiciones de Pago
      { wch: 18 }, // Límite de Crédito
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Proveedores');
    XLSX.writeFile(workbook, 'plantilla_proveedores.xlsx');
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

      const existingNames = suppliers.map(s => s.name.toUpperCase());
      const seenNames = new Set<string>();

      const parsedSuppliers: ImportedSupplier[] = jsonData.map((row) => {
        const errors: string[] = [];
        const warnings: string[] = [];

        const name = String(row['Nombre'] || '').trim().toUpperCase();
        const rfc = String(row['RFC'] || '').trim().toUpperCase();
        const email = String(row['Email'] || '').trim().toLowerCase();
        const phone = String(row['Teléfono'] || '').trim();
        const address = String(row['Dirección'] || '').trim();
        const bank_account = String(row['Cuenta Bancaria / CLABE'] || '').trim();
        const payment_terms = String(row['Condiciones de Pago'] || '').trim();
        const creditLimitRaw = row['Límite de Crédito'];
        const credit_limit = creditLimitRaw ? Number(creditLimitRaw) || null : null;

        // Validate required fields
        if (!name) errors.push('Nombre requerido');
        
        // Check for duplicates - mark as warning, not error (will be skipped during import)
        let isDuplicate = false;
        if (name && existingNames.includes(name)) {
          warnings.push('Proveedor ya existe (se omitirá)');
          isDuplicate = true;
        } else if (name && seenNames.has(name)) {
          warnings.push('Duplicado en archivo (se omitirá)');
          isDuplicate = true;
        }
        if (name) seenNames.add(name);

        // Warnings
        if (!rfc) warnings.push('Sin RFC');
        if (!email && !phone) warnings.push('Sin datos de contacto');

        return {
          name,
          rfc,
          email,
          phone,
          address,
          bank_account,
          payment_terms,
          credit_limit,
          errors,
          warnings,
          isDuplicate,
        };
      });

      setImportedData(parsedSuppliers);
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

  // Valid suppliers: no errors and not duplicates
  const validSuppliers = importedData.filter(s => s.errors.length === 0 && !s.isDuplicate);
  const duplicateSuppliers = importedData.filter(s => s.isDuplicate && s.errors.length === 0);
  const invalidSuppliers = importedData.filter(s => s.errors.length > 0);

  const handleImport = async () => {
    if (validSuppliers.length === 0) {
      toast.error('No hay proveedores válidos para importar');
      return;
    }

    setIsImporting(true);
    setStep('importing');

    try {
      const suppliersToInsert = validSuppliers.map(s => ({
        name: s.name,
        type: 'supplier',
        rfc: s.rfc || null,
        email: s.email || null,
        phone: s.phone || null,
        address: s.address || null,
        bank_account: s.bank_account || null,
        payment_terms: s.payment_terms || null,
        credit_limit: s.credit_limit,
      }));

      const { error } = await supabase
        .from('contacts')
        .insert(suppliersToInsert);

      if (error) throw error;

      let message = `${validSuppliers.length} proveedor(es) importado(s) correctamente`;
      if (duplicateSuppliers.length > 0) {
        message += `. ${duplicateSuppliers.length} duplicado(s) omitido(s)`;
      }
      toast.success(message);
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      onOpenChange(false);
      resetDialog();
    } catch (error) {
      console.error('Error importing suppliers:', error);
      toast.error('Error al importar los proveedores');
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
      <DialogContent className="max-w-5xl max-h-[85vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" />
            Importación Masiva de Proveedores
          </DialogTitle>
          <DialogDescription>
            {step === 'upload' && 'Sube un archivo Excel con los proveedores a importar'}
            {step === 'preview' && 'Revisa los datos antes de importar'}
            {step === 'importing' && 'Importando proveedores...'}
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
                <strong>Columnas requeridas:</strong> Nombre
                <br />
                <strong>Columnas opcionales:</strong> RFC, Email, Teléfono, Dirección, Cuenta Bancaria / CLABE, Condiciones de Pago, Límite de Crédito
              </AlertDescription>
            </Alert>
          </div>
        )}

        {step === 'preview' && (
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                <span className="font-medium">{validSuppliers.length} para importar</span>
              </div>
              {duplicateSuppliers.length > 0 && (
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-yellow-600" />
                  <span className="font-medium">{duplicateSuppliers.length} duplicados (se omitirán)</span>
                </div>
              )}
              {invalidSuppliers.length > 0 && (
                <div className="flex items-center gap-2">
                  <XCircle className="h-5 w-5 text-red-600" />
                  <span className="font-medium">{invalidSuppliers.length} con errores</span>
                </div>
              )}
            </div>

            <ScrollArea className="h-[400px] border rounded-md">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="sticky top-0 bg-background">Estado</TableHead>
                    <TableHead className="sticky top-0 bg-background">Nombre</TableHead>
                    <TableHead className="sticky top-0 bg-background">RFC</TableHead>
                    <TableHead className="sticky top-0 bg-background">Email</TableHead>
                    <TableHead className="sticky top-0 bg-background">Teléfono</TableHead>
                    <TableHead className="sticky top-0 bg-background">Cond. Pago</TableHead>
                    <TableHead className="sticky top-0 bg-background text-right">Límite Crédito</TableHead>
                    <TableHead className="sticky top-0 bg-background">Notas</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {importedData.map((supplier, index) => (
                    <TableRow 
                      key={index} 
                      className={
                        supplier.errors.length > 0 
                          ? 'bg-destructive/10' 
                          : supplier.isDuplicate 
                            ? 'bg-yellow-50 dark:bg-yellow-950/20' 
                            : ''
                      }
                    >
                      <TableCell>
                        {supplier.errors.length > 0 ? (
                          <XCircle className="h-5 w-5 text-destructive" />
                        ) : supplier.isDuplicate ? (
                          <AlertTriangle className="h-5 w-5 text-yellow-600" />
                        ) : supplier.warnings.length > 0 ? (
                          <AlertTriangle className="h-5 w-5 text-yellow-600" />
                        ) : (
                          <CheckCircle2 className="h-5 w-5 text-green-600" />
                        )}
                      </TableCell>
                      <TableCell className="font-medium max-w-[200px] truncate">{supplier.name}</TableCell>
                      <TableCell>{supplier.rfc || '-'}</TableCell>
                      <TableCell className="max-w-[150px] truncate">{supplier.email || '-'}</TableCell>
                      <TableCell>{supplier.phone || '-'}</TableCell>
                      <TableCell>{supplier.payment_terms || '-'}</TableCell>
                      <TableCell className="text-right">
                        {supplier.credit_limit 
                          ? `$${supplier.credit_limit.toLocaleString('es-MX', { minimumFractionDigits: 2 })}` 
                          : '-'}
                      </TableCell>
                      <TableCell className="max-w-[200px]">
                        {supplier.errors.length > 0 && (
                          <div className="text-xs text-destructive">
                            {supplier.errors.join(', ')}
                          </div>
                        )}
                        {supplier.errors.length === 0 && supplier.warnings.length > 0 && (
                          <div className="text-xs text-amber-600 dark:text-amber-400">
                            {supplier.warnings.join(', ')}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>

            {invalidSuppliers.length > 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  Los proveedores con errores no serán importados. Corrige el archivo y vuelve a intentar.
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}

        {step === 'importing' && (
          <div className="flex flex-col items-center justify-center py-12">
            <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
            <p className="text-muted-foreground">Importando {validSuppliers.length} proveedor(es)...</p>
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
              <Button onClick={handleImport} disabled={validSuppliers.length === 0}>
                Importar {validSuppliers.length} proveedor(es)
              </Button>
            </>
          )}
          {step === 'importing' && (
            <Button disabled>
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              Importando...
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
