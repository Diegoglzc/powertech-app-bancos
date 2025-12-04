import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import type { MovementWithRelations } from '@/hooks/useMovements';

interface RecentMovementsProps {
  movements: MovementWithRelations[];
  isLoading?: boolean;
}

const typeConfig = {
  income: {
    icon: ArrowDownLeft,
    label: 'Ingreso',
    colorClass: 'text-success',
    bgClass: 'bg-success/10',
  },
  expense: {
    icon: ArrowUpRight,
    label: 'Egreso',
    colorClass: 'text-destructive',
    bgClass: 'bg-destructive/10',
  },
  transfer: {
    icon: ArrowLeftRight,
    label: 'Traspaso',
    colorClass: 'text-secondary',
    bgClass: 'bg-secondary/10',
  },
};

const formatCurrency = (amount: number, currency: string) => {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: currency,
  }).format(amount);
};

export function RecentMovements({ movements, isLoading }: RecentMovementsProps) {
  if (isLoading) {
    return (
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="p-5 border-b border-border">
          <h3 className="font-semibold text-foreground">Movimientos Recientes</h3>
          <p className="text-sm text-muted-foreground mt-1">Últimas transacciones registradas</p>
        </div>
        <div className="p-8 text-center">
          <p className="text-muted-foreground">Cargando...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="p-5 border-b border-border">
        <h3 className="font-semibold text-foreground">Movimientos Recientes</h3>
        <p className="text-sm text-muted-foreground mt-1">Últimas transacciones registradas</p>
      </div>
      
      {movements.length === 0 ? (
        <div className="p-8 text-center">
          <p className="text-muted-foreground">Sin movimientos registrados</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {movements.slice(0, 6).map((movement) => {
            const config = typeConfig[movement.type as keyof typeof typeConfig];
            const Icon = config.icon;
            
            return (
              <div 
                key={movement.id} 
                className="flex items-center gap-4 p-4 table-row-hover"
              >
                <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', config.bgClass)}>
                  <Icon className={cn('h-5 w-5', config.colorClass)} />
                </div>
                
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-foreground truncate">
                      {movement.category?.name || 'Sin categoría'}
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground truncate">
                    {movement.description || '-'}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {movement.account?.account_alias} • {format(parseISO(movement.movement_date), 'dd/MM/yyyy')}
                  </p>
                </div>
                
                <div className="text-right">
                  <p className={cn(
                    'font-semibold',
                    movement.type === 'income' ? 'text-success' : 
                    movement.type === 'expense' ? 'text-destructive' : 'text-foreground'
                  )}>
                    {movement.type === 'income' ? '+' : movement.type === 'expense' ? '-' : ''}
                    {formatCurrency(Number(movement.amount), movement.account?.currency || 'MXN')}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {movements.length > 6 && (
        <div className="p-4 border-t border-border text-center">
          <a href="/movimientos" className="text-sm font-medium text-secondary hover:text-secondary/80 transition-colors">
            Ver todos los movimientos →
          </a>
        </div>
      )}
    </div>
  );
}
