import { useState, useRef } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import * as XLSX from 'xlsx';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { ImportPreviewDialog, ImportPreviewData, ImportCollaborator } from '@/components/collaborators/ImportPreviewDialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Plus, Search, Edit, Trash2, Users, AlertTriangle, Loader2, Clock, Filter, X, Upload, Download } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import {
  useAllCollaborators,
  useCreateCollaborator,
  useUpdateCollaborator,
  useToggleCollaboratorStatus,
  useDeleteCollaborator,
  Collaborator,
} from '@/hooks/useCollaborators';
import { useBranches, useCreateBranch } from '@/hooks/useBranches';

const DAYS_BEFORE_DELETION = 20;

const calculateRemainingDays = (deactivatedAt: string | null): number | null => {
  if (!deactivatedAt) return null;
  const deactivatedDate = new Date(deactivatedAt);
  const deleteDate = new Date(deactivatedDate);
  deleteDate.setDate(deleteDate.getDate() + DAYS_BEFORE_DELETION);
  const now = new Date();
  const diffTime = deleteDate.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
};

export default function Collaborators() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCollaborator, setEditingCollaborator] = useState<Collaborator | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [collaboratorToDelete, setCollaboratorToDelete] = useState<string | null>(null);
  const [deactivateDialogOpen, setDeactivateDialogOpen] = useState(false);
  const [collaboratorToDeactivate, setCollaboratorToDeactivate] = useState<Collaborator | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterBranch, setFilterBranch] = useState('all');
  const [filterPaymentScheme, setFilterPaymentScheme] = useState('all');
  const [filterPermission, setFilterPermission] = useState('all');

  const { data: collaborators = [], isLoading } = useAllCollaborators();
  const { data: branches = [] } = useBranches();
  const createCollaborator = useCreateCollaborator();
  const updateCollaborator = useUpdateCollaborator();
  const toggleStatus = useToggleCollaboratorStatus();
  const deleteCollaborator = useDeleteCollaborator();
  const createBranch = useCreateBranch();
  
  const [newBranchName, setNewBranchName] = useState('');
  const [isNewBranchDialogOpen, setIsNewBranchDialogOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importPreviewOpen, setImportPreviewOpen] = useState(false);
  const [importPreviewData, setImportPreviewData] = useState<ImportPreviewData | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    branch_id: '',
    payment_scheme: 'quincenal' as 'semanal' | 'quincenal',
    manages_petty_cash: false,
    uses_travel_expenses: false,
    is_seller: false,
  });

  const hasActiveFilters = filterBranch !== 'all' || filterPaymentScheme !== 'all' || filterPermission !== 'all' || searchQuery;

  const clearAllFilters = () => {
    setSearchQuery('');
    setFilterBranch('all');
    setFilterPaymentScheme('all');
    setFilterPermission('all');
  };

  const filteredCollaborators = collaborators.filter((c) => {
    // Filter by name search
    if (searchQuery && !c.name.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    
    // Filter by branch (using branch_id now)
    if (filterBranch !== 'all' && c.branch_id !== filterBranch) {
      return false;
    }
    
    // Filter by payment scheme
    if (filterPaymentScheme !== 'all' && c.payment_scheme !== filterPaymentScheme) {
      return false;
    }
    
    // Filter by permission
    if (filterPermission !== 'all') {
      if (filterPermission === 'petty_cash' && !c.manages_petty_cash) return false;
      if (filterPermission === 'travel_expenses' && !c.uses_travel_expenses) return false;
      if (filterPermission === 'none' && (c.manages_petty_cash || c.uses_travel_expenses)) return false;
    }
    
    return true;
  });

  const resetForm = () => {
    setFormData({
      name: '',
      branch_id: '',
      payment_scheme: 'quincenal',
      manages_petty_cash: false,
      uses_travel_expenses: false,
      is_seller: false,
    });
    setEditingCollaborator(null);
  };

  const handleOpenDialog = (collaborator?: Collaborator) => {
    if (collaborator) {
      setEditingCollaborator(collaborator);
      setFormData({
        name: collaborator.name,
        branch_id: collaborator.branch_id,
        payment_scheme: collaborator.payment_scheme as 'semanal' | 'quincenal',
        manages_petty_cash: collaborator.manages_petty_cash,
        uses_travel_expenses: collaborator.uses_travel_expenses,
        is_seller: collaborator.is_seller,
      });
    } else {
      resetForm();
    }
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim() || !formData.branch_id) {
      return;
    }

    if (editingCollaborator) {
      updateCollaborator.mutate(
        { ...formData, id: editingCollaborator.id },
        {
          onSuccess: () => {
            setIsDialogOpen(false);
            resetForm();
          },
        }
      );
    } else {
      createCollaborator.mutate(formData, {
        onSuccess: () => {
          setIsDialogOpen(false);
          resetForm();
        },
      });
    }
  };

  const handleDeleteClick = (id: string) => {
    setCollaboratorToDelete(id);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (collaboratorToDelete) {
      deleteCollaborator.mutate(collaboratorToDelete, {
        onSuccess: () => {
          setDeleteDialogOpen(false);
          setCollaboratorToDelete(null);
        },
      });
    }
  };

  const handleToggleStatus = (collaborator: Collaborator) => {
    if (collaborator.is_active) {
      // Show warning dialog when deactivating
      setCollaboratorToDeactivate(collaborator);
      setDeactivateDialogOpen(true);
    } else {
      // Reactivate directly
      toggleStatus.mutate(
        { id: collaborator.id, is_active: true },
        {
          onSuccess: () => {
            toast.success('Colaborador reactivado correctamente');
          },
        }
      );
    }
  };

  const confirmDeactivate = () => {
    if (!collaboratorToDeactivate) return;
    
    toggleStatus.mutate(
      { id: collaboratorToDeactivate.id, is_active: false },
      {
        onSuccess: () => {
          toast.success('Colaborador desactivado. Será eliminado automáticamente en 20 días si no se reactiva.');
          setDeactivateDialogOpen(false);
          setCollaboratorToDeactivate(null);
        },
      }
    );
  };

  const downloadTemplate = () => {
    const templateData = [
      {
        'Nombre': 'Juan Pérez',
        'Sucursal': 'Monterrey',
        'Esquema de Pago': 'quincenal',
        'Gestiona Caja Chica': 'No',
        'Utiliza Viáticos': 'Sí'
      },
      {
        'Nombre': 'María García',
        'Sucursal': 'Guadalajara', 
        'Esquema de Pago': 'semanal',
        'Gestiona Caja Chica': 'Sí',
        'Utiliza Viáticos': 'No'
      }
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    
    // Set column widths
    worksheet['!cols'] = [
      { wch: 25 }, // Nombre
      { wch: 20 }, // Sucursal
      { wch: 18 }, // Esquema de Pago
      { wch: 20 }, // Gestiona Caja Chica
      { wch: 18 }, // Utiliza Viáticos
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Colaboradores');
    
    XLSX.writeFile(workbook, 'plantilla_colaboradores.xlsx');
    toast.success('Plantilla descargada');
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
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

      // Parse all rows to uppercase
      const parsedCollaborators: ImportCollaborator[] = jsonData.map((row) => {
        const name = String(row['Nombre'] || '').trim().toUpperCase();
        const branch_name = String(row['Sucursal'] || '').trim().toUpperCase();
        const paymentScheme = String(row['Esquema de Pago'] || 'quincenal').toLowerCase().trim();
        const managesPettyCash = ['sí', 'si', 'yes', '1', 'true'].includes(
          String(row['Gestiona Caja Chica'] || '').toLowerCase().trim()
        );
        const usesTravelExpenses = ['sí', 'si', 'yes', '1', 'true'].includes(
          String(row['Utiliza Viáticos'] || '').toLowerCase().trim()
        );

        return {
          name,
          branch_name,
          payment_scheme: (paymentScheme === 'semanal' ? 'semanal' : 'quincenal') as 'semanal' | 'quincenal',
          manages_petty_cash: managesPettyCash,
          uses_travel_expenses: usesTravelExpenses,
        };
      }).filter(c => c.name && c.branch_name);

      if (parsedCollaborators.length === 0) {
        toast.error('No se encontraron colaboradores válidos en el archivo');
        return;
      }

      // Check for duplicates against existing collaborators
      const existingNames = collaborators.map(c => c.name.toUpperCase());
      const duplicates: ImportCollaborator[] = [];
      const validCollaborators: ImportCollaborator[] = [];
      const seenNames = new Set<string>();

      for (const collab of parsedCollaborators) {
        const upperName = collab.name.toUpperCase();
        if (existingNames.includes(upperName) || seenNames.has(upperName)) {
          duplicates.push(collab);
        } else {
          validCollaborators.push(collab);
          seenNames.add(upperName);
        }
      }

      // Check for new branches
      const existingBranchNames = branches.map(b => b.name.toUpperCase());
      const uniqueBranches = [...new Set(validCollaborators.map(c => c.branch_name.toUpperCase()))];
      const newBranches = uniqueBranches.filter(b => !existingBranchNames.includes(b));
      const existingBranches = uniqueBranches.filter(b => existingBranchNames.includes(b));

      setImportPreviewData({
        validCollaborators,
        duplicates,
        newBranches,
        existingBranches,
      });
      setImportPreviewOpen(true);
    } catch (error) {
      console.error('Error reading file:', error);
      toast.error('Error al leer el archivo');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <MainLayout title="Colaboradores" subtitle="Gestión de colaboradores de la empresa">
      {/* Toolbar */}
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 input-focus"
            />
          </div>
          
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Filter className="h-4 w-4" />
            <span>Filtros:</span>
          </div>
          
          <Select value={filterBranch} onValueChange={setFilterBranch}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Sucursal" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las sucursales</SelectItem>
              {branches.map(branch => (
                <SelectItem key={branch.id} value={branch.id}>
                  {branch.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          <Select value={filterPaymentScheme} onValueChange={setFilterPaymentScheme}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Esquema de pago" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los esquemas</SelectItem>
              <SelectItem value="semanal">Semanal</SelectItem>
              <SelectItem value="quincenal">Quincenal</SelectItem>
            </SelectContent>
          </Select>
          
          <Select value={filterPermission} onValueChange={setFilterPermission}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Permisos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los permisos</SelectItem>
              <SelectItem value="petty_cash">Caja Chica</SelectItem>
              <SelectItem value="travel_expenses">Viáticos</SelectItem>
              <SelectItem value="none">Sin permisos</SelectItem>
            </SelectContent>
          </Select>
          
          {hasActiveFilters && (
            <Button 
              variant="ghost" 
              size="sm"
              onClick={clearAllFilters}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4 mr-1" />
              Limpiar
            </Button>
           )}
        </div>
        
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            <Button 
              variant="outline" 
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4 mr-2" />
              Importar
            </Button>
            <Button 
              variant="ghost" 
              size="sm"
              onClick={downloadTemplate}
              className="text-muted-foreground hover:text-foreground"
              title="Descargar plantilla"
            >
              <Download className="h-4 w-4" />
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>

          <Dialog open={isDialogOpen} onOpenChange={(open) => {
            setIsDialogOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                <Plus className="h-4 w-4 mr-2" />
                Nuevo Colaborador
              </Button>
            </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingCollaborator ? 'Editar Colaborador' : 'Nuevo Colaborador'}
              </DialogTitle>
              <DialogDescription>
                {editingCollaborator
                  ? 'Modifica los datos del colaborador'
                  : 'Registra un nuevo colaborador de la empresa'}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit}>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Nombre *</Label>
                  <Input
                    id="name"
                    placeholder="Nombre del colaborador"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="input-focus"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="branch">Sucursal *</Label>
                  <Select 
                    value={formData.branch_id} 
                    onValueChange={(v) => {
                      if (v === '__new__') {
                        setIsNewBranchDialogOpen(true);
                      } else {
                        setFormData({ ...formData, branch_id: v });
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar sucursal" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__new__" className="text-primary font-medium">
                        <span className="flex items-center gap-2">
                          <Plus className="h-4 w-4" />
                          Crear nueva sucursal
                        </span>
                      </SelectItem>
                      {branches.map(branch => (
                        <SelectItem key={branch.id} value={branch.id}>
                          {branch.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="payment_scheme">Esquema de Pago *</Label>
                  <Select 
                    value={formData.payment_scheme} 
                    onValueChange={(v) => setFormData({ ...formData, payment_scheme: v as 'semanal' | 'quincenal' })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar esquema" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="semanal">Semanal</SelectItem>
                      <SelectItem value="quincenal">Quincenal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-3">
                  <Label>Permisos</Label>
                  <p className="text-sm text-muted-foreground">Opcional: marca si gestiona caja chica y/o utiliza viáticos.</p>
                  
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="petty_cash"
                      checked={formData.manages_petty_cash}
                      onCheckedChange={(checked) =>
                        setFormData({ ...formData, manages_petty_cash: checked === true })
                      }
                    />
                    <Label htmlFor="petty_cash" className="cursor-pointer">
                      Gestiona caja chica
                    </Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="travel_expenses"
                      checked={formData.uses_travel_expenses}
                      onCheckedChange={(checked) =>
                        setFormData({ ...formData, uses_travel_expenses: checked === true })
                      }
                    />
                    <Label htmlFor="travel_expenses" className="cursor-pointer">
                      Utiliza viáticos
                    </Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="is_seller"
                      checked={formData.is_seller}
                      onCheckedChange={(checked) =>
                        setFormData({ ...formData, is_seller: checked === true })
                      }
                    />
                    <Label htmlFor="is_seller" className="cursor-pointer">
                      Es vendedor
                    </Label>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsDialogOpen(false);
                    resetForm();
                  }}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={
                    !formData.name.trim() ||
                    !formData.branch_id ||
                    createCollaborator.isPending ||
                    updateCollaborator.isPending
                  }
                >
                  {editingCollaborator ? 'Guardar Cambios' : 'Crear Colaborador'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Sucursal</TableHead>
              <TableHead>Esquema de Pago</TableHead>
              <TableHead>Permisos</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-center">Días restantes</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              [...Array(5)].map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-40" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                </TableRow>
              ))
            ) : filteredCollaborators.length === 0 ? (
            <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  <Users className="h-12 w-12 mx-auto mb-2 opacity-40" />
                  <p>No hay colaboradores registrados</p>
                </TableCell>
              </TableRow>
            ) : (
              filteredCollaborators.map((collaborator) => {
                const remainingDays = !collaborator.is_active ? calculateRemainingDays(collaborator.deactivated_at) : null;
                return (
                <TableRow key={collaborator.id}>
                  <TableCell className="font-medium">{collaborator.name}</TableCell>
                  <TableCell>{collaborator.branches?.name || '-'}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs capitalize">
                      {collaborator.payment_scheme}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1 flex-wrap">
                      {collaborator.manages_petty_cash && (
                        <Badge variant="outline" className="text-xs">Caja Chica</Badge>
                      )}
                      {collaborator.uses_travel_expenses && (
                        <Badge variant="outline" className="text-xs">Viáticos</Badge>
                      )}
                      {collaborator.is_seller && (
                        <Badge variant="outline" className="text-xs bg-accent/10 text-accent border-accent/30">Vendedor</Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={collaborator.is_active ? 'default' : 'secondary'}
                      className="cursor-pointer"
                      onClick={() => handleToggleStatus(collaborator)}
                    >
                      {collaborator.is_active ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center">
                    {remainingDays !== null ? (
                      <div className="flex items-center justify-center gap-1">
                        <Clock className="h-3 w-3 text-amber-500" />
                        <span className={remainingDays <= 5 ? 'text-destructive font-medium' : 'text-amber-600'}>
                          {remainingDays} {remainingDays === 1 ? 'día' : 'días'}
                        </span>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleOpenDialog(collaborator)}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        onClick={() => handleDeleteClick(collaborator.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar colaborador?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. El colaborador será eliminado permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Deactivation Warning Dialog */}
      <AlertDialog open={deactivateDialogOpen} onOpenChange={setDeactivateDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Desactivar colaborador
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-3">
              <p>
                Estás por desactivar a <strong>{collaboratorToDeactivate?.name}</strong>.
              </p>
              <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 text-amber-800 dark:text-amber-200 text-sm">
                <strong>Importante:</strong> Los colaboradores inactivos se eliminan automáticamente 
                después de <strong>20 días</strong> para mantener limpia la base de datos.
                Los movimientos asociados no se verán afectados.
              </div>
              <p className="text-sm">
                Puedes reactivar el colaborador en cualquier momento antes de que se cumpla el plazo.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeactivate}
              className="bg-amber-600 text-white hover:bg-amber-700"
            >
              {toggleStatus.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Desactivar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* New Branch Dialog */}
      <Dialog open={isNewBranchDialogOpen} onOpenChange={setIsNewBranchDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nueva Sucursal</DialogTitle>
            <DialogDescription>
              Agrega una nueva sucursal al catálogo
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nombre de la Sucursal *</Label>
              <Input
                placeholder="Ej: Matriz, Durango, CDMX..."
                value={newBranchName}
                onChange={(e) => setNewBranchName(e.target.value)}
                className="input-focus"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setIsNewBranchDialogOpen(false);
                setNewBranchName('');
              }}
            >
              Cancelar
            </Button>
            <Button
              onClick={() => {
                if (newBranchName.trim()) {
                  createBranch.mutate(newBranchName.trim(), {
                    onSuccess: (createdBranch) => {
                      setFormData(prev => ({ ...prev, branch_id: createdBranch.id }));
                      setIsNewBranchDialogOpen(false);
                      setNewBranchName('');
                    }
                  });
                }
              }}
              disabled={!newBranchName.trim() || createBranch.isPending}
            >
              {createBranch.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Crear Sucursal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Import Preview Dialog */}
      <ImportPreviewDialog
        open={importPreviewOpen}
        onOpenChange={setImportPreviewOpen}
        previewData={importPreviewData}
        onImportComplete={() => setImportPreviewData(null)}
      />
    </MainLayout>
  );
}
