import { Link } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { StatCard } from '@/components/dashboard/StatCard';
import { AccountCard } from '@/components/dashboard/AccountCard';
import { RecentMovements } from '@/components/dashboard/RecentMovements';
import { useBankAccounts } from '@/hooks/useBankAccounts';
import { useRecentMovements } from '@/hooks/useMovements';
import { useAuth } from '@/contexts/AuthContext';
import { Wallet, TrendingUp, TrendingDown, ArrowLeftRight, Calendar } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

const formatCurrency = (amount: number, currency: string) => {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: currency,
  }).format(amount);
};

export default function Dashboard() {
  const { isAdmin } = useAuth();
  const { data: accounts = [], isLoading: accountsLoading } = useBankAccounts();
  const { data: recentMovements = [], isLoading: movementsLoading } = useRecentMovements(10);

  const activeAccounts = accounts.filter(a => a.is_active);
  
  // Calcular totales por divisa
  const totalsByMXN = activeAccounts
    .filter(a => a.currency === 'MXN' && a.account_type !== 'credit')
    .reduce((sum, a) => sum + Number(a.current_balance), 0);
  
  const totalsByUSD = activeAccounts
    .filter(a => a.currency === 'USD')
    .reduce((sum, a) => sum + Number(a.current_balance), 0);

  // Movimientos del día (excluyendo traspasos del resumen)
  const today = new Date().toISOString().split('T')[0];
  const todayMovements = recentMovements.filter(m => m.movement_date === today);
  
  // Filtrar traspasos: verificamos si la categoría indica traspaso o compra/venta de divisas
  const isTransferMovement = (movement: typeof recentMovements[0]) => {
    const categoryName = movement.category?.name?.toLowerCase() || '';
    const description = movement.description?.toLowerCase() || '';
    return categoryName.includes('traspaso') || 
           categoryName.includes('compra de divisa') || 
           categoryName.includes('venta de divisa') ||
           description.includes('traspaso entrante') ||
           description.includes('traspaso saliente');
  };
  
  const todayIncome = todayMovements
    .filter(m => m.type === 'income' && !isTransferMovement(m))
    .reduce((sum, m) => sum + Number(m.amount), 0);
  
  const todayExpense = todayMovements
    .filter(m => m.type === 'expense' && !isTransferMovement(m))
    .reduce((sum, m) => sum + Number(m.amount), 0);
  
  // Conteo sin traspasos para el subtítulo
  const incomeCount = todayMovements.filter(m => m.type === 'income' && !isTransferMovement(m)).length;
  const expenseCount = todayMovements.filter(m => m.type === 'expense' && !isTransferMovement(m)).length;

  const formattedDate = new Date().toLocaleDateString('es-MX', { 
    weekday: 'long', 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  });

  return (
    <MainLayout 
      title="Dashboard" 
      subtitle={`Resumen del día ${formattedDate}`}
      hideSearch
    >
      {/* Quick Actions */}
      <div className={`grid gap-4 mb-6 ${isAdmin ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        <Link
          to="/movimientos"
          className="flex items-center gap-4 rounded-xl border border-border bg-card p-5 transition-all hover:shadow-md hover:border-primary/30 group"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
            <ArrowLeftRight className="h-6 w-6" />
          </div>
          <div>
            <p className="font-semibold text-foreground">Registrar Movimiento</p>
            <p className="text-sm text-muted-foreground">Agregar nueva transacción</p>
          </div>
        </Link>
        
        <Link
          to="/reportes"
          className="flex items-center gap-4 rounded-xl border border-border bg-card p-5 transition-all hover:shadow-md hover:border-secondary/30 group"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary/10 text-secondary group-hover:bg-secondary group-hover:text-secondary-foreground transition-colors">
            <Calendar className="h-6 w-6" />
          </div>
          <div>
            <p className="font-semibold text-foreground">Reporte Diario</p>
            <p className="text-sm text-muted-foreground">Generar PDF del día</p>
          </div>
        </Link>
        
        {isAdmin && (
          <Link
            to="/flujo-efectivo"
            className="flex items-center gap-4 rounded-xl border border-border bg-card p-5 transition-all hover:shadow-md hover:border-success/30 group"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-success/10 text-success group-hover:bg-success group-hover:text-success-foreground transition-colors">
              <TrendingUp className="h-6 w-6" />
            </div>
            <div>
              <p className="font-semibold text-foreground">Flujo de Efectivo</p>
              <p className="text-sm text-muted-foreground">Ver proyecciones</p>
            </div>
          </Link>
        )}
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-6">
        {accountsLoading ? (
          <>
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-32 w-full rounded-xl" />
            ))}
          </>
        ) : (
          <>
            <StatCard
              title="Saldo Total MXN"
              value={formatCurrency(totalsByMXN, 'MXN')}
              subtitle="Cuentas activas"
              icon={<Wallet className="h-6 w-6" />}
              variant="primary"
            />
            <StatCard
              title="Saldo Total USD"
              value={formatCurrency(totalsByUSD, 'USD')}
              subtitle="Cuentas en dólares"
              icon={<TrendingUp className="h-6 w-6" />}
              variant="secondary"
            />
            <StatCard
              title="Ingresos Hoy"
              value={formatCurrency(todayIncome, 'MXN')}
              subtitle={`${incomeCount} movimientos`}
              icon={<TrendingUp className="h-6 w-6" />}
              variant="success"
            />
            <StatCard
              title="Egresos Hoy"
              value={formatCurrency(todayExpense, 'MXN')}
              subtitle={`${expenseCount} movimientos`}
              icon={<TrendingDown className="h-6 w-6" />}
              variant="warning"
            />
          </>
        )}
      </div>

      {/* Main Content */}
      <div className="grid min-w-0 gap-6 lg:grid-cols-3">
        {/* Accounts */}
        <div className="min-w-0 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-foreground">Cuentas Bancarias</h2>
              <p className="text-sm text-muted-foreground">
                {activeAccounts.length} cuentas activas
              </p>
            </div>
            <Link 
              to="/bancos" 
              className="text-sm font-medium text-secondary hover:text-secondary/80 transition-colors"
            >
              Administrar →
            </Link>
          </div>
          {accountsLoading ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-40 w-full rounded-xl" />
              ))}
            </div>
          ) : activeAccounts.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center">
              <p className="text-muted-foreground">No hay cuentas bancarias registradas</p>
              <Link to="/bancos" className="text-sm font-medium text-secondary hover:text-secondary/80 mt-2 inline-block">
                Agregar cuenta →
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {activeAccounts.map((account) => (
                <AccountCard 
                  key={account.id} 
                  account={{
                    id: account.id,
                    bankId: account.bank_id,
                    bankName: account.banks?.name || 'Sin banco',
                    accountAlias: account.account_alias,
                    accountNumber: account.account_number,
                    currency: account.currency as 'MXN' | 'USD',
                    accountType: account.account_type as 'checking' | 'savings' | 'credit',
                    currentBalance: Number(account.current_balance),
                    initialBalance: Number(account.initial_balance),
                    creditLimit: account.credit_limit ? Number(account.credit_limit) : undefined,
                    isActive: account.is_active,
                    createdAt: new Date(account.created_at),
                  }} 
                />
              ))}
            </div>
          )}
        </div>

        {/* Recent Movements */}
        <div className="min-w-0 lg:col-span-1">
          <RecentMovements movements={recentMovements} isLoading={movementsLoading} />
        </div>
      </div>

    </MainLayout>
  );
}
