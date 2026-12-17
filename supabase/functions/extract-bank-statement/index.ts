import { z } from 'npm:zod@3'
import { PDFDocument } from 'npm:pdf-lib@1.17.1'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'
import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  streamChatCompletion,
} from 'npm:@lovable.dev/ai-gateway@0.3.6'
import type {} from '../_shared/ai-gateway/models.d.ts'
import { buildCorsHeaders, getApprovedUser } from '../_shared/user-auth.ts'

const BUCKET = 'bank-statements'
const MAX_BYTES = 15 * 1024 * 1024
const MAX_PAGES = 40
// Small blocks read in parallel: each answer stays short, so a dense statement finishes in seconds.
const PAGES_PER_BLOCK = 2
const MAX_PARALLEL_BLOCKS = 6
const KEEP_ALIVE_MS = 5000

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const BodySchema = z.object({
  storagePath: z.string().min(1).max(300),
  accountId: z.string().uuid(),
  // Optional: read only the movements dated inside this range.
  dateFrom: isoDate.nullish(),
  dateTo: isoDate.nullish(),
}).refine((body) => !body.dateFrom === !body.dateTo && (!body.dateFrom || body.dateFrom <= body.dateTo!), {
  message: 'Rango de fechas no válido',
  path: ['dateFrom'],
})
type DateRange = { from: string; to: string }

const num = z.number().finite().nullable()
const StatementSchema = z.object({
  bank_name: z.string().nullable(),
  account_last4: z.string().nullable(),
  currency: z.enum(['MXN', 'USD', 'EUR']).nullable(),
  period_start: z.string().nullable(),
  period_end: z.string().nullable(),
  opening_balance: num,
  closing_balance: num,
  total_debits: num,
  total_credits: num,
  issue_date: z.string().nullable(),
  document_first_date: z.string().nullable(),
  document_last_date: z.string().nullable(),
  movements: z.array(
    z.object({
      date: z.string().nullable(),
      description: z.string().nullable(),
      reference: z.string().nullable(),
      debit: num,
      credit: num,
      printed_balance: num,
      page: z.number().int().nullable(),
    }),
  ),
})
type Statement = z.infer<typeof StatementSchema>

const nullable = (type: string) => ({ type: [type, 'null'] })
const RESPONSE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'bank_name', 'account_last4', 'currency', 'period_start', 'period_end',
    'opening_balance', 'closing_balance', 'total_debits', 'total_credits',
    'issue_date', 'document_first_date', 'document_last_date', 'movements',
  ],
  properties: {
    bank_name: nullable('string'),
    account_last4: nullable('string'),
    currency: { type: ['string', 'null'], enum: ['MXN', 'USD', 'EUR', null] },
    period_start: nullable('string'),
    period_end: nullable('string'),
    opening_balance: nullable('number'),
    closing_balance: nullable('number'),
    total_debits: nullable('number'),
    total_credits: nullable('number'),
    issue_date: nullable('string'),
    document_first_date: nullable('string'),
    document_last_date: nullable('string'),
    movements: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['date', 'description', 'reference', 'debit', 'credit', 'printed_balance', 'page'],
        properties: {
          date: nullable('string'),
          description: nullable('string'),
          reference: nullable('string'),
          debit: nullable('number'),
          credit: nullable('number'),
          printed_balance: nullable('number'),
          page: nullable('integer'),
        },
      },
    },
  },
}

const SYSTEM_PROMPT =
  'Eres un experto en extractos (estados de cuenta) de bancos mexicanos. Transcribes los movimientos con exactitud y respondes solo con el JSON pedido.'

const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const spokenDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} de ${MONTH_NAMES[m - 1]} de ${y} (impreso como ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')} o ${String(d).padStart(2, '0')}-${String(m).padStart(2, '0')})`
}

function buildPrompt(
  block: { index: number; total: number; firstPage: number; lastPage: number } | null,
  range: DateRange | null,
): string {
  const wanted = !range
    ? 'una entrada por cada movimiento impreso, en el mismo orden del documento, de TODAS las páginas'
    : range.from === range.to
      ? `SOLO los movimientos cuya fecha de operación sea el ${spokenDate(range.from)}, en el mismo orden del documento. NO devuelvas movimientos de otras fechas; si no hay ninguno de esa fecha, devuelve "movements" vacío`
      : `SOLO los movimientos cuya fecha de operación esté entre el ${spokenDate(range.from)} y el ${spokenDate(range.to)}, ambos incluidos, en el mismo orden del documento. NO devuelvas movimientos de otras fechas; si no hay ninguno en ese rango, devuelve "movements" vacío`

  const scope = block && block.total > 1
    ? `Este archivo es el bloque ${block.index + 1} de ${block.total} del extracto (páginas ${block.firstPage} a ${block.lastPage} del documento original). El campo "page" es el número de página DENTRO de este archivo, empezando en 1. Si los datos generales (periodo, saldos, totales) no aparecen en estas páginas, devuélvelos en null.`
    : 'El campo "page" es el número de página del documento, empezando en 1.'

  return `Analiza este extracto bancario de un banco mexicano (BBVA, Banamex, Banorte, Banregio, BanBajío, Monex, Santander, HSBC, Scotiabank u otro).

${scope}

Datos generales:
- bank_name: nombre del banco.
- account_last4: los últimos 4 dígitos del número de cuenta (solo dígitos).
- currency: "MXN", "USD" o "EUR".
- period_start y period_end: periodo del extracto en formato YYYY-MM-DD, solo si el extracto lo imprime; si no, null. No lo deduzcas de los movimientos.
- issue_date: fecha de emisión, de consulta o de corte impresa en el documento, en formato YYYY-MM-DD, o null si no aparece.
- document_first_date y document_last_date: la fecha del PRIMER y del ÚLTIMO movimiento impreso en estas páginas, tal como están impresas, aunque no devuelvas esos movimientos; null si estas páginas no tienen movimientos.
- IMPORTANTE: los bancos mexicanos escriben el DÍA primero. "01-12" o "01/12" es el 1 de diciembre, nunca el 12 de enero; "16/12/2026" es 2026-12-16.
- opening_balance: saldo anterior o inicial del periodo. closing_balance: saldo final o actual del periodo.
- total_debits y total_credits: total de cargos/retiros y total de abonos/depósitos, solo si el extracto los imprime; si no, null.

Movimientos (${wanted}):
- date: la fecha de operación copiada EXACTAMENTE como está impresa ("01-12", "05/DIC", "05 DIC", "16/12/2026"). No la conviertas a otro formato, no cambies el orden de día y mes y no le agregues año.
- description: el texto del movimiento tal como aparece. Si la descripción ocupa varias líneas, únelas en una sola con espacios.
- reference: folio, número de referencia, clave de rastreo o número de cheque, o null si no hay.
- debit: importe cuando es cargo, retiro o depósito en cheque devuelto. credit: importe cuando es abono o depósito. Una fila tiene solo uno de los dos; el otro va en null. Siempre positivos.
- printed_balance: el saldo impreso en esa fila, o null si la fila no lo muestra.
- Los montos usan coma para miles y punto decimal ("1,234.56" es 1234.56). Copia los importes exactos, sin redondear.

Reglas estrictas:
- NO incluyas encabezados, saldos promedio, subtotales, totales, resúmenes, leyendas ni el renglón de saldo anterior.
- NO inventes filas ni completes datos faltantes. Si un dato no es legible, devuélvelo en null; no lo adivines.
- Conserva el orden del documento${range ? '' : ' y devuelve todas las páginas'}.`
}

class ExtractionError extends Error {}

async function extractBlock(
  bytes: Uint8Array,
  mimeType: string,
  block: { index: number; total: number; firstPage: number; lastPage: number } | null,
  range: DateRange | null,
): Promise<Statement> {
  const dataUrl = `data:${mimeType};base64,${encodeBase64(bytes)}`
  const filePart = mimeType === 'application/pdf'
    ? { type: 'file' as const, file: { filename: 'extracto.pdf', file_data: dataUrl } }
    : { type: 'image_url' as const, image_url: { url: dataUrl } }

  const stream = await streamChatCompletion({
    model: 'google/gemini-3-flash-preview',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: [{ type: 'text', text: buildPrompt(block, range) }, filePart] },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'bank_statement', strict: true, schema: RESPONSE_SCHEMA },
    },
  })

  let content = ''
  let finishReason: string | null = null
  for await (const event of stream) {
    const choice = event.choices?.[0]
    if (typeof choice?.delta?.content === 'string') content += choice.delta.content
    if (choice?.finish_reason) finishReason = choice.finish_reason
  }

  if (finishReason === 'length') {
    throw new ExtractionError('El extracto es demasiado largo para leerse de una vez.')
  }

  let json: unknown
  try {
    json = JSON.parse(content)
  } catch {
    throw new ExtractionError('La lectura del extracto no devolvió datos válidos.')
  }
  const parsed = StatementSchema.safeParse(json)
  if (!parsed.success) {
    throw new ExtractionError('La lectura del extracto no devolvió datos válidos.')
  }
  return parsed.data
}

/** One more attempt when a block fails for a reason that can pass (bad output, upstream hiccup). */
async function extractBlockWithRetry(...args: Parameters<typeof extractBlock>): Promise<Statement> {
  try {
    return await extractBlock(...args)
  } catch (error) {
    if (error instanceof RateLimitError || error instanceof PaymentRequiredError) throw error
    if (!(error instanceof ExtractionError) && !(error instanceof GatewayError)) throw error
    console.warn('[extract-bank-statement] block retry')
    return await extractBlock(...args)
  }
}

/** Run `task` over `items` with at most `limit` running at once, keeping the order. */
async function mapPool<T, R>(items: T[], limit: number, task: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await task(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

/** Split a PDF into blocks of PAGES_PER_BLOCK pages; a short PDF stays whole. */
async function splitPdf(bytes: Uint8Array): Promise<{ pageCount: number; blocks: { bytes: Uint8Array; firstPage: number; lastPage: number }[] }> {
  const source = await PDFDocument.load(bytes, { ignoreEncryption: true })
  const pageCount = source.getPageCount()
  if (pageCount <= PAGES_PER_BLOCK) {
    return { pageCount, blocks: [{ bytes, firstPage: 1, lastPage: pageCount }] }
  }
  const blocks: { bytes: Uint8Array; firstPage: number; lastPage: number }[] = []
  for (let start = 0; start < pageCount && start < MAX_PAGES; start += PAGES_PER_BLOCK) {
    const end = Math.min(start + PAGES_PER_BLOCK, pageCount)
    const part = await PDFDocument.create()
    const pages = await part.copyPages(source, Array.from({ length: end - start }, (_, i) => start + i))
    pages.forEach((page) => part.addPage(page))
    blocks.push({ bytes: await part.save(), firstPage: start + 1, lastPage: end })
  }
  return { pageCount, blocks }
}

type Movement = Statement['movements'][number]

/** Join the blocks in order. Blocks hold disjoint pages, so every row is kept. */
function mergeBlocks(parts: { statement: Statement; firstPage: number }[]) {
  const first = <K extends keyof Statement>(key: K) =>
    parts.map((p) => p.statement[key]).find((v) => v !== null && v !== undefined) ?? null
  const last = <K extends keyof Statement>(key: K) =>
    [...parts].reverse().map((p) => p.statement[key]).find((v) => v !== null && v !== undefined) ?? null

  const movements: Movement[] = []
  for (const part of parts) {
    for (const row of part.statement.movements) {
      movements.push({ ...row, page: row.page === null ? null : row.page + part.firstPage - 1 })
    }
  }

  return {
    bank_name: first('bank_name'),
    account_last4: first('account_last4'),
    currency: first('currency'),
    period_start: first('period_start'),
    period_end: first('period_end'),
    opening_balance: first('opening_balance'),
    closing_balance: parts.length > 1 && first('closing_balance') === null ? last('closing_balance') : first('closing_balance'),
    total_debits: first('total_debits'),
    total_credits: first('total_credits'),
    issue_date: first('issue_date'),
    // Document order: the first block opens the list and the last block closes it.
    document_first_date: first('document_first_date'),
    document_last_date: last('document_last_date'),
    movements: movements.map((row, i) => ({ row_index: i + 1, ...row })),
  }
}

Deno.serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req)
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json(405, { error: 'Método no permitido' })

  const caller = await getApprovedUser(req, corsHeaders)
  if (caller.denied) return caller.denied
  const { userId, supabase } = caller

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return json(400, { error: 'Solicitud no válida' })
  }
  const parsed = BodySchema.safeParse(body)
  if (!parsed.success) return json(400, { error: parsed.error.flatten().fieldErrors })
  const { storagePath, accountId } = parsed.data
  const range: DateRange | null = parsed.data.dateFrom && parsed.data.dateTo
    ? { from: parsed.data.dateFrom, to: parsed.data.dateTo }
    : null

  // The file must sit in the caller's own folder.
  const pathMatch = storagePath.match(/^([0-9a-f-]{36})\/[0-9a-f-]{36}\.(pdf|jpg|jpeg|png)$/i)
  if (!pathMatch || pathMatch[1] !== userId) return json(400, { error: 'Archivo no válido' })
  const extension = pathMatch[2].toLowerCase()
  const mimeType = extension === 'pdf' ? 'application/pdf' : extension === 'png' ? 'image/png' : 'image/jpeg'

  try {
    const { data: account, error: accountError } = await supabase
      .from('bank_accounts').select('id').eq('id', accountId).maybeSingle()
    if (accountError) throw accountError
    if (!account) return json(404, { error: 'La cuenta bancaria no existe' })

    // Downloaded with the caller's own token, so storage rules apply.
    const { data: file, error: downloadError } = await supabase.storage.from(BUCKET).download(storagePath)
    if (downloadError || !file) return json(404, { error: 'No se encontró el archivo del extracto' })
    if (file.size > MAX_BYTES) return json(413, { error: 'El archivo supera los 15 MB' })
    const bytes = new Uint8Array(await file.arrayBuffer())

    let blocks: { bytes: Uint8Array; firstPage: number; lastPage: number }[] = [{ bytes, firstPage: 1, lastPage: 1 }]
    let pageCount = 1
    if (mimeType === 'application/pdf') {
      try {
        const split = await splitPdf(bytes)
        pageCount = split.pageCount
        blocks = split.blocks
      } catch {
        return json(422, { error: 'No se pudo abrir el PDF. Verifica que no esté dañado o protegido con contraseña.', retryable: false })
      }
      if (pageCount > MAX_PAGES) return json(413, { error: `El extracto tiene ${pageCount} páginas; el máximo es ${MAX_PAGES}.` })
    }

    // Reading takes a while, so the answer is streamed: a blank every few seconds keeps
    // the connection open, and the JSON closes it. A failure travels in the body with its status.
    const read = async (): Promise<Record<string, unknown>> => {
      try {
        const statements = await mapPool(blocks, MAX_PARALLEL_BLOCKS, (block, index) =>
          extractBlockWithRetry(
            block.bytes,
            mimeType,
            mimeType === 'application/pdf'
              ? { index, total: blocks.length, firstPage: block.firstPage, lastPage: block.lastPage }
              : null,
            range,
          ))
        const result = mergeBlocks(statements.map((statement, i) => ({ statement, firstPage: blocks[i].firstPage })))
        console.log(`[extract-bank-statement] pages=${pageCount} blocks=${blocks.length} movements=${result.movements.length} filtered=${range ? 'yes' : 'no'}`)
        return { ...result, page_count: pageCount }
      } catch (error) {
        if (error instanceof RateLimitError) {
          return { status: 429, error: 'Límite de solicitudes alcanzado. Intenta de nuevo en unos minutos.' }
        }
        if (error instanceof PaymentRequiredError) {
          return { status: 402, error: 'Se requieren créditos. Contacta al administrador.' }
        }
        if (error instanceof ExtractionError) {
          console.error('[extract-bank-statement] unreadable model output')
          return { status: 422, error: `${error.message} Intenta de nuevo.`, retryable: true }
        }
        if (error instanceof GatewayError) {
          console.error('[extract-bank-statement] gateway error:', error.code, error.httpStatus, JSON.stringify(error.ids ?? {}))
          return { status: 502, error: 'No se pudo leer el extracto en este momento. Intenta de nuevo.', retryable: true }
        }
        console.error('[extract-bank-statement] error:', error instanceof Error ? error.name : 'unknown')
        return { status: 500, error: 'Ocurrió un error al leer el extracto. Intenta de nuevo.', retryable: true }
      }
    }

    const encoder = new TextEncoder()
    let beat: number | undefined
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const send = (text: string) => {
          try {
            controller.enqueue(encoder.encode(text))
          } catch {
            // The caller left; nothing to send.
          }
        }
        send(' ')
        beat = setInterval(() => send(' '), KEEP_ALIVE_MS)
        read().then((payload) => send(JSON.stringify(payload))).finally(() => {
          clearInterval(beat)
          try {
            controller.close()
          } catch {
            // Already closed by the caller.
          }
        })
      },
      cancel() {
        clearInterval(beat)
      },
    })
    return new Response(stream, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
      },
    })
  } catch (error) {
    console.error('[extract-bank-statement] error:', error instanceof Error ? error.name : 'unknown')
    return json(500, { error: 'Ocurrió un error al leer el extracto. Intenta de nuevo.', retryable: true })
  }
})
