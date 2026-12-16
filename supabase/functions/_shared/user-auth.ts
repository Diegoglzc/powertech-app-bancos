import { createClient } from 'npm:@supabase/supabase-js@2'

const ALLOWED_HEADERS = 'authorization, x-client-info, apikey, content-type'

function allowedOrigins(): string[] {
  return (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean)
}

/** CORS headers that echo the caller's origin only when ALLOWED_ORIGINS lists it. */
export function buildCorsHeaders(req: Request): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': ALLOWED_HEADERS,
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    Vary: 'Origin',
  }
  const origin = req.headers.get('Origin')
  if (origin && allowedOrigins().includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
  }
  return headers
}

function deny(status: number, error: string, corsHeaders: Record<string, string>): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

/**
 * Returns a Response to send back when the caller is not a signed-in account
 * that is approved or admin; returns null when the request may proceed.
 */
export async function requireApprovedUser(
  req: Request,
  corsHeaders: Record<string, string>,
): Promise<Response | null> {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return deny(401, 'No autorizado', corsHeaders)
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  )

  const { data, error } = await supabase.auth.getClaims(authHeader.slice('Bearer '.length))
  const userId = data?.claims?.sub
  // The publishable key is a valid JWT too, but it carries no user.
  if (error || !userId || data?.claims?.role !== 'authenticated') {
    return deny(401, 'No autorizado', corsHeaders)
  }

  const [approved, admin] = await Promise.all([
    supabase.rpc('is_approved_user', { _user_id: userId }),
    supabase.rpc('has_role', { _user_id: userId, _role: 'admin' }),
  ])
  if (approved.error && admin.error) {
    console.error('[user-auth] access check failed:', approved.error, admin.error)
    return deny(500, 'No se pudo verificar el acceso', corsHeaders)
  }
  if (approved.data !== true && admin.data !== true) {
    return deny(403, 'Tu cuenta no tiene acceso', corsHeaders)
  }

  return null
}
