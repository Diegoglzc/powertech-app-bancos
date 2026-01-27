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
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Upload, FileSpreadsheet, AlertTriangle, CheckCircle2, XCircle, Loader2, Download, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useClients, type PersonType } from '@/hooks/useClients';
import { useQueryClient } from '@tanstack/react-query';
import { validateRFC } from '@/data/taxRegimes';

interface ImportedClient {
  name: string;
  branch: string;
  rfc: string;
  person_type: PersonType;
  street: string;
  exterior_number: string;
  interior_number: string;
  neighborhood: string;
  postal_code: string;
  city: string;
  state: string;
  requires_review: boolean;
  requires_counterreceipt: boolean;
  requires_portal_entry: boolean;
  // Validation results
  errors: string[];
  warnings: string[];
  isDuplicate: boolean;
}

interface ClientsImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const parseBoolean = (value: unknown): boolean => {
  if (!value) return false;
  const strValue = String(value).toLowerCase().trim();
  return ['sí', 'si', 'yes', '1', 'true', 'x'].includes(strValue);
};

export function ClientsImportDialog({ open, onOpenChange }: ClientsImportDialogProps) {
  const [step, setStep] = useState<'upload' | 'preview' | 'importing'>('upload');
  const [importedData, setImportedData] = useState<ImportedClient[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  
  const { clients } = useClients();

  const downloadTemplate = () => {
    const templateData = [
      {
        'Nombre': 'EMPRESA EJEMPLO SA DE CV',
        'Planta': 'MONTERREY',
        'RFC': 'EEJ210101AB1',
        'Tipo de Persona': 'moral',
        'Calle': 'AV. CONSTITUCIÓN',
        'Número Exterior': '123',
        'Número Interior': 'A',
        'Colonia': 'CENTRO',
        'Código Postal': '64000',
        'Ciudad': 'MONTERREY',
        'Estado': 'NUEVO LEÓN',
        'Requiere Revisión': 'No',
        'Requiere Contrarrecibo': 'Sí',
        'Requiere Portal': 'No',
      },
      {
        'Nombre': 'JUAN PÉREZ GARCÍA',
        'Planta': 'GUADALAJARA',
        'RFC': 'PEGJ850115ABC',
        'Tipo de Persona': 'fisica',
        'Calle': 'CALLE REFORMA',
        'Número Exterior': '456',
        'Número Interior': '',
        'Colonia': 'AMERICANA',
        'Código Postal': '44160',
        'Ciudad': 'GUADALAJARA',
        'Estado': 'JALISCO',
        'Requiere Revisión': 'Sí',
        'Requiere Contrarrecibo': 'No',
        'Requiere Portal': 'No',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    worksheet['!cols'] = [
      { wch: 35 }, // Nombre
      { wch: 20 }, // Planta
      { wch: 15 }, // RFC
      { wch: 18 }, // Tipo de Persona
      { wch: 25 }, // Calle
      { wch: 15 }, // Número Exterior
      { wch: 15 }, // Número Interior
      { wch: 20 }, // Colonia
      { wch: 15 }, // Código Postal
      { wch: 20 }, // Ciudad
      { wch: 20 }, // Estado
      { wch: 18 }, // Requiere Revisión
      { wch: 22 }, // Requiere Contrarrecibo
      { wch: 15 }, // Requiere Portal
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Clientes');
    XLSX.writeFile(workbook, 'plantilla_clientes.xlsx');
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

      const existingNames = clients.map(c => c.name.toUpperCase());
      const seenNames = new Set<string>();

      const parsedClients: ImportedClient[] = jsonData.map((row) => {
        const errors: string[] = [];
        const warnings: string[] = [];

        const name = String(row['Nombre'] || '').trim().toUpperCase();
        const branch = String(row['Planta'] || '').trim().toUpperCase();
        const rfc = String(row['RFC'] || '').trim().toUpperCase();
        const personTypeRaw = String(row['Tipo de Persona'] || 'moral').toLowerCase().trim();
        const person_type: PersonType = personTypeRaw === 'fisica' ? 'fisica' : 'moral';
        const street = String(row['Calle'] || '').trim();
        const exterior_number = String(row['Número Exterior'] || '').trim();
        const interior_number = String(row['Número Interior'] || '').trim();
        const neighborhood = String(row['Colonia'] || '').trim();
        const postal_code = String(row['Código Postal'] || '').trim();
        const city = String(row['Ciudad'] || '').trim();
        const state = String(row['Estado'] || '').trim();
        const requires_review = parseBoolean(row['Requiere Revisión']);
        const requires_counterreceipt = parseBoolean(row['Requiere Contrarrecibo']);
        const requires_portal_entry = parseBoolean(row['Requiere Portal']);

        // Validate required fields
        if (!name) errors.push('Nombre requerido');
        
        // Check for duplicates - mark as warning, not error (will be skipped during import)
        let isDuplicate = false;
        if (name && existingNames.includes(name)) {
          warnings.push('Cliente ya existe (se omitirá)');
          isDuplicate = true;
        } else if (name && seenNames.has(name)) {
          warnings.push('Duplicado en archivo (se omitirá)');
          isDuplicate = true;
        }
        if (name) seenNames.add(name);

        // Validate RFC if provided
        if (rfc) {
          const rfcValidation = validateRFC(rfc, person_type);
          if (!rfcValidation.valid) {
            warnings.push('RFC inválido');
          }
        } else {
          warnings.push('Sin RFC');
        }

        return {
          name,
          branch,
          rfc,
          person_type,
          street,
          exterior_number,
          interior_number,
          neighborhood,
          postal_code,
          city,
          state,
          requires_review,
          requires_counterreceipt,
          requires_portal_entry,
          errors,
          warnings,
          isDuplicate,
        };
      });

      setImportedData(parsedClients);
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

  // Valid clients: no errors and not duplicates
  const validClients = importedData.filter(c => c.errors.length === 0 && !c.isDuplicate);
  const duplicateClients = importedData.filter(c => c.isDuplicate && c.errors.length === 0);
  const invalidClients = importedData.filter(c => c.errors.length > 0);

  const handleImport = async () => {
    if (validClients.length === 0) {
      toast.error('No hay clientes válidos para importar');
      return;
    }

    setIsImporting(true);
    setStep('importing');

    try {
      const clientsToInsert = validClients.map(c => ({
        name: c.name,
        branch: c.branch || null,
        rfc: c.rfc || null,
        person_type: c.person_type,
        street: c.street || null,
        exterior_number: c.exterior_number || null,
        interior_number: c.interior_number || null,
        neighborhood: c.neighborhood || null,
        postal_code: c.postal_code || null,
        city: c.city || null,
        state: c.state || null,
        requires_review: c.requires_review,
        requires_counterreceipt: c.requires_counterreceipt,
        requires_portal_entry: c.requires_portal_entry,
      }));

      const { error } = await (supabase as any)
        .from('clients')
        .insert(clientsToInsert);

      if (error) throw error;

      let message = `${validClients.length} cliente(s) importado(s) correctamente`;
      if (duplicateClients.length > 0) {
        message += `. ${duplicateClients.length} duplicado(s) omitido(s)`;
      }
      toast.success(message);
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      onOpenChange(false);
      resetDialog();
    } catch (error) {
      console.error('Error importing clients:', error);
      toast.error('Error al importar los clientes');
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
            Importación Masiva de Clientes
          </DialogTitle>
          <DialogDescription>
            {step === 'upload' && 'Sube un archivo Excel con los clientes a importar'}
            {step === 'preview' && 'Revisa los datos antes de importar'}
            {step === 'importing' && 'Importando clientes...'}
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
                <strong>Columnas opcionales:</strong> Planta, RFC, Tipo de Persona, Calle, Número Exterior, Número Interior, Colonia, Código Postal, Ciudad, Estado, Requiere Revisión, Requiere Contrarrecibo, Requiere Portal
              </AlertDescription>
            </Alert>
          </div>
        )}

        {step === 'preview' && (
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                <span className="font-medium">{validClients.length} para importar</span>
              </div>
              {duplicateClients.length > 0 && (
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-yellow-600" />
                  <span className="font-medium">{duplicateClients.length} duplicados (se omitirán)</span>
                </div>
              )}
              {invalidClients.length > 0 && (
                <div className="flex items-center gap-2">
                  <XCircle className="h-5 w-5 text-red-600" />
                  <span className="font-medium">{invalidClients.length} con errores</span>
                </div>
              )}
            </div>

            <ScrollArea className="h-[400px] border rounded-md">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="sticky top-0 bg-background">Estado</TableHead>
                    <TableHead className="sticky top-0 bg-background">Nombre</TableHead>
                    <TableHead className="sticky top-0 bg-background">Planta</TableHead>
                    <TableHead className="sticky top-0 bg-background">RFC</TableHead>
                    <TableHead className="sticky top-0 bg-background">Tipo</TableHead>
                    <TableHead className="sticky top-0 bg-background">Ciudad</TableHead>
                    <TableHead className="sticky top-0 bg-background">Condiciones</TableHead>
                    <TableHead className="sticky top-0 bg-background">Notas</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {importedData.map((client, index) => (
                    <TableRow 
                      key={index} 
                      className={
                        client.errors.length > 0 
                          ? 'bg-destructive/10' 
                          : client.isDuplicate 
                            ? 'bg-yellow-50 dark:bg-yellow-950/20' 
                            : ''
                      }
                    >
                      <TableCell>
                        {client.errors.length > 0 ? (
                          <XCircle className="h-5 w-5 text-destructive" />
                        ) : client.isDuplicate ? (
                          <AlertTriangle className="h-5 w-5 text-yellow-600" />
                        ) : client.warnings.length > 0 ? (
                          <AlertTriangle className="h-5 w-5 text-yellow-600" />
                        ) : (
                          <CheckCircle2 className="h-5 w-5 text-green-600" />
                        )}
                      </TableCell>
                      <TableCell className="font-medium max-w-[200px] truncate">{client.name}</TableCell>
                      <TableCell>{client.branch || '-'}</TableCell>
                      <TableCell>{client.rfc || '-'}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {client.person_type === 'fisica' ? 'Física' : 'Moral'}
                        </Badge>
                      </TableCell>
                      <TableCell>{client.city || '-'}</TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {client.requires_review && <Badge variant="outline" className="text-xs">Rev</Badge>}
                          {client.requires_counterreceipt && <Badge variant="outline" className="text-xs">CR</Badge>}
                          {client.requires_portal_entry && <Badge variant="outline" className="text-xs">Portal</Badge>}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[200px]">
                        {client.errors.length > 0 && (
                          <div className="text-xs text-destructive">
                            {client.errors.join(', ')}
                          </div>
                        )}
                        {client.errors.length === 0 && client.warnings.length > 0 && (
                          <div className="text-xs text-amber-600 dark:text-amber-400">
                            {client.warnings.join(', ')}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>

            {invalidClients.length > 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  Los clientes con errores no serán importados. Corrige el archivo y vuelve a intentar.
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}

        {step === 'importing' && (
          <div className="flex flex-col items-center justify-center py-12">
            <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
            <p className="text-muted-foreground">Importando {validClients.length} cliente(s)...</p>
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
              <Button onClick={handleImport} disabled={validClients.length === 0}>
                Importar {validClients.length} cliente(s)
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
