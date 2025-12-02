import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, CheckCircle2, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BankMovement, formatCurrency, formatDate } from '@/types';

interface RecentMovementsProps {
  movements: BankMovement[];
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

export function RecentMovements({ movements }: RecentMovementsProps) {
  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="p-5 border-b border-border">
        <h3 className="font-semibold text-foreground">Movimientos Recientes</h3>
        <p className="text-sm text-muted-foreground mt-1">Últimas transacciones registradas</p>
      </div>
      
      <div className="divide-y divide-border">
        {movements.slice(0, 6).map((movement) => {
          const config = typeConfig[movement.type];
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
                    {movement.categoryName}
                  </p>
                  {movement.isVerified ? (
                    <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0" />
                  ) : (
                    <Clock className="h-4 w-4 text-warning flex-shrink-0" />
                  )}
                </div>
                <p className="text-sm text-muted-foreground truncate">
                  {movement.description}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {movement.accountAlias} • {formatDate(movement.date)}
                </p>
              </div>
              
              <div className="text-right">
                <p className={cn(
                  'font-semibold',
                  movement.type === 'income' ? 'text-success' : 
                  movement.type === 'expense' ? 'text-destructive' : 'text-foreground'
                )}>
                  {movement.type === 'income' ? '+' : movement.type === 'expense' ? '-' : ''}
                  {formatCurrency(movement.amount, movement.currency)}
                </p>
              </div>
            </div>
          );
        })}
      </div>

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
