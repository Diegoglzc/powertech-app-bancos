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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { StatCard } from '@/components/dashboard/StatCard';
import { 
  Plus, 
  Download,
  Calendar,
  TrendingUp,
  TrendingDown,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  AlertCircle
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { mockCashFlow, mockCategories, mockAccounts } from '@/data/mockData';
import { formatCurrency, formatDate, formatDateShort, MovementType, CURRENCIES } from '@/types';
import { toast } from 'sonner';

export default function CashFlow() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [viewPeriod, setViewPeriod] = useState('week');
  
  const [formData, setFormData] = useState({
    date: '',
    categoryId: '',
    movementType: 'expense' as MovementType,
    amount: '',
    currency: 'MXN',
    description: '',
  });

  // Calcular totales
  const totalProjectedIncome = mockCashFlow
    .filter(e => e.movementType === 'income' && !e.isCompleted)
    .reduce((sum, e) => sum + e.amount, 0);

  const totalProjectedExpense = mockCashFlow
    .filter(e => e.movementType === 'expense' && !e.isCompleted)
    .reduce((sum, e) => sum + e.amount, 0);

  const totalMXN = mockAccounts
    .filter(a => a.currency === 'MXN' && a.accountType !== 'credit')
    .reduce((sum, a) => sum + a.currentBalance, 0);

  const projectedBalance = totalMXN + totalProjectedIncome - totalProjectedExpense;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success('Proyección registrada correctamente');
    setIsDialogOpen(false);
    setFormData({
      date: '',
      categoryId: '',
      movementType: 'expense',
      amount: '',
      currency: 'MXN',
      description: '',
    });
  };

  const filteredCategories = mockCategories.filter(c => c.type === formData.movementType && c.isActive);

  return (
    <MainLayout title="Flujo de Efectivo" subtitle="Proyección y control de ingresos y egresos">
      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4 mb-6">
        <StatCard
          title="Saldo Actual"
          value={formatCurrency(totalMXN, 'MXN')}
          subtitle="Total en cuentas MXN"
          icon={<TrendingUp className="h-6 w-6" />}
          variant="secondary"
        />
        <StatCard
          title="Ingresos Proyectados"
          value={formatCurrency(totalProjectedIncome, 'MXN')}
          subtitle={`${mockCashFlow.filter(e => e.movementType === 'income' && !e.isCompleted).length} pendientes`}
          icon={<ArrowDownLeft className="h-6 w-6" />}
          variant="success"
        />
        <StatCard
          title="Egresos Proyectados"
          value={formatCurrency(totalProjectedExpense, 'MXN')}
          subtitle={`${mockCashFlow.filter(e => e.movementType === 'expense' && !e.isCompleted).length} pendientes`}
          icon={<ArrowUpRight className="h-6 w-6" />}
          variant="warning"
        />
        <StatCard
          title="Saldo Proyectado"
          value={formatCurrency(projectedBalance, 'MXN')}
          subtitle="Después de proyecciones"
          icon={<Calendar className="h-6 w-6" />}
          variant={projectedBalance >= 0 ? 'primary' : 'warning'}
        />
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <Tabs value={viewPeriod} onValueChange={setViewPeriod}>
          <TabsList>
            <TabsTrigger value="week">Semanal</TabsTrigger>
            <TabsTrigger value="month">Mensual</TabsTrigger>
            <TabsTrigger value="quarter">Trimestral</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex-1" />

        <div className="flex gap-2">
          <Button variant="outline">
            <Download className="h-4 w-4 mr-2" />
            Exportar PDF
          </Button>

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                <Plus className="h-4 w-4 mr-2" />
                Nueva Proyección
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Programar Movimiento</DialogTitle>
                <DialogDescription>
                  Agregue una proyección de ingreso o egreso futuro
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit}>
                <div className="space-y-4 py-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Fecha Programada *</Label>
                      <Input
                        type="date"
                        value={formData.date}
                        onChange={(e) => setFormData({...formData, date: e.target.value})}
                        className="input-focus"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Divisa *</Label>
                      <Select 
                        value={formData.currency} 
                        onValueChange={(v) => setFormData({...formData, currency: v})}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CURRENCIES.map(c => (
                            <SelectItem key={c.value} value={c.value}>
                              {c.symbol} {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Tipo *</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['income', 'expense'] as MovementType[]).map(type => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setFormData({...formData, movementType: type, categoryId: ''})}
                          className={cn(
                            'flex items-center justify-center gap-2 rounded-lg border-2 p-3 transition-all',
                            formData.movementType === type 
                              ? 'border-primary bg-primary/5' 
                              : 'border-border hover:border-muted-foreground/30'
                          )}
                        >
                          {type === 'income' ? (
                            <ArrowDownLeft className="h-4 w-4 text-success" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4 text-destructive" />
                          )}
                          <span className="text-sm font-medium">
                            {type === 'income' ? 'Ingreso' : 'Egreso'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Categoría *</Label>
                      <Select 
                        value={formData.categoryId} 
                        onValueChange={(v) => setFormData({...formData, categoryId: v})}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar" />
                        </SelectTrigger>
                        <SelectContent>
                          {filteredCategories.map(c => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Monto *</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={formData.amount}
                        onChange={(e) => setFormData({...formData, amount: e.target.value})}
                        className="input-focus"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Descripción *</Label>
                    <Textarea
                      placeholder="Descripción del movimiento programado..."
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
                  <Button type="submit" className="bg-primary text-primary-foreground hover:bg-primary/90">
                    Guardar Proyección
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-[120px]">Fecha</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Categoría</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead>Divisa</TableHead>
              <TableHead className="text-right">Monto</TableHead>
              <TableHead className="text-center">Estado</TableHead>
              <TableHead className="w-[100px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {mockCashFlow.map((entry) => {
              const isPast = new Date(entry.date) < new Date();
              const isUpcoming = !isPast && new Date(entry.date) <= new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
              
              return (
                <TableRow key={entry.id} className="table-row-hover">
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Calendar className={cn(
                        'h-4 w-4',
                        isPast && !entry.isCompleted ? 'text-destructive' : 'text-muted-foreground'
                      )} />
                      <span className={cn(
                        isPast && !entry.isCompleted && 'text-destructive font-medium'
                      )}>
                        {formatDateShort(entry.date)}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={cn(
                      'gap-1',
                      entry.movementType === 'income' ? 'badge-income' : 'badge-expense'
                    )}>
                      {entry.movementType === 'income' ? (
                        <ArrowDownLeft className="h-3 w-3" />
                      ) : (
                        <ArrowUpRight className="h-3 w-3" />
                      )}
                      {entry.movementType === 'income' ? 'Ingreso' : 'Egreso'}
                    </Badge>
                  </TableCell>
                  <TableCell>{entry.categoryName}</TableCell>
                  <TableCell>
                    <span className="text-sm">{entry.description}</span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{entry.currency}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <span className={cn(
                      'font-semibold',
                      entry.movementType === 'income' ? 'text-success' : 'text-destructive'
                    )}>
                      {entry.movementType === 'income' ? '+' : '-'}
                      {formatCurrency(entry.amount, entry.currency)}
                    </span>
                  </TableCell>
                  <TableCell className="text-center">
                    {entry.isCompleted ? (
                      <div className="flex items-center justify-center gap-1 text-success">
                        <CheckCircle2 className="h-4 w-4" />
                        <span className="text-xs">Realizado</span>
                      </div>
                    ) : isPast ? (
                      <div className="flex items-center justify-center gap-1 text-destructive">
                        <AlertCircle className="h-4 w-4" />
                        <span className="text-xs">Vencido</span>
                      </div>
                    ) : isUpcoming ? (
                      <div className="flex items-center justify-center gap-1 text-warning">
                        <Clock className="h-4 w-4" />
                        <span className="text-xs">Próximo</span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center gap-1 text-muted-foreground">
                        <Clock className="h-4 w-4" />
                        <span className="text-xs">Pendiente</span>
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    {!entry.isCompleted && (
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => toast.success('Movimiento marcado como realizado')}
                      >
                        Confirmar
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        {mockCashFlow.length === 0 && (
          <div className="p-8 text-center">
            <Calendar className="h-12 w-12 text-muted-foreground/50 mx-auto mb-3" />
            <p className="text-muted-foreground">No hay proyecciones registradas</p>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
