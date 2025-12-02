import { Building2, CreditCard, PiggyBank, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BankAccount, formatCurrency, CURRENCIES } from '@/types';

interface AccountCardProps {
  account: BankAccount;
  onClick?: () => void;
}

const accountTypeIcons = {
  checking: CreditCard,
  savings: PiggyBank,
  credit: CreditCard,
  investment: TrendingUp,
};

const accountTypeLabels = {
  checking: 'Cheques',
  savings: 'Ahorro',
  credit: 'Crédito',
  investment: 'Inversión',
};

export function AccountCard({ account, onClick }: AccountCardProps) {
  const Icon = accountTypeIcons[account.accountType];
  const isNegative = account.currentBalance < 0;
  const currencyInfo = CURRENCIES.find(c => c.value === account.currency);

  return (
    <div 
      className={cn(
        'group relative overflow-hidden rounded-xl border border-border bg-card p-5 transition-all duration-300 cursor-pointer',
        'hover:shadow-elevated hover:border-primary/30 hover:-translate-y-1'
      )}
      onClick={onClick}
    >
      {/* Gradient overlay */}
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300" 
        style={{ background: 'linear-gradient(135deg, hsl(var(--primary) / 0.03) 0%, transparent 100%)' }} 
      />
      
      <div className="relative">
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary/10">
              <Building2 className="h-5 w-5 text-secondary" />
            </div>
            <div>
              <p className="font-semibold text-foreground">{account.bankName}</p>
              <p className="text-xs text-muted-foreground">{account.accountNumber}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1">
            <Icon className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-xs font-medium text-muted-foreground">
              {accountTypeLabels[account.accountType]}
            </span>
          </div>
        </div>

        {/* Account name */}
        <p className="text-sm text-muted-foreground mb-3">{account.accountAlias}</p>

        {/* Balance */}
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs text-muted-foreground mb-1">Saldo Actual</p>
            <p className={cn(
              'text-2xl font-bold',
              isNegative ? 'text-destructive' : 'text-foreground'
            )}>
              {formatCurrency(Math.abs(account.currentBalance), account.currency)}
            </p>
          </div>
          <div className="text-right">
            <span className={cn(
              'inline-flex items-center rounded-md px-2 py-1 text-xs font-medium',
              account.currency === 'MXN' && 'bg-secondary/10 text-secondary',
              account.currency === 'USD' && 'bg-success/10 text-success',
              account.currency === 'EUR' && 'bg-primary/10 text-primary'
            )}>
              {currencyInfo?.label}
            </span>
          </div>
        </div>

        {/* Credit limit indicator */}
        {account.accountType === 'credit' && account.creditLimit && (
          <div className="mt-4">
            <div className="flex justify-between text-xs text-muted-foreground mb-1">
              <span>Utilizado</span>
              <span>{((Math.abs(account.currentBalance) / account.creditLimit) * 100).toFixed(0)}%</span>
            </div>
            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <div 
                className="h-full rounded-full bg-secondary transition-all duration-500"
                style={{ width: `${(Math.abs(account.currentBalance) / account.creditLimit) * 100}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Límite: {formatCurrency(account.creditLimit, account.currency)}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
