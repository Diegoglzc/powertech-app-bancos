import { useState, useRef } from 'react';
import { CatalogosLayout } from '@/components/layout/CatalogosLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import * as XLSX from 'xlsx';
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
import { Plus, Search, Edit, Trash2, UserCheck, AlertTriangle, Loader2, Clock, Filter, X, Upload, Download, Power } from 'lucide-react';
import { toast } from 'sonner';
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

export default function CatalogosColaboradores() {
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
    email: '',
    phone: '',
    position: '',
    department: '',
  });

  const hasActiveFilters = filterBranch !== 'all' || filterPaymentScheme !== 'all' || filterPermission !== 'all' || searchQuery;

  const clearAllFilters = () => {
    setSearchQuery('');
    setFilterBranch('all');
    setFilterPaymentScheme('all');
    setFilterPermission('all');
  };

  const filteredCollaborators = collaborators.filter((c) => {
    if (searchQuery && !c.name.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    if (filterBranch !== 'all' && c.branch_id !== filterBranch) {
      return false;
    }
    if (filterPaymentScheme !== 'all' && c.payment_scheme !== filterPaymentScheme) {
      return false;
    }
    if (filterPermission !== 'all') {
      if (filterPermission === 'petty_cash' && !c.manages_petty_cash) return false;
      if (filterPermission === 'travel_expenses' && !c.uses_travel_expenses) return false;
      if (filterPermission === 'seller' && !c.is_seller) return false;
      if (filterPermission === 'none' && (c.manages_petty_cash || c.uses_travel_expenses || c.is_seller)) return false;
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
      email: '',
      phone: '',
      position: '',
      department: '',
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
        email: (collaborator as any).email || '',
        phone: (collaborator as any).phone || '',
        position: (collaborator as any).position || '',
        department: (collaborator as any).department || '',
      });
    } else {
      resetForm();
    }
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim() || !formData.branch_id) {
      toast.error('Nombre y sucursal son requeridos');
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
      setCollaboratorToDeactivate(collaborator);
      setDeactivateDialogOpen(true);
    } else {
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
        'Nombre': 'JUAN PÉREZ',
        'Sucursal': 'MONTERREY',
        'Esquema de Pago': 'quincenal',
        'Gestiona Caja Chica': 'No',
        'Utiliza Viáticos': 'Sí',
        'Es Vendedor': 'No'
      }
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    worksheet['!cols'] = [
      { wch: 25 }, { wch: 20 }, { wch: 18 }, { wch: 20 }, { wch: 18 }, { wch: 15 }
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

  const getBranchName = (branchId: string) => {
    const branch = branches.find(b => b.id === branchId);
    return branch?.name || '-';
  };

  if (isLoading) {
    return (
      <CatalogosLayout title="Colaboradores" subtitle="Gestión de colaboradores de la empresa">
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-48" />
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </CatalogosLayout>
    );
  }

  return (
    <CatalogosLayout title="Colaboradores" subtitle="Gestión de colaboradores de la empresa">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-4">
          <CardTitle className="flex items-center gap-2">
            <UserCheck className="h-5 w-5" />
            Colaboradores ({filteredCollaborators.length})
          </CardTitle>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <Button variant="outline" size="sm" onClick={downloadTemplate}>
              <Download className="h-4 w-4 mr-1" />
              Plantilla
            </Button>
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-4 w-4 mr-1" />
              Importar
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportFile}
              className="hidden"
            />
            <Button onClick={() => handleOpenDialog()}>
              <Plus className="h-4 w-4 mr-2" />
              Nuevo Colaborador
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="flex flex-wrap gap-4 mb-6">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por nombre..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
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
                <SelectItem value="seller">Vendedor</SelectItem>
                <SelectItem value="none">Sin permisos</SelectItem>
              </SelectContent>
            </Select>
            
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearAllFilters}>
                <X className="h-4 w-4 mr-1" />
                Limpiar
              </Button>
            )}
          </div>

          {/* Table */}
          {filteredCollaborators.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <UserCheck className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>{collaborators.length === 0 ? "No hay colaboradores registrados" : "No se encontraron colaboradores"}</p>
              {collaborators.length === 0 && (
                <Button onClick={() => handleOpenDialog()} className="mt-4">
                  <Plus className="h-4 w-4 mr-2" />
                  Registrar primer colaborador
                </Button>
              )}
            </div>
          ) : (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Sucursal</TableHead>
                    <TableHead>Esquema</TableHead>
                    <TableHead>Permisos</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Días restantes</TableHead>
                    <TableHead className="w-[120px]">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCollaborators.map((collaborator) => {
                    const remainingDays = !collaborator.is_active ? calculateRemainingDays(collaborator.deactivated_at) : null;
                    return (
                      <TableRow key={collaborator.id}>
                        <TableCell className="font-medium">{collaborator.name}</TableCell>
                        <TableCell>{getBranchName(collaborator.branch_id)}</TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {collaborator.payment_scheme === 'semanal' ? 'Semanal' : 'Quincenal'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1 flex-wrap">
                            {collaborator.is_seller && (
                              <Badge variant="secondary" className="text-xs">Vendedor</Badge>
                            )}
                            {collaborator.manages_petty_cash && (
                              <Badge variant="secondary" className="text-xs">Caja Chica</Badge>
                            )}
                            {collaborator.uses_travel_expenses && (
                              <Badge variant="secondary" className="text-xs">Viáticos</Badge>
                            )}
                            {!collaborator.is_seller && !collaborator.manages_petty_cash && !collaborator.uses_travel_expenses && (
                              <span className="text-muted-foreground text-sm">-</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={collaborator.is_active ? "default" : "secondary"}>
                            {collaborator.is_active ? "Activo" : "Inactivo"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {remainingDays !== null ? (
                            <div className="flex items-center gap-1">
                              <Clock className="h-3 w-3 text-amber-500" />
                              <span className={remainingDays <= 5 ? 'text-destructive font-medium' : 'text-amber-600'}>
                                {remainingDays} {remainingDays === 1 ? 'día' : 'días'}
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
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
                              onClick={() => handleToggleStatus(collaborator)}
                            >
                              <Power className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDeleteClick(collaborator.id)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Form Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={(open) => {
        setIsDialogOpen(open);
        if (!open) resetForm();
      }}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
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
          <form onSubmit={handleSubmit} className="flex-1 overflow-hidden flex flex-col">
            <div className="flex-1 overflow-y-auto space-y-6 px-1">
              {/* Basic Info */}
              <div className="space-y-4">
                <h3 className="font-medium">Información Básica</h3>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Nombre *</Label>
                    <Input
                      id="name"
                      placeholder="Nombre del colaborador"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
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
                        <SelectValue placeholder="Selecciona sucursal" />
                      </SelectTrigger>
                      <SelectContent>
                        {branches.map(branch => (
                          <SelectItem key={branch.id} value={branch.id}>
                            {branch.name}
                          </SelectItem>
                        ))}
                        <SelectItem value="__new__" className="text-primary">
                          + Crear nueva sucursal
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="payment_scheme">Esquema de Pago</Label>
                    <Select 
                      value={formData.payment_scheme} 
                      onValueChange={(v) => setFormData({ ...formData, payment_scheme: v as 'semanal' | 'quincenal' })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="quincenal">Quincenal</SelectItem>
                        <SelectItem value="semanal">Semanal</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="position">Puesto</Label>
                    <Input
                      id="position"
                      placeholder="Puesto o cargo"
                      value={formData.position}
                      onChange={(e) => setFormData({ ...formData, position: e.target.value })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="correo@ejemplo.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Teléfono</Label>
                    <Input
                      id="phone"
                      placeholder="Teléfono"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="department">Departamento</Label>
                  <Input
                    id="department"
                    placeholder="Departamento"
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  />
                </div>
              </div>

              {/* Permissions */}
              <div className="border rounded-lg p-4 space-y-4">
                <h3 className="font-medium">Permisos y Banderas</h3>
                
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="is_seller" className="font-medium">Es Vendedor</Label>
                    <p className="text-sm text-muted-foreground">Aparecerá en selectores de vendedor en Cobranza</p>
                  </div>
                  <Switch
                    id="is_seller"
                    checked={formData.is_seller}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_seller: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="manages_petty_cash" className="font-medium">Gestiona Caja Chica</Label>
                    <p className="text-sm text-muted-foreground">Puede aparecer en movimientos de Caja Chica</p>
                  </div>
                  <Switch
                    id="manages_petty_cash"
                    checked={formData.manages_petty_cash}
                    onCheckedChange={(checked) => setFormData({ ...formData, manages_petty_cash: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="uses_travel_expenses" className="font-medium">Utiliza Viáticos</Label>
                    <p className="text-sm text-muted-foreground">Puede aparecer en movimientos de Viáticos</p>
                  </div>
                  <Switch
                    id="uses_travel_expenses"
                    checked={formData.uses_travel_expenses}
                    onCheckedChange={(checked) => setFormData({ ...formData, uses_travel_expenses: checked })}
                  />
                </div>
              </div>
            </div>

            <DialogFooter className="pt-4 border-t mt-4">
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancelar
              </Button>
              <Button 
                type="submit" 
                disabled={createCollaborator.isPending || updateCollaborator.isPending}
              >
                {createCollaborator.isPending || updateCollaborator.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Guardando...
                  </>
                ) : editingCollaborator ? 'Actualizar' : 'Crear Colaborador'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Branch Dialog */}
      <Dialog open={isNewBranchDialogOpen} onOpenChange={setIsNewBranchDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Nueva Sucursal</DialogTitle>
            <DialogDescription>Crea una nueva sucursal para asignar al colaborador</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nombre de la sucursal</Label>
              <Input
                value={newBranchName}
                onChange={(e) => setNewBranchName(e.target.value)}
                placeholder="Nombre de la sucursal"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNewBranchDialogOpen(false)}>
              Cancelar
            </Button>
            <Button 
              onClick={() => {
                if (newBranchName.trim()) {
                  createBranch.mutate(newBranchName.trim().toUpperCase(), {
                    onSuccess: (newBranch) => {
                      setFormData({ ...formData, branch_id: newBranch.id });
                      setNewBranchName('');
                      setIsNewBranchDialogOpen(false);
                    }
                  });
                }
              }}
              disabled={!newBranchName.trim() || createBranch.isPending}
            >
              {createBranch.isPending ? 'Creando...' : 'Crear'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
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

      {/* Deactivate Dialog */}
      <AlertDialog open={deactivateDialogOpen} onOpenChange={setDeactivateDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              ¿Desactivar colaborador?
            </AlertDialogTitle>
            <AlertDialogDescription>
              El colaborador será desactivado y eliminado automáticamente en {DAYS_BEFORE_DELETION} días si no se reactiva.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeactivate}>
              Desactivar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Import Preview */}
      {importPreviewData && (
        <ImportPreviewDialog
          open={importPreviewOpen}
          onOpenChange={setImportPreviewOpen}
          previewData={importPreviewData}
          onImportComplete={() => setImportPreviewData(null)}
        />
      )}
    </CatalogosLayout>
  );
}
