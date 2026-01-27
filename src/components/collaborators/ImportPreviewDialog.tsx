import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Loader2, AlertTriangle, Check, X, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';
import { useBranches } from '@/hooks/useBranches';

export interface ImportCollaborator {
  name: string;
  branch_name: string; // Name for display/matching
  branch_id?: string; // Will be resolved during import
  payment_scheme: 'semanal' | 'quincenal';
  manages_petty_cash: boolean;
  uses_travel_expenses: boolean;
}

export interface ImportPreviewData {
  validCollaborators: ImportCollaborator[];
  duplicates: ImportCollaborator[];
  newBranches: string[];
  existingBranches: string[];
}

interface ImportPreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  previewData: ImportPreviewData | null;
  onImportComplete: () => void;
}

export function ImportPreviewDialog({
  open,
  onOpenChange,
  previewData,
  onImportComplete,
}: ImportPreviewDialogProps) {
  const [isImporting, setIsImporting] = useState(false);
  const [newBranchDialogOpen, setNewBranchDialogOpen] = useState(false);
  const [pendingBranches, setPendingBranches] = useState<string[]>([]);
  const [branchDecisions, setBranchDecisions] = useState<Record<string, boolean>>({});
  const [currentBranchIndex, setCurrentBranchIndex] = useState(0);
  const queryClient = useQueryClient();
  const { data: existingBranchesData = [] } = useBranches();

  if (!previewData) return null;

  const { validCollaborators, duplicates, newBranches } = previewData;

  const handleStartImport = () => {
    if (newBranches.length > 0) {
      setPendingBranches(newBranches);
      setCurrentBranchIndex(0);
      setBranchDecisions({});
      setNewBranchDialogOpen(true);
    } else {
      executeImport({});
    }
  };

  const handleBranchDecision = (createBranch: boolean) => {
    const currentBranch = pendingBranches[currentBranchIndex];
    const newDecisions = { ...branchDecisions, [currentBranch]: createBranch };
    setBranchDecisions(newDecisions);

    if (currentBranchIndex < pendingBranches.length - 1) {
      setCurrentBranchIndex(currentBranchIndex + 1);
    } else {
      setNewBranchDialogOpen(false);
      executeImport(newDecisions);
    }
  };

  const executeImport = async (decisions: Record<string, boolean>) => {
    setIsImporting(true);

    try {
      // Create new branches that user approved and collect their IDs
      const branchNameToId: Record<string, string> = {};
      
      // Map existing branches
      existingBranchesData.forEach(b => {
        branchNameToId[b.name.toUpperCase()] = b.id;
      });

      // Create new branches that user approved
      const branchesToCreate = Object.entries(decisions)
        .filter(([_, create]) => create)
        .map(([branch]) => branch);

      for (const branchName of branchesToCreate) {
        const { data: newBranch, error } = await supabase
          .from('branches')
          .insert({ name: branchName.toUpperCase() })
          .select()
          .single();
        
        if (error && !error.message.includes('duplicate')) {
          console.error('Error creating branch:', error);
        } else if (newBranch) {
          branchNameToId[branchName.toUpperCase()] = newBranch.id;
        }
      }

      // Filter collaborators based on branch decisions
      const skippedBranches = Object.entries(decisions)
        .filter(([_, create]) => !create)
        .map(([branch]) => branch.toUpperCase());

      const collaboratorsToInsert = validCollaborators
        .filter((c) => !skippedBranches.includes(c.branch_name.toUpperCase()))
        .map((c) => ({
          name: c.name,
          branch_id: branchNameToId[c.branch_name.toUpperCase()],
          payment_scheme: c.payment_scheme,
          manages_petty_cash: c.manages_petty_cash,
          uses_travel_expenses: c.uses_travel_expenses,
        }))
        .filter((c) => c.branch_id); // Only include collaborators with valid branch_id

      if (collaboratorsToInsert.length === 0) {
        toast.warning('No hay colaboradores para importar después de aplicar las decisiones');
        onOpenChange(false);
        return;
      }

      // Insert collaborators
      const { error } = await supabase
        .from('collaborators')
        .insert(collaboratorsToInsert as any);

      if (error) throw error;

      const skippedCount = validCollaborators.length - collaboratorsToInsert.length;
      let message = `${collaboratorsToInsert.length} colaboradores importados`;
      if (skippedCount > 0) {
        message += ` (${skippedCount} omitidos por sucursal no creada)`;
      }
      if (duplicates.length > 0) {
        message += ` - ${duplicates.length} duplicados ignorados`;
      }

      toast.success(message);
      queryClient.invalidateQueries({ queryKey: ['collaborators'] });
      queryClient.invalidateQueries({ queryKey: ['branches'] });
      onOpenChange(false);
      onImportComplete();
    } catch (error) {
      console.error('Error importing:', error);
      toast.error('Error al importar colaboradores');
    } finally {
      setIsImporting(false);
    }
  };

  const currentBranch = pendingBranches[currentBranchIndex];

  return (
    <>
      <Dialog open={open && !newBranchDialogOpen} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl max-h-[90vh]">
          <DialogHeader>
            <DialogTitle>Vista previa de importación</DialogTitle>
            <DialogDescription>
              Revisa los colaboradores que se importarán
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Summary */}
            <div className="flex flex-wrap gap-3">
              <Badge variant="default" className="text-sm">
                <Check className="h-3 w-3 mr-1" />
                {validCollaborators.length} para importar
              </Badge>
              {duplicates.length > 0 && (
                <Badge variant="secondary" className="text-sm bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  {duplicates.length} duplicados (se omitirán)
                </Badge>
              )}
              {newBranches.length > 0 && (
                <Badge variant="secondary" className="text-sm">
                  <Plus className="h-3 w-3 mr-1" />
                  {newBranches.length} sucursales nuevas
                </Badge>
              )}
            </div>

            {/* Duplicates warning */}
            {duplicates.length > 0 && (
              <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 text-sm">
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-medium mb-2">
                  <AlertTriangle className="h-4 w-4" />
                  Colaboradores duplicados (se omitirán automáticamente)
                </div>
                <div className="flex flex-wrap gap-1">
                  {duplicates.map((d, i) => (
                    <Badge key={i} variant="outline" className="text-xs">
                      {d.name}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* New branches info */}
            {newBranches.length > 0 && (
              <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 text-sm">
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-medium mb-2">
                  <AlertTriangle className="h-4 w-4" />
                  Se encontraron sucursales que no existen
                </div>
                <p className="text-amber-600 dark:text-amber-400 mb-2">
                  Se te preguntará si deseas crear cada una al continuar:
                </p>
                <div className="flex flex-wrap gap-1">
                  {newBranches.map((b, i) => (
                    <Badge key={i} variant="outline" className="text-xs">
                      {b}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Collaborators table */}
            <ScrollArea className="h-[300px] rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Sucursal</TableHead>
                    <TableHead>Esquema</TableHead>
                    <TableHead>Caja Chica</TableHead>
                    <TableHead>Viáticos</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {validCollaborators.map((c, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          {c.branch_name}
                          {newBranches.includes(c.branch_name) && (
                            <Badge variant="secondary" className="text-xs">Nueva</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="capitalize">{c.payment_scheme}</TableCell>
                      <TableCell>
                        {c.manages_petty_cash ? (
                          <Check className="h-4 w-4 text-green-600" />
                        ) : (
                          <X className="h-4 w-4 text-muted-foreground" />
                        )}
                      </TableCell>
                      <TableCell>
                        {c.uses_travel_expenses ? (
                          <Check className="h-4 w-4 text-green-600" />
                        ) : (
                          <X className="h-4 w-4 text-muted-foreground" />
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleStartImport}
              disabled={validCollaborators.length === 0 || isImporting}
            >
              {isImporting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Importar {validCollaborators.length} colaboradores
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New Branch Decision Dialog */}
      <AlertDialog open={newBranchDialogOpen} onOpenChange={setNewBranchDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-primary" />
              Nueva sucursal detectada ({currentBranchIndex + 1}/{pendingBranches.length})
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-3">
              <p>
                La sucursal <strong className="text-foreground">"{currentBranch}"</strong> no existe en la base de datos.
              </p>
              <p>¿Deseas crearla para continuar con la importación?</p>
              <div className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                Si seleccionas "No", los colaboradores con esta sucursal serán omitidos.
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => handleBranchDecision(false)}>
              No, omitir colaboradores
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => handleBranchDecision(true)}>
              Sí, crear sucursal
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
