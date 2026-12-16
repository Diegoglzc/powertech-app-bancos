import { useRef, type KeyboardEvent } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { AlertTriangle, Info, Sparkles, Trash2 } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ContactDropdownWithFilter } from '@/components/contacts/ContactDropdownWithFilter';
import { cn } from '@/lib/utils';
import { outOfScopeNotice, type CategoryLite, type SheetRow } from '@/lib/bankStatement';

export interface RowStatus {
  kind: 'new' | 'duplicate' | 'error';
  reasons: string[];
}

interface PartyOption {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
  rfc?: string | null;
}

interface StatementSheetProps {
  rows: SheetRow[];
  statusById: Map<string, RowStatus>;
  balanceMismatch: Set<string>;
  categories: CategoryLite[];
  clients: PartyOption[];
  suppliers: PartyOption[];
  selected: Set<string>;
  onChange: (id: string, patch: Partial<SheetRow>, field: string) => void;
  onToggleSelect: (id: string) => void;
  onSelectAll: (checked: boolean) => void;
  onDelete: (id: string) => void;
}

const GRID = 'grid grid-cols-[28px_52px_142px_104px_108px_minmax(210px,1fr)_120px_184px_196px_142px_36px] items-center gap-2 px-2';
const ROW_HEIGHT = 46;

const STATUS_LABEL: Record<RowStatus['kind'], string> = {
  new: 'Nuevo',
  duplicate: 'Posible duplicado',
  error: 'Error',
};

export function StatementSheet({
  rows,
  statusById,
  balanceMismatch,
  categories,
  clients,
  suppliers,
  selected,
  onChange,
  onToggleSelect,
  onSelectAll,
  onDelete,
}: StatementSheetProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });

  const focusCell = (rowIndex: number, column: string) => {
    if (rowIndex < 0 || rowIndex >= rows.length) return;
    virtualizer.scrollToIndex(rowIndex);
    requestAnimationFrame(() => {
      scrollRef.current
        ?.querySelector<HTMLElement>(`[data-cell="${rowIndex}:${column}"]`)
        ?.focus();
    });
  };

  // Enter y flechas arriba/abajo mueven el foco a la misma columna de otra fila.
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const cell = target.getAttribute?.('data-cell');
    if (!cell || target.tagName !== 'INPUT') return;
    const [rowText, column] = cell.split(':');
    const rowIndex = Number(rowText);
    const isDate = (target as HTMLInputElement).type === 'date';
    if (event.key === 'Enter' || (event.key === 'ArrowDown' && !isDate)) {
      event.preventDefault();
      focusCell(rowIndex + (event.shiftKey ? -1 : 1), column);
    } else if (event.key === 'ArrowUp' && !isDate) {
      event.preventDefault();
      focusCell(rowIndex - 1, column);
    }
  };

  const allSelected = rows.length > 0 && rows.every((row) => selected.has(row.id));

  return (
    <div className="rounded-lg border border-border bg-card">
      <div
        ref={scrollRef}
        onKeyDown={handleKeyDown}
        className="max-h-[62vh] min-h-[220px] overflow-auto scrollbar-thin"
        data-testid="statement-sheet"
      >
        <div className="min-w-[1400px]">
          <div
            className={cn(
              GRID,
              'sticky top-0 z-10 h-10 border-b border-border bg-muted text-xs font-semibold uppercase tracking-wide text-muted-foreground',
            )}
          >
            <Checkbox
              checked={allSelected}
              onCheckedChange={(checked) => onSelectAll(checked === true)}
              aria-label="Seleccionar todas las filas"
            />
            <span>Incluir</span>
            <span>Fecha</span>
            <span>Tipo</span>
            <span>Monto</span>
            <span>Descripción del banco</span>
            <span>Referencia</span>
            <span>Categoría</span>
            <span>Cliente / Proveedor</span>
            <span>Estado</span>
            <span />
          </div>

          {rows.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">No hay filas que mostrar.</p>
          ) : (
            <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
              {virtualizer.getVirtualItems().map((item) => {
                const row = rows[item.index];
                const status = statusById.get(row.id) ?? { kind: 'new' as const, reasons: [] };
                const rowCategories = categories.filter((c) => c.type === row.type);
                const missingCategory = row.include && !row.categoryId;
                const notice = outOfScopeNotice(row.description);
                const label = `fila ${item.index + 1}`;
                return (
                  <div
                    key={row.id}
                    data-testid="statement-row"
                    className={cn(
                      GRID,
                      'absolute left-0 top-0 w-full border-b border-border/60 text-sm',
                      !row.include && 'opacity-60',
                      selected.has(row.id) && 'bg-primary/10',
                    )}
                    style={{ height: ROW_HEIGHT, transform: `translateY(${item.start}px)` }}
                  >
                    <Checkbox
                      checked={selected.has(row.id)}
                      onCheckedChange={() => onToggleSelect(row.id)}
                      aria-label={`Seleccionar ${label}`}
                    />
                    <Checkbox
                      checked={row.include}
                      onCheckedChange={(checked) => onChange(row.id, { include: checked === true }, 'include')}
                      aria-label={`Incluir ${label}`}
                    />
                    <Input
                      type="date"
                      value={row.date}
                      data-cell={`${item.index}:date`}
                      aria-label={`Fecha ${label}`}
                      onChange={(e) => onChange(row.id, { date: e.target.value }, 'date')}
                      className="h-8 px-2"
                    />
                    <Select
                      value={row.type}
                      onValueChange={(value) =>
                        onChange(row.id, { type: value as SheetRow['type'], categoryId: '', partyId: '', suggestedCategory: false, suggestedParty: false }, 'type')
                      }
                    >
                      <SelectTrigger className="h-8 px-2" aria-label={`Tipo ${label}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="income">Ingreso</SelectItem>
                        <SelectItem value="expense">Egreso</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="flex items-center gap-1">
                      <Input
                        inputMode="decimal"
                        value={row.amount}
                        data-cell={`${item.index}:amount`}
                        aria-label={`Monto ${label}`}
                        onChange={(e) => onChange(row.id, { amount: e.target.value }, 'amount')}
                        className="h-8 px-2 text-right tabular-nums"
                      />
                      {balanceMismatch.has(row.id) && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" aria-label="Saldo no cuadra" />
                          </TooltipTrigger>
                          <TooltipContent className="max-w-xs">
                            A partir de esta fila el saldo corrido no coincide con el saldo impreso
                            {row.printedBalance !== null ? ` (${row.printedBalance.toLocaleString('es-MX', { minimumFractionDigits: 2 })})` : ''}.
                            Revisa su monto o su tipo.
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <Input
                        value={row.description}
                        data-cell={`${item.index}:description`}
                        aria-label={`Descripción ${label}`}
                        onChange={(e) => onChange(row.id, { description: e.target.value }, 'description')}
                        className="h-8 px-2"
                      />
                      {notice && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Info className="h-4 w-4 shrink-0 text-warning" aria-label="Aviso" />
                          </TooltipTrigger>
                          <TooltipContent className="max-w-xs">{notice}</TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                    <Input
                      value={row.reference}
                      data-cell={`${item.index}:reference`}
                      aria-label={`Referencia ${label}`}
                      onChange={(e) => onChange(row.id, { reference: e.target.value }, 'reference')}
                      className="h-8 px-2"
                    />
                    <div className="flex items-center gap-1">
                      <Select
                        value={row.categoryId}
                        onValueChange={(value) => onChange(row.id, { categoryId: value, suggestedCategory: false }, 'categoryId')}
                      >
                        <SelectTrigger
                          className={cn('h-8 px-2', missingCategory && 'border-destructive')}
                          aria-label={`Categoría ${label}`}
                        >
                          <SelectValue placeholder="Elegir categoría" />
                        </SelectTrigger>
                        <SelectContent>
                          {rowCategories.map((category) => (
                            <SelectItem key={category.id} value={category.id}>
                              {category.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {row.suggestedCategory && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-label="Categoría sugerida" />
                          </TooltipTrigger>
                          <TooltipContent>Sugerencia automática; puedes cambiarla.</TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                    <div className="flex min-w-0 items-center gap-1">
                      <div className="min-w-0 flex-1">
                        <ContactDropdownWithFilter
                          contacts={row.type === 'income' ? clients : suppliers}
                          value={row.partyId}
                          onChange={(value) => onChange(row.id, { partyId: value, suggestedParty: false }, 'partyId')}
                          placeholder={row.type === 'income' ? 'Cliente' : 'Proveedor'}
                          className="h-8 px-2"
                        />
                      </div>
                      {row.suggestedParty && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-label="Contacto sugerido" />
                          </TooltipTrigger>
                          <TooltipContent>Sugerencia automática; puedes cambiarla.</TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="w-fit">
                        <Badge
                          variant="outline"
                          className={cn(
                            'w-fit cursor-default whitespace-nowrap',
                            status.kind === 'error' && 'border-destructive text-destructive',
                            status.kind === 'duplicate' && 'border-warning text-warning',
                            status.kind === 'new' && 'border-primary/60 text-primary',
                          )}
                        >
                          {STATUS_LABEL[status.kind]}
                        </Badge>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        {status.reasons.length > 0
                          ? status.reasons.join('. ')
                          : missingCategory
                            ? 'Falta elegir la categoría.'
                            : 'Listo para guardar.'}
                      </TooltipContent>
                    </Tooltip>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => onDelete(row.id)}
                      aria-label={`Eliminar ${label}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
