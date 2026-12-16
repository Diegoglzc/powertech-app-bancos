import { useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { 
  Plus, 
  MoreHorizontal,
  Edit,
  Power,
  Trash2,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  CheckCircle,
  XCircle,
  Loader2,
  FileText,
  Hash,
  Landmark,
  Eye
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { 
  useCategories, 
  useCreateCategory, 
  useUpdateCategory,
  useToggleCategoryStatus,
  useDeleteCategory,
  useCategoryHasMovements
} from '@/hooks/useCategories';
import type { Database } from '@/integrations/supabase/types';

type MovementType = Database['public']['Enums']['movement_type'];
type CategoryRow = Database['public']['Tables']['movement_categories']['Row'];
type InputMode = 'reference' | 'description';

interface Category extends Omit<CategoryRow, 'input_mode'> {
  input_mode: string | null;
}

const typeConfig = {
  income: { icon: ArrowDownLeft, label: 'Ingreso', badgeClass: 'badge-income' },
  expense: { icon: ArrowUpRight, label: 'Egreso', badgeClass: 'badge-expense' },
  transfer: { icon: ArrowLeftRight, label: 'Traspaso', badgeClass: 'badge-transfer' },
};

export default function Categories() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [filterType, setFilterType] = useState<string>('all');
  
  const [formData, setFormData] = useState({
    name: '',
    type: 'expense' as MovementType,
    description: '',
    inputMode: 'description' as InputMode,
    taxSuppliersOnly: false,
  });

  const [editFormData, setEditFormData] = useState({
    name: '',
    description: '',
    inputMode: 'description' as InputMode,
    taxSuppliersOnly: false,
  });

  // Solo el administrador modifica el catálogo; las demás cuentas lo consultan.
  const { isAdmin } = useAuth();
  const { data: categories = [], isLoading } = useCategories();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const toggleStatus = useToggleCategoryStatus();
  const deleteCategory = useDeleteCategory();
  const { data: hasMovements } = useCategoryHasMovements(selectedCategory?.id || null);

  const filteredCategories = categories.filter(c => 
    filterType === 'all' || c.type === filterType
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error('El nombre es requerido');
      return;
    }
    
    await createCategory.mutateAsync({
      name: formData.name,
      type: formData.type,
      description: formData.description || null,
      input_mode: formData.type !== 'transfer' ? formData.inputMode : undefined,
      tax_suppliers_only: formData.type === 'expense' && formData.taxSuppliersOnly,
    });
    
    setIsDialogOpen(false);
    setFormData({ name: '', type: 'expense', description: '', inputMode: 'description', taxSuppliersOnly: false });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCategory || !editFormData.name.trim()) {
      toast.error('El nombre es requerido');
      return;
    }
    
    await updateCategory.mutateAsync({
      id: selectedCategory.id,
      name: editFormData.name,
      description: editFormData.description || null,
      input_mode: selectedCategory.type !== 'transfer' ? editFormData.inputMode : undefined,
      tax_suppliers_only: selectedCategory.type === 'expense' && editFormData.taxSuppliersOnly,
    });
    
    setIsEditDialogOpen(false);
    setSelectedCategory(null);
  };

  const handleToggleStatus = async (category: Category) => {
    await toggleStatus.mutateAsync({
      id: category.id,
      isActive: !category.is_active,
    });
  };

  const handleDelete = async () => {
    if (!selectedCategory) return;
    
    await deleteCategory.mutateAsync(selectedCategory.id);
    setIsDeleteDialogOpen(false);
    setSelectedCategory(null);
  };

  const openEditDialog = (category: Category) => {
    setSelectedCategory(category);
    setEditFormData({
      name: category.name,
      description: category.description || '',
      inputMode: (category.input_mode as InputMode) || 'description',
      taxSuppliersOnly: !!category.tax_suppliers_only,
    });
    setIsEditDialogOpen(true);
  };

  const openDeleteDialog = (category: Category) => {
    setSelectedCategory(category);
    setIsDeleteDialogOpen(true);
  };

  const incomeCount = categories.filter(c => c.type === 'income').length;
  const expenseCount = categories.filter(c => c.type === 'expense').length;
  const transferCount = categories.filter(c => c.type === 'transfer').length;

  return (
    <MainLayout title="Tipos de Movimiento" subtitle="Categorías para clasificar las transacciones">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="flex gap-2">
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Filtrar por tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los tipos</SelectItem>
              <SelectItem value="income">Ingresos</SelectItem>
              <SelectItem value="expense">Egresos</SelectItem>
              <SelectItem value="transfer">Traspasos</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex-1" />

        {!isAdmin && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="categories-readonly">
            <Eye className="h-4 w-4" />
            Solo consulta. Si falta alguna categoría, pídela al administrador.
          </p>
        )}
        {isAdmin && (
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
              <Plus className="h-4 w-4 mr-2" />
              Nueva Categoría
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nueva Categoría de Movimiento</DialogTitle>
              <DialogDescription>
                Cree una nueva categoría para clasificar sus movimientos
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit}>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Nombre *</Label>
                  <Input
                    placeholder="Ej: Pago de servicios, Cobro de factura..."
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    className="input-focus"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Tipo de Movimiento *</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['income', 'expense', 'transfer'] as MovementType[]).map(type => {
                      const config = typeConfig[type];
                      const Icon = config.icon;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setFormData({...formData, type})}
                          className={cn(
                            'flex items-center justify-center gap-2 rounded-lg border-2 p-3 transition-all',
                            formData.type === type 
                              ? 'border-primary bg-primary/5' 
                              : 'border-border hover:border-muted-foreground/30'
                          )}
                        >
                          <Icon className={cn('h-4 w-4', 
                            type === 'income' && 'text-success',
                            type === 'expense' && 'text-destructive',
                            type === 'transfer' && 'text-secondary'
                          )} />
                          <span className="text-sm font-medium">{config.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Descripción</Label>
                  <Textarea
                    placeholder="Descripción opcional de la categoría..."
                    value={formData.description}
                    onChange={(e) => setFormData({...formData, description: e.target.value})}
                    className="input-focus resize-none"
                    rows={2}
                  />
                </div>

                {/* Input Mode - Solo para Ingresos y Egresos */}
                {formData.type !== 'transfer' && (
                  <div className="space-y-3">
                    <Label>Modo de Registro al crear movimientos *</Label>
                    <RadioGroup
                      value={formData.inputMode}
                      onValueChange={(value: InputMode) => setFormData({...formData, inputMode: value})}
                      className="space-y-2"
                    >
                      <div className={cn(
                        "flex items-start space-x-3 rounded-lg border-2 p-3 cursor-pointer transition-all",
                        formData.inputMode === 'reference' 
                          ? 'border-primary bg-primary/5' 
                          : 'border-border hover:border-muted-foreground/30'
                      )}>
                        <RadioGroupItem value="reference" id="reference" className="mt-0.5" />
                        <div className="flex-1">
                          <Label htmlFor="reference" className="flex items-center gap-2 cursor-pointer font-medium">
                            <Hash className="h-4 w-4 text-primary" />
                            Referencia obligatoria
                          </Label>
                          <p className="text-xs text-muted-foreground mt-1">
                            Formato: "[Categoría] - [Cliente/Proveedor] - [Referencia]"
                          </p>
                        </div>
                      </div>
                      <div className={cn(
                        "flex items-start space-x-3 rounded-lg border-2 p-3 cursor-pointer transition-all",
                        formData.inputMode === 'description' 
                          ? 'border-primary bg-primary/5' 
                          : 'border-border hover:border-muted-foreground/30'
                      )}>
                        <RadioGroupItem value="description" id="description" className="mt-0.5" />
                        <div className="flex-1">
                          <Label htmlFor="description" className="flex items-center gap-2 cursor-pointer font-medium">
                            <FileText className="h-4 w-4 text-primary" />
                            Descripción textual
                          </Label>
                          <p className="text-xs text-muted-foreground mt-1">
                            Formato: "[Categoría] - [Descripción libre]"
                          </p>
                        </div>
                      </div>
                    </RadioGroup>
                  </div>
                )}

                {/* Proveedores de impuestos - solo egresos */}
                {formData.type === 'expense' && (
                  <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
                    <div>
                      <Label htmlFor="tax-only" className="cursor-pointer font-medium">Solo proveedores de impuestos</Label>
                      <p className="text-xs text-muted-foreground mt-1">
                        Al capturar con esta categoría solo se ofrecen los proveedores marcados para pago de impuestos.
                      </p>
                    </div>
                    <Switch
                      id="tax-only"
                      checked={formData.taxSuppliersOnly}
                      onCheckedChange={(checked) => setFormData({...formData, taxSuppliersOnly: checked})}
                    />
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button 
                  type="submit" 
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                  disabled={createCategory.isPending}
                >
                  {createCategory.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Guardar Categoría
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        )}
      </div>

      {/* Stats - Clickable filters */}
      <div className="grid gap-4 md:grid-cols-3 mb-6">
        <button
          onClick={() => setFilterType(filterType === 'income' ? 'all' : 'income')}
          className={cn(
            "stat-card border-success/20 bg-success/5 text-left transition-all hover:scale-[1.02] hover:shadow-md",
            filterType === 'income' && "ring-2 ring-success ring-offset-2"
          )}
        >
          <div className="flex items-center gap-3">
            <ArrowDownLeft className="h-8 w-8 text-success" />
            <div>
              <p className="text-2xl font-bold">{incomeCount}</p>
              <p className="text-sm text-muted-foreground">Categorías de Ingreso</p>
            </div>
          </div>
        </button>
        <button
          onClick={() => setFilterType(filterType === 'expense' ? 'all' : 'expense')}
          className={cn(
            "stat-card border-destructive/20 bg-destructive/5 text-left transition-all hover:scale-[1.02] hover:shadow-md",
            filterType === 'expense' && "ring-2 ring-destructive ring-offset-2"
          )}
        >
          <div className="flex items-center gap-3">
            <ArrowUpRight className="h-8 w-8 text-destructive" />
            <div>
              <p className="text-2xl font-bold">{expenseCount}</p>
              <p className="text-sm text-muted-foreground">Categorías de Egreso</p>
            </div>
          </div>
        </button>
        <button
          onClick={() => setFilterType(filterType === 'transfer' ? 'all' : 'transfer')}
          className={cn(
            "stat-card border-secondary/20 bg-secondary/5 text-left transition-all hover:scale-[1.02] hover:shadow-md",
            filterType === 'transfer' && "ring-2 ring-secondary ring-offset-2"
          )}
        >
          <div className="flex items-center gap-3">
            <ArrowLeftRight className="h-8 w-8 text-secondary" />
            <div>
              <p className="text-2xl font-bold">{transferCount}</p>
              <p className="text-sm text-muted-foreground">Categorías de Traspaso</p>
            </div>
          </div>
        </button>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : filteredCategories.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            {isAdmin ? 'No hay categorías registradas. Crea una nueva categoría para comenzar.' : 'No hay categorías registradas.'}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Nombre</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Modo de Registro</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead className="text-center">Estado</TableHead>
                {isAdmin && <TableHead className="w-[80px]"></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCategories.map((category) => {
                const config = typeConfig[category.type];
                const Icon = config.icon;
                const isReferenceMode = category.input_mode === 'reference';
                return (
                  <TableRow key={category.id} className="table-row-hover">
                    <TableCell className="font-medium">
                      <div className="flex flex-wrap items-center gap-2">
                        {category.name}
                        {category.tax_suppliers_only && (
                          <Badge variant="outline" className="gap-1 whitespace-nowrap border-primary/30 bg-primary/5 text-primary">
                            <Landmark className="h-3 w-3" />
                            Solo proveedores de impuestos
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={cn('gap-1', config.badgeClass)}>
                        <Icon className="h-3 w-3" />
                        {config.label}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {category.type !== 'transfer' ? (
                        <Badge 
                          variant="outline" 
                          className={cn(
                            'gap-1',
                            isReferenceMode 
                              ? 'border-primary/30 bg-primary/5 text-primary' 
                              : 'border-muted-foreground/30 bg-muted/30 text-muted-foreground'
                          )}
                        >
                          {isReferenceMode ? (
                            <>
                              <Hash className="h-3 w-3" />
                              Referencia
                            </>
                          ) : (
                            <>
                              <FileText className="h-3 w-3" />
                              Descripción
                            </>
                          )}
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">N/A</span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {category.description || '-'}
                    </TableCell>
                    <TableCell className="text-center">
                      {category.is_active ? (
                        <div className="flex items-center justify-center gap-1 text-success">
                          <CheckCircle className="h-4 w-4" />
                          <span className="text-sm">Activa</span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center gap-1 text-muted-foreground">
                          <XCircle className="h-4 w-4" />
                          <span className="text-sm">Inactiva</span>
                        </div>
                      )}
                    </TableCell>
                    {isAdmin && (
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openEditDialog(category)}>
                            <Edit className="h-4 w-4 mr-2" />
                            Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleToggleStatus(category)}>
                            <Power className="h-4 w-4 mr-2" />
                            {category.is_active ? 'Desactivar' : 'Activar'}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem 
                            onClick={() => openDeleteDialog(category)}
                            className="text-destructive focus:text-destructive"
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Eliminar
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Categoría</DialogTitle>
            <DialogDescription>
              Modifique los datos de la categoría
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit}>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Nombre *</Label>
                <Input
                  placeholder="Nombre de la categoría..."
                  value={editFormData.name}
                  onChange={(e) => setEditFormData({...editFormData, name: e.target.value})}
                  className="input-focus"
                />
              </div>
              <div className="space-y-2">
                <Label>Tipo de Movimiento</Label>
                <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
                  {selectedCategory && (
                    <>
                      {(() => {
                        const config = typeConfig[selectedCategory.type];
                        const Icon = config.icon;
                        return (
                          <>
                            <Icon className={cn('h-4 w-4', 
                              selectedCategory.type === 'income' && 'text-success',
                              selectedCategory.type === 'expense' && 'text-destructive',
                              selectedCategory.type === 'transfer' && 'text-secondary'
                            )} />
                            <span className="text-sm font-medium">{config.label}</span>
                          </>
                        );
                      })()}
                    </>
                  )}
                  <span className="text-xs text-muted-foreground ml-auto">(No editable)</span>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Descripción</Label>
                <Textarea
                  placeholder="Descripción opcional de la categoría..."
                  value={editFormData.description}
                  onChange={(e) => setEditFormData({...editFormData, description: e.target.value})}
                  className="input-focus resize-none"
                  rows={2}
                />
              </div>

              {/* Input Mode - Solo para Ingresos y Egresos */}
              {selectedCategory && selectedCategory.type !== 'transfer' && (
                <div className="space-y-3">
                  <Label>Modo de Registro al crear movimientos *</Label>
                  <RadioGroup
                    value={editFormData.inputMode}
                    onValueChange={(value: InputMode) => setEditFormData({...editFormData, inputMode: value})}
                    className="space-y-2"
                  >
                    <div className={cn(
                      "flex items-start space-x-3 rounded-lg border-2 p-3 cursor-pointer transition-all",
                      editFormData.inputMode === 'reference' 
                        ? 'border-primary bg-primary/5' 
                        : 'border-border hover:border-muted-foreground/30'
                    )}>
                      <RadioGroupItem value="reference" id="edit-reference" className="mt-0.5" />
                      <div className="flex-1">
                        <Label htmlFor="edit-reference" className="flex items-center gap-2 cursor-pointer font-medium">
                          <Hash className="h-4 w-4 text-primary" />
                          Referencia obligatoria
                        </Label>
                        <p className="text-xs text-muted-foreground mt-1">
                          Formato: "[Categoría] - [Cliente/Proveedor] - [Referencia]"
                        </p>
                      </div>
                    </div>
                    <div className={cn(
                      "flex items-start space-x-3 rounded-lg border-2 p-3 cursor-pointer transition-all",
                      editFormData.inputMode === 'description' 
                        ? 'border-primary bg-primary/5' 
                        : 'border-border hover:border-muted-foreground/30'
                    )}>
                      <RadioGroupItem value="description" id="edit-description" className="mt-0.5" />
                      <div className="flex-1">
                        <Label htmlFor="edit-description" className="flex items-center gap-2 cursor-pointer font-medium">
                          <FileText className="h-4 w-4 text-primary" />
                          Descripción textual
                        </Label>
                        <p className="text-xs text-muted-foreground mt-1">
                          Formato: "[Categoría] - [Descripción libre]"
                        </p>
                      </div>
                    </div>
                  </RadioGroup>
                </div>
              )}

                {/* Proveedores de impuestos - solo egresos */}
                {selectedCategory?.type === 'expense' && (
                  <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
                    <div>
                      <Label htmlFor="edit-tax-only" className="cursor-pointer font-medium">Solo proveedores de impuestos</Label>
                      <p className="text-xs text-muted-foreground mt-1">
                        Al capturar con esta categoría solo se ofrecen los proveedores marcados para pago de impuestos.
                      </p>
                    </div>
                    <Switch
                      id="edit-tax-only"
                      checked={editFormData.taxSuppliersOnly}
                      onCheckedChange={(checked) => setEditFormData({...editFormData, taxSuppliersOnly: checked})}
                    />
                  </div>
                )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                Cancelar
              </Button>
              <Button 
                type="submit" 
                className="bg-primary text-primary-foreground hover:bg-primary/90"
                disabled={updateCategory.isPending}
              >
                {updateCategory.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Guardar Cambios
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar categoría?</AlertDialogTitle>
            <AlertDialogDescription>
              {hasMovements ? (
                <span className="text-destructive">
                  Esta categoría tiene movimientos o entradas de flujo de efectivo asociadas y no puede ser eliminada. 
                  Puede desactivarla en su lugar.
                </span>
              ) : (
                <>
                  Esta acción no se puede deshacer. Se eliminará permanentemente la categoría{' '}
                  <strong>{selectedCategory?.name}</strong>.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            {!hasMovements && (
              <AlertDialogAction
                onClick={handleDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleteCategory.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Eliminar
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
}
