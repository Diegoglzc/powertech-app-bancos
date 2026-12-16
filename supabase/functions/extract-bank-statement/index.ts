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
const PAGES_PER_BLOCK = 8

const BodySchema = z.object({
  storagePath: z.string().min(1).max(300),
  accountId: z.string().uuid(),
})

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
    'opening_balance', 'closing_balance', 'total_debits', 'total_credits', 'movements',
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

function buildPrompt(block: { index: number; total: number; firstPage: number; lastPage: number } | null): string {
  const scope = block && block.total > 1
    ? `Este archivo es el bloque ${block.index + 1} de ${block.total} del extracto (páginas ${block.firstPage} a ${block.lastPage} del documento original). El campo "page" es el número de página DENTRO de este archivo, empezando en 1. Si los datos generales (periodo, saldos, totales) no aparecen en estas páginas, devuélvelos en null.`
    : 'El campo "page" es el número de página del documento, empezando en 1.'

  return `Analiza este extracto bancario de un banco mexicano (BBVA, Banamex, Banorte, Banregio, BanBajío, Monex, Santander, HSBC, Scotiabank u otro).

${scope}

Datos generales:
- bank_name: nombre del banco.
- account_last4: los últimos 4 dígitos del número de cuenta (solo dígitos).
- currency: "MXN", "USD" o "EUR".
- period_start y period_end: periodo del extracto en formato YYYY-MM-DD.
- opening_balance: saldo anterior o inicial del periodo. closing_balance: saldo final o actual del periodo.
- total_debits y total_credits: total de cargos/retiros y total de abonos/depósitos, solo si el extracto los imprime; si no, null.

Movimientos (una entrada por cada movimiento impreso, en el mismo orden del documento, de TODAS las páginas):
- date: fecha de operación en formato YYYY-MM-DD. Las fechas impresas como "05/DIC" o "05 DIC" toman el año del periodo del extracto. Cuidado con extractos que cruzan de diciembre a enero: diciembre pertenece al año inicial y enero al año siguiente.
- description: el texto del movimiento tal como aparece. Si la descripción ocupa varias líneas, únelas en una sola con espacios.
- reference: folio, número de referencia, clave de rastreo o número de cheque, o null si no hay.
- debit: importe cuando es cargo, retiro o depósito en cheque devuelto. credit: importe cuando es abono o depósito. Una fila tiene solo uno de los dos; el otro va en null. Siempre positivos.
- printed_balance: el saldo impreso en esa fila, o null si la fila no lo muestra.
- Los montos usan coma para miles y punto decimal ("1,234.56" es 1234.56). Copia los importes exactos, sin redondear.

Reglas estrictas:
- NO incluyas encabezados, saldos promedio, subtotales, totales, resúmenes, leyendas ni el renglón de saldo anterior.
- NO inventes filas ni completes datos faltantes. Si un dato no es legible, devuélvelo en null; no lo adivines.
- Conserva el orden del documento y devuelve todas las páginas.`
}

class ExtractionError extends Error {}

async function extractBlock(
  bytes: Uint8Array,
  mimeType: string,
  block: { index: number; total: number; firstPage: number; lastPage: number } | null,
): Promise<Statement> {
  const dataUrl = `data:${mimeType};base64,${encodeBase64(bytes)}`
  const filePart = mimeType === 'application/pdf'
    ? { type: 'file' as const, file: { filename: 'extracto.pdf', file_data: dataUrl } }
    : { type: 'image_url' as const, image_url: { url: dataUrl } }

  const stream = await streamChatCompletion({
    model: 'google/gemini-3-flash-preview',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: [{ type: 'text', text: buildPrompt(block) }, filePart] },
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
const sameRow = (a: Movement, b: Movement) =>
  a.date === b.date && a.debit === b.debit && a.credit === b.credit &&
  a.printed_balance === b.printed_balance &&
  (a.description ?? '').trim() === (b.description ?? '').trim()

/** Join the blocks in order; a row repeated across a page cut is kept once. */
function mergeBlocks(parts: { statement: Statement; firstPage: number }[]) {
  const first = <K extends keyof Statement>(key: K) =>
    parts.map((p) => p.statement[key]).find((v) => v !== null && v !== undefined) ?? null
  const last = <K extends keyof Statement>(key: K) =>
    [...parts].reverse().map((p) => p.statement[key]).find((v) => v !== null && v !== undefined) ?? null

  const movements: Movement[] = []
  for (const part of parts) {
    part.statement.movements.forEach((row, i) => {
      const shifted = { ...row, page: row.page === null ? null : row.page + part.firstPage - 1 }
      const previous = movements[movements.length - 1]
      if (i === 0 && previous && sameRow(previous, shifted)) return
      movements.push(shifted)
    })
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

    const statements = await Promise.all(
      blocks.map((block, index) =>
        extractBlock(
          block.bytes,
          mimeType,
          mimeType === 'application/pdf'
            ? { index, total: blocks.length, firstPage: block.firstPage, lastPage: block.lastPage }
            : null,
        )
      ),
    )

    const result = mergeBlocks(statements.map((statement, i) => ({ statement, firstPage: blocks[i].firstPage })))
    console.log(`[extract-bank-statement] pages=${pageCount} blocks=${blocks.length} movements=${result.movements.length}`)
    return json(200, { ...result, page_count: pageCount })
  } catch (error) {
    if (error instanceof RateLimitError) {
      return json(429, { error: 'Límite de solicitudes alcanzado. Intenta de nuevo en unos minutos.' })
    }
    if (error instanceof PaymentRequiredError) {
      return json(402, { error: 'Se requieren créditos. Contacta al administrador.' })
    }
    if (error instanceof ExtractionError) {
      console.error('[extract-bank-statement] unreadable model output')
      return json(422, { error: `${error.message} Intenta de nuevo.`, retryable: true })
    }
    if (error instanceof GatewayError) {
      console.error('[extract-bank-statement] gateway error:', error.code, error.httpStatus, JSON.stringify(error.ids ?? {}))
      return json(502, { error: 'No se pudo leer el extracto en este momento. Intenta de nuevo.', retryable: true })
    }
    console.error('[extract-bank-statement] error:', error instanceof Error ? error.name : 'unknown')
    return json(500, { error: 'Ocurrió un error al leer el extracto. Intenta de nuevo.', retryable: true })
  }
})
