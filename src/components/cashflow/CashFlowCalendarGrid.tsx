import { useMemo } from 'react';
import { format, startOfWeek, endOfWeek, addDays, startOfMonth, endOfMonth, getWeek, addWeeks, subWeeks, addMonths, subMonths, startOfQuarter, endOfQuarter, addQuarters, subQuarters, getQuarter, isSameDay, isSameWeek, isSameMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/types';
import type { CashFlowEntry } from '@/hooks/useCashFlowEntries';
import type { RecurringChargeInstance } from '@/hooks/useRecurringCharges';

interface CategorySummary {
  categoryId: string | null;
  categoryName: string;
  type: 'income' | 'expense';
  amount: number;
  isProjected: boolean;
}

interface PeriodData {
  key: string;
  label: string;
  date: Date;
  categories: CategorySummary[];
  totalIncome: number;
  totalExpense: number;
  totalProjectedIncome: number;
  totalProjectedExpense: number;
}

interface BankMovement {
  id: string;
  movement_date: string;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  category_id: string | null;
  category?: { name: string } | null;
  account?: { currency: string } | null;
}

interface CashFlowCalendarGridProps {
  viewPeriod: 'week' | 'month' | 'quarter';
  currentDate: Date;
  year: number;
  cashFlowEntries: CashFlowEntry[];
  recurringInstances: RecurringChargeInstance[];
  bankMovements: BankMovement[];
  categories: { id: string; name: string; type: string }[];
  onNavigate: (direction: 'prev' | 'next') => void;
  onGoToToday: () => void;
  onPeriodClick: (periodKey: string, startDate: Date, endDate: Date) => void;
  currency: 'MXN' | 'USD';
}

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function CashFlowCalendarGrid({
  viewPeriod,
  currentDate,
  year,
  cashFlowEntries,
  recurringInstances,
  bankMovements,
  categories,
  onNavigate,
  onGoToToday,
  onPeriodClick,
  currency,
}: CashFlowCalendarGridProps) {
  const today = new Date();
  const todayStr = format(today, 'yyyy-MM-dd');
  
  const periods = useMemo(() => {
    const result: PeriodData[] = [];
    
    if (viewPeriod === 'week') {
      // Weekly view: show 7 days
      const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
      
      for (let i = 0; i < 7; i++) {
        const day = addDays(weekStart, i);
        const dayStr = format(day, 'yyyy-MM-dd');
        
        const dayEntries = cashFlowEntries.filter(e => e.scheduled_date === dayStr);
        const dayInstances = recurringInstances.filter(i => i.due_date === dayStr);
        const dayMovements = bankMovements.filter(m => m.movement_date === dayStr);
        
        const categorySummaries = aggregateByCategory(dayEntries, dayInstances, dayMovements, categories);
        
        result.push({
          key: dayStr,
          label: format(day, 'dd/MM', { locale: es }),
          date: day,
          categories: categorySummaries,
          totalIncome: categorySummaries.filter(c => c.type === 'income' && !c.isProjected).reduce((s, c) => s + c.amount, 0),
          totalExpense: categorySummaries.filter(c => c.type === 'expense' && !c.isProjected).reduce((s, c) => s + c.amount, 0),
          totalProjectedIncome: categorySummaries.filter(c => c.type === 'income' && c.isProjected).reduce((s, c) => s + c.amount, 0),
          totalProjectedExpense: categorySummaries.filter(c => c.type === 'expense' && c.isProjected).reduce((s, c) => s + c.amount, 0),
        });
      }
    } else if (viewPeriod === 'month') {
      // Monthly view: show weeks of the month
      const monthStart = startOfMonth(currentDate);
      const monthEnd = endOfMonth(currentDate);
      let weekStart = startOfWeek(monthStart, { weekStartsOn: 1 });
      
      let weekNum = 1;
      while (weekStart <= monthEnd) {
        const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
        const weekStartStr = format(weekStart, 'yyyy-MM-dd');
        const weekEndStr = format(weekEnd, 'yyyy-MM-dd');
        
        const weekEntries = cashFlowEntries.filter(e => 
          e.scheduled_date >= weekStartStr && e.scheduled_date <= weekEndStr
        );
        const weekInstances = recurringInstances.filter(i => 
          i.due_date >= weekStartStr && i.due_date <= weekEndStr
        );
        const weekMovements = bankMovements.filter(m => 
          m.movement_date >= weekStartStr && m.movement_date <= weekEndStr
        );
        
        const categorySummaries = aggregateByCategory(weekEntries, weekInstances, weekMovements, categories);
        
        result.push({
          key: `week-${weekNum}`,
          label: `Sem ${getWeek(weekStart, { weekStartsOn: 1 })}`,
          date: weekStart,
          categories: categorySummaries,
          totalIncome: categorySummaries.filter(c => c.type === 'income' && !c.isProjected).reduce((s, c) => s + c.amount, 0),
          totalExpense: categorySummaries.filter(c => c.type === 'expense' && !c.isProjected).reduce((s, c) => s + c.amount, 0),
          totalProjectedIncome: categorySummaries.filter(c => c.type === 'income' && c.isProjected).reduce((s, c) => s + c.amount, 0),
          totalProjectedExpense: categorySummaries.filter(c => c.type === 'expense' && c.isProjected).reduce((s, c) => s + c.amount, 0),
        });
        
        weekStart = addWeeks(weekStart, 1);
        weekNum++;
      }
    } else {
      // Quarterly view: show 3 months
      const quarterStart = startOfQuarter(currentDate);
      
      for (let i = 0; i < 3; i++) {
        const monthDate = addMonths(quarterStart, i);
        const monthStart = startOfMonth(monthDate);
        const monthEnd = endOfMonth(monthDate);
        const monthStartStr = format(monthStart, 'yyyy-MM-dd');
        const monthEndStr = format(monthEnd, 'yyyy-MM-dd');
        
        const monthEntries = cashFlowEntries.filter(e => 
          e.scheduled_date >= monthStartStr && e.scheduled_date <= monthEndStr
        );
        const monthInstances = recurringInstances.filter(i => 
          i.due_date >= monthStartStr && i.due_date <= monthEndStr
        );
        const monthMovements = bankMovements.filter(m => 
          m.movement_date >= monthStartStr && m.movement_date <= monthEndStr
        );
        
        const categorySummaries = aggregateByCategory(monthEntries, monthInstances, monthMovements, categories);
        
        result.push({
          key: `month-${i}`,
          label: MONTHS[monthDate.getMonth()],
          date: monthDate,
          categories: categorySummaries,
          totalIncome: categorySummaries.filter(c => c.type === 'income' && !c.isProjected).reduce((s, c) => s + c.amount, 0),
          totalExpense: categorySummaries.filter(c => c.type === 'expense' && !c.isProjected).reduce((s, c) => s + c.amount, 0),
          totalProjectedIncome: categorySummaries.filter(c => c.type === 'income' && c.isProjected).reduce((s, c) => s + c.amount, 0),
          totalProjectedExpense: categorySummaries.filter(c => c.type === 'expense' && c.isProjected).reduce((s, c) => s + c.amount, 0),
        });
      }
    }
    
    return result;
  }, [viewPeriod, currentDate, cashFlowEntries, recurringInstances, bankMovements, categories]);

  // Get all unique categories from periods
  const allCategories = useMemo(() => {
    const catMap = new Map<string, { name: string; type: 'income' | 'expense' }>();
    periods.forEach(p => {
      p.categories.forEach(c => {
        if (!catMap.has(c.categoryId || 'sin-categoria')) {
          catMap.set(c.categoryId || 'sin-categoria', { name: c.categoryName, type: c.type });
        }
      });
    });
    
    const incomeCategories = Array.from(catMap.entries())
      .filter(([_, v]) => v.type === 'income')
      .map(([k, v]) => ({ id: k, name: v.name, type: v.type }));
    
    const expenseCategories = Array.from(catMap.entries())
      .filter(([_, v]) => v.type === 'expense')
      .map(([k, v]) => ({ id: k, name: v.name, type: v.type }));
    
    return { income: incomeCategories, expense: expenseCategories };
  }, [periods]);

  const getNavigationLabel = () => {
    if (viewPeriod === 'week') {
      const weekNum = getWeek(currentDate, { weekStartsOn: 1 });
      return `Semana ${weekNum} - ${year}`;
    } else if (viewPeriod === 'month') {
      return `${MONTHS[currentDate.getMonth()]} ${year}`;
    } else {
      const q = getQuarter(currentDate);
      return `T${q} - ${year}`;
    }
  };

  const handlePeriodClick = (period: PeriodData) => {
    let startDate: Date, endDate: Date;
    
    if (viewPeriod === 'week') {
      startDate = period.date;
      endDate = period.date;
    } else if (viewPeriod === 'month') {
      startDate = period.date;
      endDate = endOfWeek(period.date, { weekStartsOn: 1 });
    } else {
      startDate = startOfMonth(period.date);
      endDate = endOfMonth(period.date);
    }
    
    onPeriodClick(period.key, startDate, endDate);
  };

  const getCategoryAmount = (period: PeriodData, categoryId: string, isProjected: boolean) => {
    const cat = period.categories.find(c => 
      (c.categoryId || 'sin-categoria') === categoryId && c.isProjected === isProjected
    );
    return cat?.amount || 0;
  };

  // Check if a period contains today
  const isCurrentPeriod = (period: PeriodData) => {
    if (viewPeriod === 'week') {
      return isSameDay(period.date, today);
    } else if (viewPeriod === 'month') {
      return isSameWeek(period.date, today, { weekStartsOn: 1 });
    } else {
      return isSameMonth(period.date, today);
    }
  };

  return (
    <div className="space-y-4">
      {/* Navigation */}
      <div className="flex items-center justify-center gap-4">
        <Button variant="outline" size="icon" onClick={() => onNavigate('prev')}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <h3 className="text-lg font-semibold min-w-[180px] text-center">{getNavigationLabel()}</h3>
        <Button variant="outline" size="icon" onClick={() => onNavigate('next')}>
          <ChevronRight className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="sm" onClick={onGoToToday} className="ml-2">
          <CalendarDays className="h-4 w-4 mr-2" />
          Hoy
        </Button>
      </div>

      {/* Calendar Grid */}
      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left p-3 font-medium min-w-[180px] sticky left-0 bg-muted/50">{currency}</th>
              {periods.map(p => {
                const isCurrent = isCurrentPeriod(p);
                return (
                  <th 
                    key={p.key} 
                    className={cn(
                      "text-center p-3 font-medium min-w-[100px] cursor-pointer transition-colors",
                      isCurrent 
                        ? "bg-primary/20 text-primary hover:bg-primary/30" 
                        : "hover:bg-muted/80"
                    )}
                    onClick={() => handlePeriodClick(p)}
                  >
                    <div className="flex flex-col items-center gap-0.5">
                      {isCurrent && (
                        <span className="text-[10px] font-bold uppercase tracking-wide">HOY</span>
                      )}
                      <span>{p.label}</span>
                    </div>
                  </th>
                );
              })}
              <th className="text-center p-3 font-medium min-w-[120px] bg-muted/80">
                {viewPeriod === 'week' ? 'CIERRE SEM' : viewPeriod === 'month' ? 'CIERRE MES' : 'CIERRE TRIM'}
              </th>
            </tr>
          </thead>
          <tbody>
            {/* INGRESOS Section */}
            <tr className="bg-success/5">
              <td colSpan={periods.length + 2} className="p-2 font-semibold text-success">
                INGRESOS
              </td>
            </tr>
            {allCategories.income.map(cat => (
              <tr key={cat.id} className="border-b border-border/50 hover:bg-muted/30">
                <td className="p-2 pl-4 text-muted-foreground sticky left-0 bg-card">
                  <span className="text-success">(+)</span> {cat.name}
                </td>
                {periods.map(p => {
                  const confirmed = getCategoryAmount(p, cat.id, false);
                  const projected = getCategoryAmount(p, cat.id, true);
                  return (
                    <td key={p.key} className="text-right p-2">
                      {confirmed > 0 && (
                        <span className="text-foreground">{formatCurrency(confirmed, currency)}</span>
                      )}
                      {projected > 0 && (
                        <span className="text-success/60 italic ml-1">
                          {confirmed > 0 ? ' + ' : ''}{formatCurrency(projected, currency)}
                        </span>
                      )}
                      {confirmed === 0 && projected === 0 && (
                        <span className="text-muted-foreground/40">0.00</span>
                      )}
                    </td>
                  );
                })}
                <td className="text-right p-2 font-medium bg-muted/30">
                  {formatCurrency(
                    periods.reduce((s, p) => s + getCategoryAmount(p, cat.id, false) + getCategoryAmount(p, cat.id, true), 0),
                    currency
                  )}
                </td>
              </tr>
            ))}
            <tr className="border-b border-border bg-success/10 font-semibold">
              <td className="p-2 pl-4 sticky left-0 bg-success/10">Total Ingresos</td>
              {periods.map(p => (
                <td key={p.key} className="text-right p-2">
                  <span className="text-foreground">{formatCurrency(p.totalIncome, currency)}</span>
                  {p.totalProjectedIncome > 0 && (
                    <span className="text-success/60 italic ml-1">+ {formatCurrency(p.totalProjectedIncome, currency)}</span>
                  )}
                </td>
              ))}
              <td className="text-right p-2 bg-success/20">
                {formatCurrency(
                  periods.reduce((s, p) => s + p.totalIncome + p.totalProjectedIncome, 0),
                  currency
                )}
              </td>
            </tr>

            {/* Spacer */}
            <tr><td colSpan={periods.length + 2} className="h-2"></td></tr>

            {/* EGRESOS Section */}
            <tr className="bg-destructive/5">
              <td colSpan={periods.length + 2} className="p-2 font-semibold text-destructive">
                EGRESOS
              </td>
            </tr>
            {allCategories.expense.map(cat => (
              <tr key={cat.id} className="border-b border-border/50 hover:bg-muted/30">
                <td className="p-2 pl-4 text-muted-foreground sticky left-0 bg-card">
                  <span className="text-destructive">(-)</span> {cat.name}
                </td>
                {periods.map(p => {
                  const confirmed = getCategoryAmount(p, cat.id, false);
                  const projected = getCategoryAmount(p, cat.id, true);
                  return (
                    <td key={p.key} className="text-right p-2">
                      {confirmed > 0 && (
                        <span className="text-foreground">{formatCurrency(confirmed, currency)}</span>
                      )}
                      {projected > 0 && (
                        <span className="text-destructive/60 italic ml-1">
                          {confirmed > 0 ? ' + ' : ''}{formatCurrency(projected, currency)}
                        </span>
                      )}
                      {confirmed === 0 && projected === 0 && (
                        <span className="text-muted-foreground/40">0.00</span>
                      )}
                    </td>
                  );
                })}
                <td className="text-right p-2 font-medium bg-muted/30">
                  {formatCurrency(
                    periods.reduce((s, p) => s + getCategoryAmount(p, cat.id, false) + getCategoryAmount(p, cat.id, true), 0),
                    currency
                  )}
                </td>
              </tr>
            ))}
            <tr className="border-b border-border bg-destructive/10 font-semibold">
              <td className="p-2 pl-4 sticky left-0 bg-destructive/10">Total Egresos</td>
              {periods.map(p => (
                <td key={p.key} className="text-right p-2">
                  <span className="text-foreground">{formatCurrency(p.totalExpense, currency)}</span>
                  {p.totalProjectedExpense > 0 && (
                    <span className="text-destructive/60 italic ml-1">+ {formatCurrency(p.totalProjectedExpense, currency)}</span>
                  )}
                </td>
              ))}
              <td className="text-right p-2 bg-destructive/20">
                {formatCurrency(
                  periods.reduce((s, p) => s + p.totalExpense + p.totalProjectedExpense, 0),
                  currency
                )}
              </td>
            </tr>

            {/* Spacer */}
            <tr><td colSpan={periods.length + 2} className="h-2"></td></tr>

            {/* Balance */}
            <tr className="bg-primary/10 font-bold">
              <td className="p-3 sticky left-0 bg-primary/10">Balance del Período</td>
              {periods.map(p => {
                const balance = (p.totalIncome + p.totalProjectedIncome) - (p.totalExpense + p.totalProjectedExpense);
                return (
                  <td key={p.key} className={cn(
                    "text-right p-3",
                    balance >= 0 ? "text-success" : "text-destructive"
                  )}>
                    {formatCurrency(balance, currency)}
                  </td>
                );
              })}
              <td className={cn(
                "text-right p-3 bg-primary/20",
                periods.reduce((s, p) => s + (p.totalIncome + p.totalProjectedIncome) - (p.totalExpense + p.totalProjectedExpense), 0) >= 0 
                  ? "text-success" 
                  : "text-destructive"
              )}>
                {formatCurrency(
                  periods.reduce((s, p) => s + (p.totalIncome + p.totalProjectedIncome) - (p.totalExpense + p.totalProjectedExpense), 0),
                  currency
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-6 text-sm text-muted-foreground">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded bg-foreground"></div>
          <span>Confirmado</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded bg-muted-foreground/40"></div>
          <span className="italic">Proyectado</span>
        </div>
      </div>
    </div>
  );
}

function aggregateByCategory(
  entries: CashFlowEntry[],
  instances: RecurringChargeInstance[],
  movements: BankMovement[],
  categories: { id: string; name: string; type: string }[]
): CategorySummary[] {
  const summaries: CategorySummary[] = [];
  const categoryMap = new Map(categories.map(c => [c.id, c]));

  // Group bank movements (real/executed movements) - these are confirmed
  movements.forEach(movement => {
    // Skip transfers
    if (movement.type === 'transfer') return;
    
    const cat = movement.category_id ? categoryMap.get(movement.category_id) : null;
    const type = movement.type as 'income' | 'expense';
    
    const existing = summaries.find(s => 
      s.categoryId === movement.category_id && 
      s.type === type && 
      s.isProjected === false
    );
    
    if (existing) {
      existing.amount += movement.amount;
    } else {
      summaries.push({
        categoryId: movement.category_id,
        categoryName: cat?.name || movement.category?.name || 'Sin categoría',
        type,
        amount: movement.amount,
        isProjected: false,
      });
    }
  });

  // Group cash flow entries (only non-executed projections)
  entries.forEach(entry => {
    // Skip if already executed (real movement should be in bank_movements)
    if (entry.is_executed) return;
    
    const cat = entry.category_id ? categoryMap.get(entry.category_id) : null;
    
    // Skip transfers
    if (entry.type === 'transfer') return;
    
    const type = entry.type as 'income' | 'expense';
    
    const existing = summaries.find(s => 
      s.categoryId === entry.category_id && 
      s.type === type && 
      s.isProjected === true
    );
    
    if (existing) {
      existing.amount += entry.amount;
    } else {
      summaries.push({
        categoryId: entry.category_id,
        categoryName: cat?.name || 'Sin categoría',
        type,
        amount: entry.amount,
        isProjected: true,
      });
    }
  });

  // Group recurring charge instances (all as expenses)
  instances.forEach(instance => {
    const charge = instance.recurring_charge;
    if (!charge) return;
    
    const cat = charge.category_id ? categoryMap.get(charge.category_id) : null;
    const isProjected = instance.status !== 'paid';
    const amount = instance.actual_amount || instance.expected_amount;
    
    // If paid, the movement should already be in bank_movements, skip to avoid duplicates
    if (!isProjected) return;
    
    const existing = summaries.find(s => 
      s.categoryId === charge.category_id && 
      s.type === 'expense' && 
      s.isProjected === isProjected
    );
    
    if (existing) {
      existing.amount += amount;
    } else {
      summaries.push({
        categoryId: charge.category_id,
        categoryName: cat?.name || charge.category?.name || 'Sin categoría',
        type: 'expense',
        amount,
        isProjected,
      });
    }
  });

  return summaries;
}
