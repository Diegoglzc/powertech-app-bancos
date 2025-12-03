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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { 
  Plus, 
  Edit,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  CheckCircle,
  XCircle,
  Loader2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useCategories, useCreateCategory } from '@/hooks/useCategories';
import type { Database } from '@/integrations/supabase/types';

type MovementType = Database['public']['Enums']['movement_type'];

const typeConfig = {
  income: { icon: ArrowDownLeft, label: 'Ingreso', badgeClass: 'badge-income' },
  expense: { icon: ArrowUpRight, label: 'Egreso', badgeClass: 'badge-expense' },
  transfer: { icon: ArrowLeftRight, label: 'Traspaso', badgeClass: 'badge-transfer' },
};

export default function Categories() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [filterType, setFilterType] = useState<string>('all');
  
  const [formData, setFormData] = useState({
    name: '',
    type: 'expense' as MovementType,
    description: '',
  });

  const { data: categories = [], isLoading } = useCategories();
  const createCategory = useCreateCategory();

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
    });
    
    setIsDialogOpen(false);
    setFormData({ name: '', type: 'expense', description: '' });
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
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-3 mb-6">
        <div className="stat-card border-success/20 bg-success/5">
          <div className="flex items-center gap-3">
            <ArrowDownLeft className="h-8 w-8 text-success" />
            <div>
              <p className="text-2xl font-bold">{incomeCount}</p>
              <p className="text-sm text-muted-foreground">Categorías de Ingreso</p>
            </div>
          </div>
        </div>
        <div className="stat-card border-destructive/20 bg-destructive/5">
          <div className="flex items-center gap-3">
            <ArrowUpRight className="h-8 w-8 text-destructive" />
            <div>
              <p className="text-2xl font-bold">{expenseCount}</p>
              <p className="text-sm text-muted-foreground">Categorías de Egreso</p>
            </div>
          </div>
        </div>
        <div className="stat-card border-secondary/20 bg-secondary/5">
          <div className="flex items-center gap-3">
            <ArrowLeftRight className="h-8 w-8 text-secondary" />
            <div>
              <p className="text-2xl font-bold">{transferCount}</p>
              <p className="text-sm text-muted-foreground">Categorías de Traspaso</p>
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : filteredCategories.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            No hay categorías registradas. Crea una nueva categoría para comenzar.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Nombre</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead className="text-center">Estado</TableHead>
                <TableHead className="w-[80px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCategories.map((category) => {
                const config = typeConfig[category.type];
                const Icon = config.icon;
                return (
                  <TableRow key={category.id} className="table-row-hover">
                    <TableCell className="font-medium">{category.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={cn('gap-1', config.badgeClass)}>
                        <Icon className="h-3 w-3" />
                        {config.label}
                      </Badge>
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
                    <TableCell>
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <Edit className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </MainLayout>
  );
}
