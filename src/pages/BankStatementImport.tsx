import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import {
  AlertTriangle, ArrowLeftRight, CalendarClock, CheckCircle2, Download, FileUp, Loader2, Plus, RotateCcw, Trash2, Undo2, XCircle,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ContactDropdownWithFilter } from '@/components/contacts/ContactDropdownWithFilter';
import { SupplierQuickDialog } from '@/components/contacts/SupplierQuickDialog';
import { isTaxOnlyCategory, supplierAllowedForCategory } from '@/lib/taxSuppliers';
import { ClientFormDialog } from '@/components/clients/ClientFormDialog';
import { StatementSheet, type RowStatus } from '@/components/statements/StatementSheet';
import { RecentStatementImports } from '@/components/statements/RecentStatementImports';
import { TransferExchangeDialog, type TransferExchangeTarget } from '@/components/statements/TransferExchangeDialog';
import { useAuth } from '@/contexts/AuthContext';
import { useBankAccounts } from '@/hooks/useBankAccounts';
import { useCategories } from '@/hooks/useCategories';
import { useContacts } from '@/hooks/useContacts';
import { useClients } from '@/hooks/useClients';
import { useCollaborators } from '@/hooks/useCollaborators';
import { useAllAccountAllowedCategories } from '@/hooks/useAccountCategories';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import {
  extractStatement, fetchAccountHistory, fetchAccountImports, fetchMovementsInPeriod, fetchPendingCharges, findImportsByHash,
  MAX_STATEMENT_BYTES, StatementExtractionError, uploadStatementFile, useSaveStatementBatch,
  type BatchRow, type StatementImport,
} from '@/hooks/useBankStatements';
import {
  accountMismatch, applyCategoryRules, buildSheetRows, CHARGE_DAY_TOLERANCE, checkFinalBalance, counterpartBalanceProblems,
  dateOptions, documentDateRange, DUPLICATE_DAY_TOLERANCE, findCounterpartDuplicates, findDuplicates, isHiddenDuplicate,
  isTransferRow, isValidIsoDate, keepRowsInRange, linkChargeToRow, matchPendingCharges, newRowId, overlappingImports,
  parseAmount, reconcileReading, reconcileStatement, resolveTransfer, rowErrors, rowInDates, rulesForRow, runningBalanceMismatches,
  savedPeriod, sha256Hex, shiftIsoDate, sortIncomeFirst, statementPeriod, suggestForRows, TRANSFER_CATEGORY_NAME,
  type CategoryLite, type ExistingMovement, type ExtractedStatement, type PendingCharge, type SheetRow, type TransferAccount,
} from '@/lib/bankStatement';
import { transferKind } from '@/lib/transfer';
import { buildMovementDescription } from '@/lib/movementDescription';
import { cn } from '@/lib/utils';
import { canCreateStatementParty } from '@/lib/catalogAccess';

type Step = 'select' | 'extracting' | 'review' | 'done';
type Stage = 'uploading' | 'reading' | 'validating';
/** Qué movimientos se piden al leer: todo el documento, un día o un rango de días. */
type ScopeMode = 'all' | 'day' | 'range';
type DateRange = { from: string; to: string };

const rangeLabel = (range: DateRange) =>
  range.from === range.to
    ? `del ${range.from.split('-').reverse().join('/')}`
    : `del ${range.from.split('-').reverse().join('/')} al ${range.to.split('-').reverse().join('/')}`;

const STAGE_LABEL: Record<Stage, string> = {
  uploading: 'Subiendo',
  reading: 'Leyendo extracto',
  validating: 'Validando',
};
const AI_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const UNSAVED_MESSAGE = 'Tienes movimientos del extracto sin guardar. ¿Salir y perderlos?';

const money = (value: number | null | undefined, currency = 'MXN') =>
  value === null || value === undefined || !Number.isFinite(value)
    ? '—'
    : new Intl.NumberFormat('es-MX', { style: 'currency', currency }).format(value);

const shortDate = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '—');

const toNumberOrNull = (value: string) => {
  const parsed = parseAmount(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export default function BankStatementImport() {
  const { user, isAdmin, isApproved } = useAuth();
  const { data: accounts = [] } = useBankAccounts();
  const { data: categories = [] } = useCategories();
  const { data: contacts = [] } = useContacts();
  const { clients } = useClients();
  const { data: collaborators = [] } = useCollaborators();
  const { data: allAccountCategories = [] } = useAllAccountAllowedCategories();
  const saveBatch = useSaveStatementBatch();

  const [step, setStep] = useState<Step>('select');
  const [accountId, setAccountId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<Stage>('uploading');
  const [progress, setProgress] = useState(0);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [scopeMode, setScopeMode] = useState<ScopeMode>('all');
  const [scopeFrom, setScopeFrom] = useState('');
  const [scopeTo, setScopeTo] = useState('');
  // Rango con el que se leyó la hoja en revisión; null si se leyó el documento completo.
  const [readRange, setReadRange] = useState<DateRange | null>(null);
  // La lectura por fechas no encontró movimientos: se ofrece leer todo el documento.
  const [emptyRange, setEmptyRange] = useState(false);

  const [statement, setStatement] = useState<ExtractedStatement | null>(null);
  const [storagePath, setStoragePath] = useState<string | null>(null);
  const [fileHash, setFileHash] = useState<string | null>(null);
  const [previousImports, setPreviousImports] = useState<StatementImport[]>([]);
  const [existing, setExisting] = useState<ExistingMovement[]>([]);
  const [accountImports, setAccountImports] = useState<StatementImport[]>([]);
  const [pendingCharges, setPendingCharges] = useState<PendingCharge[]>([]);
  const [meta, setMeta] = useState({ periodStart: '', periodEnd: '', opening: '', closing: '' });

  const [rows, setRows] = useState<SheetRow[]>([]);
  const [undoStack, setUndoStack] = useState<SheetRow[][]>([]);
  const lastEdit = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [onlyUncategorized, setOnlyUncategorized] = useState(false);
  // Días elegidos en la hoja: solo sus filas se muestran y se guardan. Vacío = todas las fechas.
  const [dateFilter, setDateFilter] = useState<Set<string>>(new Set());
  const [showDuplicates, setShowDuplicates] = useState(false);
  const [bulkCategory, setBulkCategory] = useState('');

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [acknowledged, setAcknowledged] = useState<Record<string, boolean>>({});
  const [result, setResult] = useState<{ saved: number; skipped: number; chargesPaid: number; transfers: number } | null>(null);
  // Fila cuyo traspaso entre monedas está capturando su tipo de cambio.
  const [exchangeRowId, setExchangeRowId] = useState<string | null>(null);
  // Fila desde la que se está dando de alta un cliente o proveedor.
  const [addParty, setAddParty] = useState<{ rowId: string; type: SheetRow['type'] } | null>(null);

  const activeAccounts = useMemo(() => accounts.filter((a) => a.is_active), [accounts]);
  const account = useMemo(() => accounts.find((a) => a.id === accountId), [accounts, accountId]);
  const currency = account?.currency ?? 'MXN';

  // Mismas categorías que ofrece la captura individual para esta cuenta.
  const allowedCategoryIds = useMemo(() => {
    const ids = allAccountCategories.filter((ac) => ac.account_id === accountId).map((ac) => ac.category_id);
    return ids.length > 0 ? new Set(ids) : null;
  }, [allAccountCategories, accountId]);
  const sheetCategories = useMemo<CategoryLite[]>(
    () =>
      (categories as CategoryLite[]).filter(
        (c) => c.is_active && c.type !== 'transfer' && (!allowedCategoryIds || allowedCategoryIds.has(c.id)),
      ),
    [categories, allowedCategoryIds],
  );
  const categoriesById = useMemo(
    () => new Map((categories as CategoryLite[]).map((c) => [c.id, c])),
    [categories],
  );
  const clientOptions = useMemo(
    () => clients.map((c) => ({ id: c.id, name: c.name, type: 'client', is_active: c.is_active, rfc: c.rfc })),
    [clients],
  );
  const supplierOptions = useMemo(
    () => contacts.filter((c) => c.type === 'supplier' && c.is_active),
    [contacts],
  );

  const taxSupplierIds = useMemo(
    () => new Set(supplierOptions.filter((s) => s.is_tax_entity).map((s) => s.id)),
    [supplierOptions],
  );

  const personNames = useMemo(() => collaborators.map((c) => c.name), [collaborators]);

  // Traspasos: la cuenta del extracto y las demás cuentas propias con moneda compatible.
  const ownAccount = useMemo(
    () => (account ? { id: account.id, alias: account.account_alias, currency: account.currency as string } : null),
    [account],
  );
  const transferAccounts = useMemo<TransferAccount[]>(
    () =>
      account
        ? activeAccounts
            .filter((a) => a.id !== account.id && transferKind(account.currency, a.currency) !== null)
            .map((a) => ({
              id: a.id,
              alias: a.account_alias,
              currency: a.currency,
              bankName: (a as { banks?: { name?: string } | null }).banks?.name ?? null,
              accountNumber: a.account_number,
              accountType: a.account_type,
              currentBalance: Number(a.current_balance),
              creditLimit: a.credit_limit,
            }))
        : [],
    [activeAccounts, account],
  );
  const transferAccountsById = useMemo(() => new Map(transferAccounts.map((a) => [a.id, a])), [transferAccounts]);

  useUnsavedChangesGuard(step === 'review', UNSAVED_MESSAGE);

  // Avance aproximado mientras la IA lee el extracto.
  useEffect(() => {
    if (step !== 'extracting' || stage !== 'reading') return;
    const timer = setInterval(() => setProgress((p) => (p < 88 ? p + 1 : p)), 900);
    return () => clearInterval(timer);
  }, [step, stage]);

  // Liga la fila al pago programado y toma su categoría y proveedor si esta cuenta los admite.
  const withCharge = (row: SheetRow, charge: PendingCharge): SheetRow => {
    const next = linkChargeToRow(row, charge, {
      category: sheetCategories.some((c) => c.id === charge.categoryId && c.type === 'expense'),
      supplier: supplierOptions.some((s) => s.id === charge.contactId),
    });
    return applyCategoryRules(next, categoriesById, taxSupplierIds);
  };

  // ---------- Paso 1 y 2: archivo y extracción ----------

  const handleFile = (picked: File | null) => {
    setExtractError(null);
    if (!picked) return setFile(null);
    const extension = (picked.name.split('.').pop() || '').toLowerCase();
    if (['xlsx', 'xls', 'csv'].includes(extension)) {
      toast.info('La carga desde Excel o CSV estará disponible próximamente. Por ahora sube el extracto en PDF o imagen.');
      return setFile(null);
    }
    if (!AI_TYPES.includes(picked.type) || !['pdf', 'jpg', 'jpeg', 'png'].includes(extension)) {
      toast.error('Formato no admitido. Sube un PDF, JPG o PNG.');
      return setFile(null);
    }
    if (picked.size > MAX_STATEMENT_BYTES) {
      toast.error('El archivo supera los 15 MB.');
      return setFile(null);
    }
    setStoragePath(null);
    setFile(picked);
  };

  const requestedRange = useMemo<DateRange | null>(() => {
    if (scopeMode === 'day') return isValidIsoDate(scopeFrom) ? { from: scopeFrom, to: scopeFrom } : null;
    if (scopeMode === 'range') {
      return isValidIsoDate(scopeFrom) && isValidIsoDate(scopeTo) && scopeFrom <= scopeTo ? { from: scopeFrom, to: scopeTo } : null;
    }
    return null;
  }, [scopeMode, scopeFrom, scopeTo]);
  const scopeReady = scopeMode === 'all' || requestedRange !== null;

  const runExtraction = async (wholeDocument = false) => {
    if (!file || !account || !user) return;
    const range = wholeDocument ? null : requestedRange;
    setStep('extracting');
    setExtractError(null);
    setEmptyRange(false);
    try {
      setStage('uploading');
      setProgress(8);
      const hash = fileHash && storagePath ? fileHash : await sha256Hex(file);
      const path = storagePath ?? (await uploadStatementFile(file, user.id));
      setFileHash(hash);
      setStoragePath(path);

      setStage('reading');
      setProgress(25);
      const extracted = await extractStatement(path, account.id, range);

      setStage('validating');
      setProgress(92);
      const period = statementPeriod(extracted);
      let initialRows = buildSheetRows(extracted);
      if (range) {
        // La lectura por fechas se recorta aquí también, por si llegó una fila de otro día.
        initialRows = keepRowsInRange(initialRows, range.from, range.to);
        if (initialRows.length === 0) {
          const found = documentDateRange(extracted);
          setEmptyRange(true);
          setExtractError(
            `El extracto no tiene movimientos ${rangeLabel(range)}.${
              found ? ` Sus movimientos van ${rangeLabel({ from: found.first, to: found.last })}.` : ''
            }`,
          );
          setStep('select');
          return;
        }
      }
      const dates = initialRows.map((r) => r.date).filter(isValidIsoDate).sort();
      const start = range?.from ?? period.start ?? dates[0];
      const end = range?.to ?? period.end ?? dates[dates.length - 1];

      // Los duplicados se buscan también unos días antes y después del periodo: lo
      // capturado un viernes puede aparecer en el banco hasta el lunes.
      const [previous, inPeriod, history, imports, charges] = await Promise.all([
        findImportsByHash(hash),
        start && end
          ? fetchMovementsInPeriod(
              account.id,
              shiftIsoDate(start, -DUPLICATE_DAY_TOLERANCE),
              shiftIsoDate(end, DUPLICATE_DAY_TOLERANCE),
            )
          : Promise.resolve([]),
        fetchAccountHistory(account.id),
        fetchAccountImports(account.id),
        // Todos los pagos sin atender hasta el fin del periodo: un pago atrasado de meses
        // anteriores se puede ligar a mano; la liga automática sí exige cercanía al vencimiento.
        end ? fetchPendingCharges(account.id, shiftIsoDate(end, CHARGE_DAY_TOLERANCE)) : Promise.resolve([]),
      ]);

      initialRows = suggestForRows(initialRows, {
        history,
        categories: categories as CategoryLite[],
        allowedCategoryIds,
        clients,
        suppliers: supplierOptions,
        account: ownAccount,
        transferAccounts,
      });
      const duplicates = findDuplicates(initialRows, inPeriod);
      initialRows = initialRows.map((row) => (duplicates.has(row.id) ? { ...row, include: false } : row));

      // Un egreso que coincide con un pago programado pendiente queda ligado a él,
      // para que al guardar ese pago se marque como pagado y nadie lo pague otra vez.
      const chargeLinks = matchPendingCharges(initialRows.filter((row) => !duplicates.has(row.id)), charges);
      initialRows = initialRows.map((row) => {
        const charge = charges.find((c) => c.instanceId === chargeLinks.get(row.id));
        return charge ? withCharge(row, charge) : row;
      });

      setStatement(extracted);
      setPreviousImports(previous);
      setExisting(inPeriod);
      setAccountImports(imports);
      setPendingCharges(charges);
      setMeta({
        periodStart: period.start ?? '',
        periodEnd: period.end ?? '',
        opening: extracted.opening_balance === null ? '' : String(extracted.opening_balance),
        closing: extracted.closing_balance === null ? '' : String(extracted.closing_balance),
      });
      setRows(initialRows);
      setUndoStack([]);
      setSelected(new Set());
      setOnlyErrors(false);
      setOnlyUncategorized(false);
      setReadRange(range);
      setDateFilter(new Set());
      setShowDuplicates(false);
      setAcknowledged({});
      setProgress(100);
      setStep('review');
      if (initialRows.length === 0) toast.warning('No se encontraron movimientos en el extracto.');
    } catch (error) {
      const message =
        error instanceof StatementExtractionError || error instanceof Error
          ? error.message
          : 'No se pudo leer el extracto. Intenta de nuevo.';
      setExtractError(message);
      toast.error(message);
      setStep('select');
    }
  };

  // ---------- Paso 3: hoja ----------

  const commit = useCallback(
    (next: SheetRow[], editKey = '') => {
      const now = Date.now();
      const sameEdit = editKey !== '' && lastEdit.current.key === editKey && now - lastEdit.current.at < 1500;
      lastEdit.current = { key: editKey, at: now };
      if (!sameEdit) setUndoStack((stack) => [...stack.slice(-49), rows]);
      setRows(next);
    },
    [rows],
  );

  // Una categoría sin cliente/proveedor (viáticos, caja chica, no identificado) lo quita de la fila,
  // y un traspaso deja la fila sin cliente, proveedor, referencia ni cargo recurrente.
  const withoutPartyIfNotApplicable = (row: SheetRow): SheetRow => applyCategoryRules(row, categoriesById, taxSupplierIds);

  // Liga (o desliga, con null) la fila a un pago programado; cada pago va en una sola fila.
  const handleLinkCharge = (rowId: string, instanceId: string | null) => {
    const charge = pendingCharges.find((c) => c.instanceId === instanceId);
    commit(
      rows.map((row) => {
        if (row.id === rowId) return charge ? withCharge(row, charge) : { ...row, chargeInstanceId: '' };
        return charge && row.chargeInstanceId === charge.instanceId ? { ...row, chargeInstanceId: '' } : row;
      }),
    );
  };

  const handleRowChange = (id: string, patch: Partial<SheetRow>, field: string) => {
    // El tipo de cambio capturado vale para un monto y una cuenta: si cambian, se pide de nuevo.
    const resetExchange = field === 'amount' || field === 'transferAccountId';
    commit(
      rows.map((row) =>
        row.id === id
          ? withoutPartyIfNotApplicable({
              ...row,
              ...(resetExchange ? { transferRate: '', transferCounterAmount: '' } : {}),
              ...patch,
            })
          : row,
      ),
      `${id}:${field}`,
    );
    if (field === 'transferAccountId') {
      const other = transferAccountsById.get(patch.transferAccountId ?? '');
      if (other && account && other.currency !== account.currency) openExchange(id);
    }
  };

  // El tipo de cambio se calcula sobre el monto de la fila, así que debe estar capturado antes.
  const openExchange = (id: string) => {
    const amount = parseAmount(rows.find((row) => row.id === id)?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Escribe primero el monto de la fila para capturar el tipo de cambio.');
      return;
    }
    setExchangeRowId(id);
  };

  const undo = () => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      setRows(stack[stack.length - 1]);
      lastEdit.current = { key: '', at: 0 };
      return stack.slice(0, -1);
    });
  };

  const addRow = (type: SheetRow['type']) => {
    commit([
      ...rows,
      {
        id: newRowId(), include: true, date: meta.periodEnd || meta.periodStart || '', type,
        amount: '', description: '', bankReference: '', reference: '', categoryId: '', partyId: '', printedBalance: null,
        page: null, manual: true, suggestedCategory: false, suggestedParty: false, chargeInstanceId: '',
        transferAccountId: '', transferRate: '', transferCounterAmount: '',
      },
    ]);
    setOnlyErrors(false);
    setOnlyUncategorized(false);
  };

  const deleteRows = (ids: Set<string>) => {
    commit(rows.filter((row) => !ids.has(row.id)));
    setSelected((current) => new Set([...current].filter((id) => !ids.has(id))));
  };

  const duplicates = useMemo(() => findDuplicates(rows, existing), [rows, existing]);
  // Una lectura por fechas no trae el documento completo, así que no hay saldo corrido que comparar.
  const balanceMismatch = useMemo(
    () => runningBalanceMismatches(readRange ? null : toNumberOrNull(meta.opening), rows),
    [meta.opening, rows, readRange],
  );

  // Filtro por día: las fechas de la hoja con cuántas filas faltan por registrar en cada una.
  const availableDates = useMemo(
    () => dateOptions(rows, (id) => duplicates.has(id) && !rows.find((row) => row.id === id)?.include),
    [rows, duplicates],
  );
  // Un día elegido que ya no existe en la hoja (se corrigió la fecha de sus filas) deja de filtrar.
  const activeDates = useMemo(
    () => new Set([...dateFilter].filter((date) => availableDates.some((option) => option.date === date))),
    [dateFilter, availableDates],
  );
  const scopedRows = useMemo(() => rows.filter((row) => rowInDates(row, activeDates)), [rows, activeDates]);
  // Las filas de los días no elegidos quedan fuera del guardado sin perder su marca.
  const effectiveRows = useMemo(
    () =>
      activeDates.size === 0
        ? rows
        : rows.map((row) => (row.include && !rowInDates(row, activeDates) ? { ...row, include: false } : row)),
    [rows, activeDates],
  );
  const hiddenDuplicates = useMemo(
    () => scopedRows.filter((row) => duplicates.has(row.id) && !row.include).length,
    [scopedRows, duplicates],
  );
  const toggleDate = (date: string | null) => {
    setDateFilter((current) => {
      if (date === null) return new Set();
      const next = new Set([...current].filter((d) => activeDates.has(d)));
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
    setSelected(new Set());
  };

  // Movimientos ya capturados en las otras cuentas de los traspasos, para no registrarlos dos veces allá.
  const counterpartIds = useMemo(
    () => [...new Set(rows.filter((row) => isTransferRow(row) && row.transferAccountId).map((row) => row.transferAccountId!))].sort(),
    [rows],
  );
  const counterpartRange = useMemo(() => {
    const dates = rows.map((row) => row.date).filter(isValidIsoDate).sort();
    const start = meta.periodStart || dates[0];
    const end = meta.periodEnd || dates[dates.length - 1];
    return isValidIsoDate(start) && isValidIsoDate(end)
      ? { start: shiftIsoDate(start, -DUPLICATE_DAY_TOLERANCE), end: shiftIsoDate(end, DUPLICATE_DAY_TOLERANCE) }
      : null;
  }, [rows, meta.periodStart, meta.periodEnd]);
  const counterpartQueries = useQueries({
    queries: counterpartIds.map((id) => ({
      queryKey: ['statement-counterpart-movements', id, counterpartRange?.start, counterpartRange?.end],
      queryFn: () => fetchMovementsInPeriod(id, counterpartRange!.start, counterpartRange!.end),
      enabled: step === 'review' && !!counterpartRange,
      staleTime: 0,
    })),
  });
  const counterpartLoading = counterpartQueries.some((query) => query.isFetching && !query.data);
  const counterpartFailed = counterpartQueries.some((query) => query.isError);
  // Cambia cuando llega una lectura nueva de cualquiera de las otras cuentas.
  const counterpartVersion = counterpartQueries.map((query) => query.dataUpdatedAt).join(',');
  const counterpartDuplicates = useMemo(
    () =>
      findCounterpartDuplicates(
        effectiveRows,
        ownAccount,
        transferAccountsById,
        new Map(counterpartIds.map((id, index) => [id, counterpartQueries[index]?.data ?? []])),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effectiveRows, ownAccount, transferAccountsById, counterpartIds, counterpartVersion],
  );

  const statusById = useMemo(() => {
    const ctx = {
      periodStart: meta.periodStart || null, periodEnd: meta.periodEnd || null, categoriesById,
      account: ownAccount, transferAccounts: transferAccountsById, taxSupplierIds,
    };
    const map = new Map<string, RowStatus>();
    for (const row of rows) {
      const errors = rowErrors(row, ctx);
      const repeated = [duplicates.get(row.id), counterpartDuplicates.get(row.id)].filter(Boolean) as string[];
      if (errors.length > 0) map.set(row.id, { kind: 'error', reasons: errors });
      else if (repeated.length > 0) map.set(row.id, { kind: 'duplicate', reasons: repeated });
      else map.set(row.id, { kind: 'new', reasons: [] });
    }
    return map;
  }, [rows, meta.periodStart, meta.periodEnd, categoriesById, duplicates, counterpartDuplicates, ownAccount, transferAccountsById]);

  // La hoja lista siempre los ingresos primero; `rows` conserva el orden del documento.
  const visibleRows = useMemo(
    () =>
      sortIncomeFirst(
        scopedRows.filter((row) => {
          if (isHiddenDuplicate(row, duplicates.has(row.id), showDuplicates)) return false;
          if (onlyErrors && statusById.get(row.id)?.kind !== 'error') return false;
          if (onlyUncategorized && row.categoryId) return false;
          return true;
        }),
      ),
    [scopedRows, duplicates, showDuplicates, onlyErrors, onlyUncategorized, statusById],
  );

  const included = useMemo(() => effectiveRows.filter((row) => row.include), [effectiveRows]);
  const stats = useMemo(() => {
    const errorCount = included.filter((row) => statusById.get(row.id)?.kind === 'error').length;
    return {
      total: scopedRows.length,
      included: included.length,
      duplicates: scopedRows.filter((row) => duplicates.has(row.id)).length,
      errors: errorCount,
      uncategorized: included.filter((row) => !row.categoryId).length,
    };
  }, [scopedRows, included, statusById, duplicates]);

  const opening = toNumberOrNull(meta.opening);
  const closing = toNumberOrNull(meta.closing);
  // El cuadre revisa que se leyó el documento completo: cuenta todas las filas, marcadas o no.
  // Con una lectura por fechas no hay documento completo que comparar.
  const reconciliation = useMemo(
    () => (readRange ? reconcileReading(null, null, rows) : reconcileReading(opening, closing, rows)),
    [opening, closing, rows, readRange],
  );
  // Totales de lo que se va a guardar.
  const totals = useMemo(() => reconcileStatement(null, null, effectiveRows), [effectiveRows]);
  // Periodo que cubre lo que se guarda: los días elegidos, el rango leído o el periodo del extracto.
  const period = useMemo(
    () => savedPeriod({ start: meta.periodStart, end: meta.periodEnd }, activeDates, readRange),
    [meta.periodStart, meta.periodEnd, activeDates, readRange],
  );
  const mismatchProblems = useMemo(
    () => (statement && account ? accountMismatch(statement, account) : []),
    [statement, account],
  );

  // Cargas anteriores de la cuenta cuyo periodo se cruza con este (otro archivo, mismas fechas).
  const overlaps = useMemo(() => {
    const sameFile = new Set(previousImports.map((imp) => imp.id));
    return overlappingImports(accountImports, period.start, period.end).filter((imp) => !sameFile.has(imp.id));
  }, [accountImports, previousImports, period]);

  const linkedCharges = useMemo(
    () => new Map(rows.filter((row) => row.chargeInstanceId).map((row) => [row.chargeInstanceId, row.id])),
    [rows],
  );
  const linkedIncluded = included.filter((row) => row.chargeInstanceId).length;
  const transfersIncluded = included.filter(isTransferRow).length;

  const warnings = useMemo(() => {
    const list: { key: string; text: string }[] = [];
    if (reconciliation.ok === false) {
      list.push({
        key: 'balance',
        text: `La lectura no cuadra: el saldo inicial más todas las filas leídas difiere en ${money(Math.abs(reconciliation.difference ?? 0), currency)} del saldo final del extracto. Puede faltar o sobrar un movimiento.`,
      });
    }
    if (mismatchProblems.length > 0) list.push({ key: 'account', text: mismatchProblems.join(' ') });
    if (previousImports.length > 0) {
      const last = previousImports[0];
      list.push({
        key: 'file',
        text: `Este extracto ya se cargó el ${new Date(last.created_at).toLocaleDateString('es-MX')} por ${last.created_by_name || 'otro usuario'}.`,
      });
    }
    if (overlaps.length > 0) {
      const shown = overlaps
        .slice(0, 3)
        .map(
          (imp) =>
            `del ${shortDate(imp.period_start)} al ${shortDate(imp.period_end)} (cargado el ${new Date(imp.created_at).toLocaleDateString('es-MX')} por ${imp.created_by_name || 'otro usuario'})`,
        )
        .join('; ');
      list.push({
        key: 'overlap',
        text: `El periodo de este extracto se cruza con ${overlaps.length === 1 ? 'una carga anterior' : `${overlaps.length} cargas anteriores`} de esta cuenta: ${shown}${overlaps.length > 3 ? '; y otras' : ''}. Revisa que las fechas repetidas no se guarden dos veces.`,
      });
    }
    if (counterpartDuplicates.size > 0) {
      const reasons = [...counterpartDuplicates.values()];
      list.push({
        key: 'transfer-duplicate',
        text: `${reasons.length === 1 ? 'Un traspaso ya parece registrado' : `${reasons.length} traspasos ya parecen registrados`} en la otra cuenta: ${reasons.slice(0, 3).join('; ')}${reasons.length > 3 ? '; y otros' : ''}. Si ya están capturados allá, desmarca esas filas.`,
      });
    }
    if (counterpartFailed) {
      list.push({
        key: 'transfer-unchecked',
        text: 'No se pudo revisar si los traspasos ya están capturados en la otra cuenta. Revísalo en Movimientos antes de guardar.',
      });
    }
    return list;
  }, [reconciliation, mismatchProblems, previousImports, overlaps, currency, counterpartDuplicates, counterpartFailed]);

  const canSave =
    stats.included > 0 && stats.errors === 0 && stats.uncategorized === 0 && !saveBatch.isPending && !counterpartLoading;

  const applyBulkCategory = (categoryId: string) => {
    const category = categoriesById.get(categoryId);
    if (!category) return;
    const targets = rows.filter((row) => selected.has(row.id) && row.type === category.type);
    if (targets.length === 0) {
      toast.error('Ninguna fila seleccionada es del tipo de esa categoría.');
      return;
    }
    commit(rows.map((row) =>
      selected.has(row.id) && row.type === category.type
        ? withoutPartyIfNotApplicable({ ...row, categoryId, suggestedCategory: false })
        : row,
    ));
    setBulkCategory('');
    toast.success(`Categoría aplicada a ${targets.length} fila${targets.length === 1 ? '' : 's'}.`);
  };

  const applyBulkParty = (type: SheetRow['type'], partyId: string) => {
    const carriesParty = (row: SheetRow) =>
      selected.has(row.id) && row.type === type && rulesForRow(row, categoriesById).party !== 'none';
    // Una fila con categoría de impuestos solo recibe un proveedor marcado para impuestos.
    const supplier = type === 'expense' ? supplierOptions.find((s) => s.id === partyId) : undefined;
    const applies = (row: SheetRow) =>
      carriesParty(row) && (type === 'income' || supplierAllowedForCategory(supplier, categoriesById.get(row.categoryId)));
    const targets = rows.filter(applies);
    if (targets.length === 0) {
      toast.error(
        type === 'income'
          ? 'Ningún ingreso seleccionado lleva cliente.'
          : rows.some(carriesParty)
            ? 'Ese proveedor no está marcado para pago de impuestos.'
            : 'Ningún egreso seleccionado lleva proveedor.',
      );
      return;
    }
    commit(rows.map((row) => (applies(row) ? { ...row, partyId, suggestedParty: false } : row)));
    toast.success(`${type === 'income' ? 'Cliente' : 'Proveedor'} aplicado a ${targets.length} fila${targets.length === 1 ? '' : 's'}.`);
  };

  const partyName = (row: SheetRow) =>
    (row.type === 'income' ? clientOptions : supplierOptions).find((p) => p.id === row.partyId)?.name ?? '';

  // Igual que en la captura manual: Categoría - Cliente/Proveedor - Referencia.
  const reportDescription = (row: SheetRow) => {
    if (isTransferRow(row)) {
      const transfer = resolveTransfer(row, ownAccount, transferAccountsById);
      return transfer.ok ? transfer.description : '';
    }
    const category = categoriesById.get(row.categoryId);
    if (!category) return '';
    return buildMovementDescription({
      categoryName: category.name,
      inputMode: category.input_mode,
      entityName: rulesForRow(row, categoriesById).party === 'none' ? '' : partyName(row),
      reference: row.reference,
      description: row.reference,
    });
  };

  const downloadExcel = () => {
    const data = sortIncomeFirst(scopedRows).map((row) => ({
      Incluir: row.include ? 'Sí' : 'No',
      Fecha: row.date,
      Tipo: row.type === 'income' ? 'Ingreso' : 'Egreso',
      Monto: toNumberOrNull(row.amount),
      Categoría: isTransferRow(row) ? TRANSFER_CATEGORY_NAME : categoriesById.get(row.categoryId)?.name ?? '',
      'Cliente / Proveedor': partyName(row),
      'Cuenta del traspaso': isTransferRow(row) ? transferAccountsById.get(row.transferAccountId ?? '')?.alias ?? '' : '',
      'Tipo de cambio': isTransferRow(row) && row.transferRate ? Number(row.transferRate) : '',
      'Monto en la otra moneda': isTransferRow(row) && row.transferCounterAmount ? Number(row.transferCounterAmount) : '',
      Referencia: row.reference,
      'Descripción para reporte': reportDescription(row),
      'Descripción del banco (solo consulta)': row.description,
      'Cargo recurrente ligado': row.chargeInstanceId
        ? pendingCharges.find((c) => c.instanceId === row.chargeInstanceId)?.description ?? 'Sí'
        : '',
      Estado: { new: 'Nuevo', duplicate: 'Posible duplicado', error: 'Error' }[statusById.get(row.id)?.kind ?? 'new'],
      Motivo: statusById.get(row.id)?.reasons.join('. ') ?? '',
    }));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(data), 'Extracto');
    XLSX.writeFile(book, `extracto-${account?.account_alias ?? 'cuenta'}-${meta.periodStart || 'sin-periodo'}.xlsx`);
  };

  // ---------- Paso 4: guardar ----------

  const save = async () => {
    if (!account || !statement) return;
    const balance = checkFinalBalance({
      currentBalance: Number(account.current_balance),
      totalIncome: totals.totalIncome,
      totalExpense: totals.totalExpense,
      accountType: account.account_type,
      creditLimit: account.credit_limit,
    });
    if (balance.ok === false) {
      toast.error(
        balance.reason === 'credit_limit'
          ? 'El saldo final excedería el límite de crédito de la cuenta.'
          : `El saldo final de la cuenta quedaría en negativo (${money(balance.finalBalance, currency)}). Revisa el saldo inicial de la cuenta o los movimientos incluidos.`,
      );
      return;
    }

    const transferProblems = counterpartBalanceProblems(effectiveRows, ownAccount, transferAccountsById);
    if (transferProblems.length > 0) {
      toast.error(transferProblems[0]);
      return;
    }

    if (included.some((row) => isTransferRow(row) && !resolveTransfer(row, ownAccount, transferAccountsById).ok)) {
      toast.error('Hay un traspaso incompleto. Revisa su cuenta y su tipo de cambio.');
      return;
    }

    const payload: BatchRow[] = included.map((row) => {
      const transfer = isTransferRow(row) ? resolveTransfer(row, ownAccount, transferAccountsById) : null;
      if (transfer && transfer.ok) {
        return {
          movement_date: row.date,
          type: row.type,
          amount: parseAmount(row.amount),
          description: transfer.description,
          reference: null,
          bank_description: row.description.trim() || null,
          category_id: null,
          client_id: null,
          contact_id: null,
          recurring_instance_id: null,
          transfer_account_id: transfer.other.id,
          transfer_amount: transfer.counterAmount,
          transfer_rate: transfer.rate,
        };
      }
      const partyId = rulesForRow(row, categoriesById).party === 'none' ? null : row.partyId || null;
      return {
        movement_date: row.date,
        type: row.type,
        amount: parseAmount(row.amount),
        description: reportDescription(row),
        reference: row.reference.trim() || null,
        bank_description: row.description.trim() || null,
        category_id: row.categoryId,
        client_id: row.type === 'income' ? partyId : null,
        contact_id: row.type === 'expense' ? partyId : null,
        recurring_instance_id: row.type === 'expense' ? row.chargeInstanceId || null : null,
      };
    });

    try {
      const saved = await saveBatch.mutateAsync({
        accountId: account.id,
        info: {
          file_path: storagePath,
          file_name: file?.name ?? null,
          file_sha256: fileHash,
          period_start: period.start || null,
          period_end: period.end || null,
          opening_balance: opening,
          closing_balance: closing,
          extracted_count: statement.movements.length,
          skipped_count: rows.length - included.length,
        },
        rows: payload,
      });
      setResult({
        saved: saved.saved_count,
        skipped: rows.length - included.length,
        chargesPaid: saved.charges_paid ?? 0,
        transfers: saved.transfers ?? 0,
      });
      setConfirmOpen(false);
      setStep('done');
      toast.success(`Se guardaron ${saved.saved_count} movimientos.`);
    } catch (error) {
      setConfirmOpen(false);
      toast.error(error instanceof Error ? error.message : 'No se pudieron guardar los movimientos. No se guardó ninguno.');
    }
  };

  const handleSaveClick = () => {
    if (!canSave) return;
    if (warnings.length > 0) {
      setAcknowledged({});
      setConfirmOpen(true);
    } else {
      save();
    }
  };

  const reset = () => {
    setStep('select');
    setFile(null);
    setStatement(null);
    setStoragePath(null);
    setFileHash(null);
    setRows([]);
    setUndoStack([]);
    setSelected(new Set());
    setExisting([]);
    setAccountImports([]);
    setPendingCharges([]);
    setPreviousImports([]);
    setResult(null);
    setExtractError(null);
    setEmptyRange(false);
    setReadRange(null);
    setDateFilter(new Set());
    setShowDuplicates(false);
  };

  const discard = () => {
    if (window.confirm(UNSAVED_MESSAGE)) reset();
  };

  const exchangeRow = rows.find((row) => row.id === exchangeRowId);
  const exchangeOther = exchangeRow ? transferAccountsById.get(exchangeRow.transferAccountId ?? '') : undefined;
  const exchangeTarget: TransferExchangeTarget | null =
    exchangeRow && exchangeOther && ownAccount && exchangeOther.currency !== ownAccount.currency
      ? {
          rowId: exchangeRow.id, rowType: exchangeRow.type, amount: parseAmount(exchangeRow.amount),
          ownAlias: ownAccount.alias, ownCurrency: ownAccount.currency,
          otherAlias: exchangeOther.alias, otherCurrency: exchangeOther.currency,
          rate: exchangeRow.transferRate ?? '', counterAmount: exchangeRow.transferCounterAmount ?? '',
        }
      : null;

  const movementsLink = `/bancos/movimientos?cuenta=${accountId}${period.start ? `&desde=${period.start}` : ''}${period.end ? `&hasta=${period.end}` : ''}`;
  const selectedTypes = new Set(rows.filter((row) => selected.has(row.id)).map((row) => row.type));

  return (
    <MainLayout title="Cargar extracto" subtitle="Lee un extracto bancario y guarda sus movimientos de una vez" hideSearch>
      <div className="space-y-6">
        {step === 'select' && (
          <section className="rounded-lg border border-border bg-card p-4 sm:p-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="statement-account">Cuenta bancaria</Label>
                <Select value={accountId} onValueChange={setAccountId}>
                  <SelectTrigger id="statement-account">
                    <SelectValue placeholder="Seleccionar cuenta" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeAccounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.account_alias} ({a.currency})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="statement-file">Extracto (PDF, JPG o PNG)</Label>
                <Input
                  id="statement-file"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.xlsx,.csv"
                  onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
                />
                <p className="text-xs text-muted-foreground">
                  Máximo 15 MB y 40 páginas. Excel y CSV: próximamente.
                </p>
              </div>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="statement-scope">Movimientos a leer</Label>
                <Select value={scopeMode} onValueChange={(value) => setScopeMode(value as ScopeMode)}>
                  <SelectTrigger id="statement-scope">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todo el documento</SelectItem>
                    <SelectItem value="day">Solo un día</SelectItem>
                    <SelectItem value="range">Un rango de días</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Opcional. Si solo necesitas un día, la lectura es más rápida. También puedes leer todo y elegir el día en
                  la hoja de revisión.
                </p>
              </div>
              {scopeMode !== 'all' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="scope-from">{scopeMode === 'day' ? 'Día' : 'Desde'}</Label>
                    <Input id="scope-from" type="date" value={scopeFrom} onChange={(e) => setScopeFrom(e.target.value)} />
                  </div>
                  {scopeMode === 'range' && (
                    <div className="space-y-2">
                      <Label htmlFor="scope-to">Hasta</Label>
                      <Input id="scope-to" type="date" value={scopeTo} min={scopeFrom || undefined}
                        onChange={(e) => setScopeTo(e.target.value)} />
                    </div>
                  )}
                </div>
              )}
            </div>
            {extractError && (
              <p className="mt-4 flex items-start gap-2 text-sm text-destructive" role="alert">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {extractError}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={() => runExtraction()} disabled={!file || !accountId || !scopeReady}>
                {extractError ? <RotateCcw className="mr-2 h-4 w-4" /> : <FileUp className="mr-2 h-4 w-4" />}
                {extractError ? 'Reintentar lectura' : 'Leer extracto'}
              </Button>
              {emptyRange && (
                <Button
                  variant="outline"
                  disabled={!file || !accountId}
                  onClick={() => {
                    setScopeMode('all');
                    runExtraction(true);
                  }}
                >
                  Leer todo el documento
                </Button>
              )}
            </div>
          </section>
        )}

        {step === 'extracting' && (
          <section className="rounded-lg border border-border bg-card p-6" aria-live="polite">
            <div className="mb-3 flex items-center gap-2 text-sm font-medium">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              {STAGE_LABEL[stage]}…
            </div>
            <Progress value={progress} />
            <div className="mt-3 flex justify-between text-xs text-muted-foreground">
              {(Object.keys(STAGE_LABEL) as Stage[]).map((key) => (
                <span key={key} className={cn(key === stage && 'font-semibold text-foreground')}>
                  {STAGE_LABEL[key]}
                </span>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Un extracto largo puede tardar un par de minutos. No cierres esta pantalla.
            </p>
          </section>
        )}

        {step === 'review' && statement && account && (
          <>
            <section className="rounded-lg border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">
                    {account.account_alias} ({account.currency})
                    {statement.bank_name ? ` · ${statement.bank_name}` : ''}
                  </h2>
                  <p className="text-xs text-muted-foreground">{file?.name}</p>
                  {readRange && (
                    <p className="text-xs text-muted-foreground" data-testid="partial-reading">
                      Lectura parcial: solo los movimientos {rangeLabel(readRange)}.
                    </p>
                  )}
                </div>
                <div
                  className={cn(
                    'flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium',
                    reconciliation.ok === true && 'border-success/40 text-success',
                    reconciliation.ok === false && 'border-destructive/50 text-destructive',
                    reconciliation.ok === null && 'border-border text-muted-foreground',
                  )}
                  data-testid="reconciliation"
                >
                  {reconciliation.ok === true && <><CheckCircle2 className="h-4 w-4" /> Cuadra con el saldo final</>}
                  {reconciliation.ok === false && (
                    <><XCircle className="h-4 w-4" /> No cuadra: diferencia de {money(reconciliation.difference, currency)}</>
                  )}
                  {reconciliation.ok === null && (
                    <>{readRange ? 'Lectura parcial: no se compara con el saldo final' : 'Sin saldo inicial o final para cuadrar'}</>
                  )}
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label htmlFor="period-start" className="text-xs">Periodo desde</Label>
                  <Input id="period-start" type="date" className="h-8" value={meta.periodStart}
                    onChange={(e) => setMeta({ ...meta, periodStart: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="period-end" className="text-xs">Periodo hasta</Label>
                  <Input id="period-end" type="date" className="h-8" value={meta.periodEnd}
                    onChange={(e) => setMeta({ ...meta, periodEnd: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="opening" className="text-xs">Saldo inicial del extracto</Label>
                  <Input id="opening" inputMode="decimal" className="h-8 text-right tabular-nums" value={meta.opening}
                    onChange={(e) => setMeta({ ...meta, opening: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="closing" className="text-xs">Saldo final del extracto</Label>
                  <Input id="closing" inputMode="decimal" className="h-8 text-right tabular-nums" value={meta.closing}
                    onChange={(e) => setMeta({ ...meta, closing: e.target.value })} />
                </div>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4 lg:grid-cols-8" data-testid="statement-summary">
                {[
                  ['Filas', stats.total],
                  ['Incluidas', stats.included],
                  ['Duplicados', stats.duplicates],
                  ['Errores', stats.errors],
                  ['Sin categoría', stats.uncategorized],
                  ['Total ingresos', money(totals.totalIncome, currency)],
                  ['Total egresos', money(totals.totalExpense, currency)],
                  ['Saldo actual en el sistema', money(Number(account.current_balance), currency)],
                ].map(([label, value]) => (
                  <div key={label as string}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="font-semibold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>

              {(warnings.length > 0 || existing.length > 0 || linkedIncluded > 0 || transfersIncluded > 0) && (
                <ul className="mt-4 space-y-1 text-sm">
                  {warnings.map((warning) => (
                    <li key={warning.key} className="flex items-start gap-2 text-destructive">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      {warning.text}
                    </li>
                  ))}
                  {existing.length > 0 && (
                    <li className="flex items-start gap-2 text-muted-foreground">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      Ya hay {existing.length} movimiento{existing.length === 1 ? '' : 's'} capturado{existing.length === 1 ? '' : 's'} en
                      esta cuenta en el periodo o hasta {DUPLICATE_DAY_TOLERANCE} días antes o después. Las filas del mismo tipo y monto
                      llegan desmarcadas y ocultas como "Posible duplicado".
                    </li>
                  )}
                  {linkedIncluded > 0 && (
                    <li className="flex items-start gap-2 text-muted-foreground" data-testid="linked-charges-note">
                      <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      {linkedIncluded} fila{linkedIncluded === 1 ? '' : 's'} corresponde{linkedIncluded === 1 ? '' : 'n'} a un cargo
                      recurrente pendiente. Al guardar, ese pago quedará como pagado y no habrá que registrarlo otra vez.
                    </li>
                  )}
                  {transfersIncluded > 0 && (
                    <li className="flex items-start gap-2 text-muted-foreground" data-testid="transfers-note">
                      <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      {transfersIncluded} fila{transfersIncluded === 1 ? ' es un traspaso' : 's son traspasos'} entre cuentas propias.
                      Al guardar se registra también el movimiento en la otra cuenta, con su saldo.
                    </li>
                  )}
                </ul>
              )}
            </section>

            <section className="space-y-3">
              {(availableDates.length > 1 || hiddenDuplicates > 0 || showDuplicates) && (
                <div className="space-y-3 rounded-lg border border-border bg-card p-3" data-testid="sheet-filters">
                  {availableDates.length > 1 && (
                    <div className="space-y-2">
                      <p className="text-sm">
                        Se detectaron movimientos de <strong>{availableDates.length} fechas</strong> (
                        {rangeLabel({ from: availableDates[availableDates.length - 1].date, to: availableDates[0].date })}).
                        Elige el día o los días que vas a registrar: los demás se ocultan y no se guardan.
                      </p>
                      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por fecha">
                        <Button size="sm" variant={activeDates.size === 0 ? 'default' : 'outline'}
                          aria-pressed={activeDates.size === 0} onClick={() => toggleDate(null)}>
                          Todas las fechas · {availableDates.reduce((sum, option) => sum + option.count, 0)}
                        </Button>
                        {availableDates.map((option) => (
                          <Button key={option.date} size="sm" variant={activeDates.has(option.date) ? 'default' : 'outline'}
                            aria-pressed={activeDates.has(option.date)} onClick={() => toggleDate(option.date)}
                            title={`${option.count} por registrar`}>
                            {shortDate(option.date)} · {option.count}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                  {(hiddenDuplicates > 0 || showDuplicates) && (
                    <label className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={showDuplicates}
                        onCheckedChange={(c) => {
                          setShowDuplicates(c === true);
                          setSelected(new Set());
                        }}
                      />
                      Mostrar posibles duplicados ({hiddenDuplicates})
                      <span className="text-xs text-muted-foreground">
                        Ya parecen registrados; están desmarcados y no se guardan.
                      </span>
                    </label>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => addRow('income')}>
                  <Plus className="mr-1 h-4 w-4" /> Agregar ingreso
                </Button>
                <Button variant="outline" size="sm" onClick={() => addRow('expense')}>
                  <Plus className="mr-1 h-4 w-4" /> Agregar egreso
                </Button>
                <Button variant="outline" size="sm" onClick={undo} disabled={undoStack.length === 0}>
                  <Undo2 className="mr-1 h-4 w-4" /> Deshacer
                </Button>
                <Button variant="outline" size="sm" onClick={downloadExcel}>
                  <Download className="mr-1 h-4 w-4" /> Descargar Excel
                </Button>
                <label className="ml-2 flex items-center gap-2 text-sm">
                  <Checkbox checked={onlyErrors} onCheckedChange={(c) => setOnlyErrors(c === true)} />
                  Solo con errores
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={onlyUncategorized} onCheckedChange={(c) => setOnlyUncategorized(c === true)} />
                  Solo sin categoría
                </label>
              </div>

              {selected.size > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-primary/40 bg-primary/5 p-2 text-sm">
                  <span className="font-medium">{selected.size} seleccionada{selected.size === 1 ? '' : 's'}</span>
                  <Select value={bulkCategory} onValueChange={applyBulkCategory}>
                    <SelectTrigger className="h-8 w-56" aria-label="Aplicar categoría a la selección">
                      <SelectValue placeholder="Aplicar categoría" />
                    </SelectTrigger>
                    <SelectContent>
                      {sheetCategories
                        .filter((c) => selectedTypes.has(c.type as SheetRow['type']))
                        .map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name} ({c.type === 'income' ? 'Ingreso' : 'Egreso'})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  {selectedTypes.has('income') && (
                    <div className="w-52">
                      <ContactDropdownWithFilter contacts={clientOptions} value="" className="h-8"
                        onChange={(id) => applyBulkParty('income', id)} placeholder="Aplicar cliente" />
                    </div>
                  )}
                  {selectedTypes.has('expense') && (
                    <div className="w-52">
                      <ContactDropdownWithFilter contacts={supplierOptions} value="" className="h-8"
                        onChange={(id) => applyBulkParty('expense', id)} placeholder="Aplicar proveedor" />
                    </div>
                  )}
                  <Button variant="outline" size="sm"
                    onClick={() => commit(rows.map((r) => (selected.has(r.id) ? { ...r, include: true } : r)))}>
                    Incluir
                  </Button>
                  <Button variant="outline" size="sm"
                    onClick={() => commit(rows.map((r) => (selected.has(r.id) ? { ...r, include: false } : r)))}>
                    Excluir
                  </Button>
                  <Button variant="outline" size="sm" className="text-destructive" onClick={() => deleteRows(selected)}>
                    <Trash2 className="mr-1 h-4 w-4" /> Eliminar filas
                  </Button>
                </div>
              )}

              <StatementSheet
                rows={visibleRows}
                statusById={statusById}
                balanceMismatch={balanceMismatch}
                categories={sheetCategories}
                clients={clientOptions}
                suppliers={supplierOptions}
                personNames={personNames}
                charges={pendingCharges}
                linkedCharges={linkedCharges}
                onLinkCharge={handleLinkCharge}
                reportDescription={reportDescription}
                onAddParty={canCreateStatementParty(isAdmin, isApproved) ? (rowId, type) => setAddParty({ rowId, type }) : undefined}
                canAddTaxSupplier={isAdmin}
                accountCurrency={currency}
                transferAccounts={transferAccounts}
                onEditExchange={openExchange}
                selected={selected}
                onChange={handleRowChange}
                onToggleSelect={(id) =>
                  setSelected((current) => {
                    const next = new Set(current);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  })
                }
                onSelectAll={(checked) => setSelected(checked ? new Set(visibleRows.map((r) => r.id)) : new Set())}
                onDelete={(id) => deleteRows(new Set([id]))}
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  {stats.errors > 0
                    ? `Corrige o desmarca ${stats.errors} fila${stats.errors === 1 ? '' : 's'} con error para poder guardar.`
                    : stats.uncategorized > 0
                      ? `Falta la categoría en ${stats.uncategorized} fila${stats.uncategorized === 1 ? '' : 's'} incluida${stats.uncategorized === 1 ? '' : 's'}.`
                      : 'Nada se guarda hasta que presiones Guardar.'}
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={discard}>Descartar</Button>
                  <Button onClick={handleSaveClick} disabled={!canSave}>
                    {saveBatch.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Guardar {stats.included} movimiento{stats.included === 1 ? '' : 's'}
                  </Button>
                </div>
              </div>
            </section>
          </>
        )}

        {step === 'done' && result && (
          <section className="rounded-lg border border-border bg-card p-6">
            <div className="flex items-center gap-2 text-lg font-semibold text-success">
              <CheckCircle2 className="h-5 w-5" /> Extracto guardado
            </div>
            <p className="mt-2 text-sm">
              Guardados: <strong>{result.saved}</strong> · Omitidos: <strong>{result.skipped}</strong>
              {result.chargesPaid > 0 && (
                <> · Cargos recurrentes marcados como pagados: <strong>{result.chargesPaid}</strong></>
              )}
              {result.transfers > 0 && (
                <> · Traspasos registrados en ambas cuentas: <strong>{result.transfers}</strong></>
              )}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild>
                <Link to={movementsLink}>Ver en Movimientos</Link>
              </Button>
              <Button variant="outline" onClick={reset}>Cargar otro extracto</Button>
            </div>
          </section>
        )}

        {step !== 'review' && step !== 'extracting' && <RecentStatementImports />}
      </div>

      <ClientFormDialog
        open={addParty?.type === 'income'}
        onOpenChange={(open) => !open && setAddParty(null)}
        onClientCreated={(clientId) => {
          if (addParty) handleRowChange(addParty.rowId, { partyId: clientId, suggestedParty: false }, 'partyId');
        }}
      />
      <SupplierQuickDialog
        taxEntity={isAdmin && isTaxOnlyCategory(categoriesById.get(rows.find((r) => r.id === addParty?.rowId)?.categoryId ?? ''))}
        open={addParty?.type === 'expense'}
        onOpenChange={(open) => !open && setAddParty(null)}
        onCreated={(supplierId) => {
          if (addParty) handleRowChange(addParty.rowId, { partyId: supplierId, suggestedParty: false }, 'partyId');
        }}
      />

      <TransferExchangeDialog
        target={exchangeTarget}
        onClose={() => setExchangeRowId(null)}
        onConfirm={({ rate, counterAmount }) => {
          if (exchangeRowId) {
            handleRowChange(exchangeRowId, { transferRate: rate, transferCounterAmount: counterAmount }, 'transferRate');
          }
          setExchangeRowId(null);
        }}
      />

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirma antes de guardar</AlertDialogTitle>
            <AlertDialogDescription>
              Marca cada aviso para confirmar que quieres guardar de todos modos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-3">
            {warnings.map((warning) => (
              <label key={warning.key} className="flex items-start gap-2 text-sm">
                <Checkbox
                  className="mt-0.5"
                  checked={acknowledged[warning.key] === true}
                  onCheckedChange={(c) => setAcknowledged((a) => ({ ...a, [warning.key]: c === true }))}
                />
                <span>{warning.text}</span>
              </label>
            ))}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={warnings.some((w) => !acknowledged[w.key]) || saveBatch.isPending}
              onClick={(event) => {
                event.preventDefault();
                save();
              }}
            >
              Guardar de todos modos
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
}
