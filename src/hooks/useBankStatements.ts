import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type {
  ExistingMovement,
  ExtractedStatement,
  HistoryMovement,
  PendingCharge,
} from '@/lib/bankStatement';

export const STATEMENT_BUCKET = 'bank-statements';
export const MAX_STATEMENT_BYTES = 15 * 1024 * 1024;
const PAGE = 1000;

export interface StatementImport {
  id: string;
  account_id: string;
  file_path: string | null;
  file_name: string | null;
  file_sha256: string | null;
  period_start: string | null;
  period_end: string | null;
  saved_count: number;
  skipped_count: number;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  account?: { account_alias: string; currency: string } | null;
}

export class StatementExtractionError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export function useRecentStatementImports() {
  return useQuery({
    queryKey: ['bank-statement-imports'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bank_statement_imports')
        .select('*, account:bank_accounts(account_alias, currency)')
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw error;
      return data as unknown as StatementImport[];
    },
  });
}

/** Cargas anteriores del mismo archivo (misma huella SHA-256). */
export async function findImportsByHash(sha256: string): Promise<StatementImport[]> {
  const { data, error } = await supabase
    .from('bank_statement_imports')
    .select('*')
    .eq('file_sha256', sha256)
    .order('created_at', { ascending: false })
    .limit(5);
  if (error) throw error;
  return data as unknown as StatementImport[];
}

/** Cargas anteriores de la cuenta con periodo, para avisar si se cruzan con este extracto. */
export function fetchAccountImports(accountId: string): Promise<StatementImport[]> {
  return fetchAll<StatementImport>((from, to) =>
    supabase
      .from('bank_statement_imports')
      .select('*')
      .eq('account_id', accountId)
      .not('period_start', 'is', null)
      .not('period_end', 'is', null)
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to) as any,
  );
}

/**
 * Pagos programados sin atender de los cargos recurrentes activos de la cuenta
 * que vencen a más tardar en `until`, incluidos los vencidos de meses anteriores.
 */
export async function fetchPendingCharges(accountId: string, until: string): Promise<PendingCharge[]> {
  const rows = await fetchAll<any>((first, last) =>
    supabase
      .from('recurring_charge_instances')
      .select(
        'id, due_date, expected_amount, recurring_charge:recurring_charges!inner(description, contact_id, category_id, account_id, status, contact:contacts(name))',
      )
      .eq('recurring_charge.account_id', accountId)
      .eq('recurring_charge.status', 'active')
      .in('status', ['pending', 'overdue'])
      .lte('due_date', until)
      .order('due_date', { ascending: false })
      .order('id')
      .range(first, last),
  );
  return rows.map((row) => ({
    instanceId: row.id,
    dueDate: row.due_date,
    expectedAmount: Number(row.expected_amount),
    description: row.recurring_charge?.description ?? '',
    contactId: row.recurring_charge?.contact_id ?? null,
    contactName: row.recurring_charge?.contact?.name ?? '',
    categoryId: row.recurring_charge?.category_id ?? null,
  }));
}

export async function uploadStatementFile(file: File, userId: string): Promise<string> {
  const extension = (file.name.split('.').pop() || '').toLowerCase();
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from(STATEMENT_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error('No se pudo subir el archivo. Intenta de nuevo.');
  return path;
}

/** El navegador no logró hablar con el lector (sin conexión, corte de red o dirección no permitida). */
const CONNECTION_MESSAGE =
  'No se pudo conectar con el lector de extractos. Revisa tu conexión a internet e intenta de nuevo.';

export async function extractStatement(
  storagePath: string,
  accountId: string,
  range?: { from: string; to: string } | null,
): Promise<ExtractedStatement> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new StatementExtractionError('Tu sesión expiró, vuelve a iniciar sesión', 401);

  const call = () =>
    fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/extract-bank-statement`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ storagePath, accountId, dateFrom: range?.from ?? null, dateTo: range?.to ?? null }),
    });

  // Un corte de red rechaza la llamada sin respuesta ("Load failed" en Safari): se intenta una vez más.
  let response: Response;
  let text: string;
  try {
    response = await call();
    text = await response.text();
  } catch (firstError) {
    console.error('[extractStatement] sin respuesta, reintentando:', firstError);
    try {
      response = await call();
      text = await response.text();
    } catch (secondError) {
      console.error('[extractStatement] sin respuesta:', secondError);
      throw new StatementExtractionError(CONNECTION_MESSAGE, 0);
    }
  }

  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  // La lectura llega como respuesta 200 en flujo; si falló, el cuerpo trae el error y su estado.
  const status = response.ok && typeof body?.error === 'string' && typeof body?.status === 'number' ? body.status : response.status;
  if (!response.ok || status !== response.status) {
    if (status === 429) {
      throw new StatementExtractionError('Límite de solicitudes alcanzado. Intenta de nuevo en unos minutos.', 429);
    }
    if (status === 402) {
      throw new StatementExtractionError('Se requieren créditos. Contacta al administrador.', 402);
    }
    if (status === 401) {
      throw new StatementExtractionError('Tu sesión expiró, vuelve a iniciar sesión', 401);
    }
    const message = typeof body?.error === 'string' ? body.error : 'No se pudo leer el extracto. Intenta de nuevo.';
    throw new StatementExtractionError(message, status);
  }
  if (!body || !Array.isArray(body.movements)) {
    throw new StatementExtractionError('La lectura del extracto llegó incompleta. Intenta de nuevo.', 502);
  }
  return body as ExtractedStatement;
}

async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

/** Movimientos ya capturados en la cuenta entre dos fechas. */
export function fetchMovementsInPeriod(accountId: string, start: string, end: string): Promise<ExistingMovement[]> {
  return fetchAll<ExistingMovement>((from, to) =>
    supabase
      .from('bank_movements')
      .select('id, movement_date, type, amount, description, reference, bank_description')
      .eq('account_id', accountId)
      .gte('movement_date', start)
      .lte('movement_date', end)
      .order('movement_date')
      .order('id')
      .range(from, to),
  );
}

/** Historial de la cuenta en los últimos 12 meses, para sugerir categoría y contacto. */
export async function fetchAccountHistory(accountId: string): Promise<HistoryMovement[]> {
  const since = new Date();
  since.setFullYear(since.getFullYear() - 1);
  const rows = await fetchAll<any>((from, to) =>
    supabase
      .from('bank_movements')
      .select('type, description, bank_description, category_id, client_id, contact_id, category:movement_categories(name)')
      .eq('account_id', accountId)
      .gte('movement_date', since.toISOString().slice(0, 10))
      .order('movement_date')
      .order('id')
      .range(from, to),
  );
  return rows.map((row) => ({
    type: row.type,
    description: row.description,
    bank_description: row.bank_description,
    category_id: row.category_id,
    client_id: row.client_id,
    contact_id: row.contact_id,
    category_name: row.category?.name ?? null,
  }));
}

export interface BatchRow {
  movement_date: string;
  type: 'income' | 'expense';
  amount: number;
  description: string;
  reference: string | null;
  /** Texto original del banco; solo consulta. */
  bank_description: string | null;
  /** null en un traspaso entre cuentas propias. */
  category_id: string | null;
  client_id: string | null;
  contact_id: string | null;
  /** Pago programado de un cargo recurrente que esta fila deja como pagado. */
  recurring_instance_id: string | null;
  /** Traspaso: la otra cuenta propia; al guardar se crea también su movimiento. */
  transfer_account_id?: string | null;
  /** Traspaso: monto en la moneda de la otra cuenta. */
  transfer_amount?: number | null;
  /** Traspaso entre monedas: tipo de cambio MXN por USD. */
  transfer_rate?: number | null;
}

export interface BatchImportInfo {
  file_path: string | null;
  file_name: string | null;
  file_sha256: string | null;
  period_start: string | null;
  period_end: string | null;
  opening_balance: number | null;
  closing_balance: number | null;
  extracted_count: number;
  skipped_count: number;
}

export function useSaveStatementBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { accountId: string; info: BatchImportInfo; rows: BatchRow[] }) => {
      const { data, error } = await supabase.rpc('create_bank_movements_batch', {
        p_account_id: input.accountId,
        p_import: input.info as any,
        p_rows: input.rows as any,
      });
      if (error) throw new Error(error.message);
      return data as unknown as { import_id: string; saved_count: number; charges_paid?: number; transfers?: number };
    },
    onSuccess: () => {
      for (const key of ['bank-movements', 'recent-movements', 'bank-accounts', 'bank_accounts', 'bank-statement-imports', 'unidentified-payments', 'recurring-charge-instances', 'pending-payments', 'recurring-charges', 'statement-counterpart-movements']) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}

export async function openStatementFile(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(STATEMENT_BUCKET).createSignedUrl(path, 60);
  if (error || !data?.signedUrl) throw new Error('No se pudo abrir el archivo.');
  return data.signedUrl;
}
