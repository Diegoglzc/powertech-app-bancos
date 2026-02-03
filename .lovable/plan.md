
# Plan: Integración con Odoo - Importación de Facturas

## Resumen Ejecutivo

Implementaremos una integración unidireccional (solo lectura) con Odoo para importar automáticamente las facturas emitidas. Esta fase inicial se enfoca exclusivamente en **traer datos de Odoo hacia la app** sin modificar nada en el ERP.

## Arquitectura de la Integración

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                              FLUJO DE DATOS                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   ┌──────────────┐         ┌────────────────────┐       ┌────────────────┐  │
│   │              │ JSON-RPC│                    │ Insert│                │  │
│   │    ODOO      │────────▶│   Edge Function    │──────▶│   Supabase     │  │
│   │    ERP       │         │  (odoo-sync-       │       │   (invoices,   │  │
│   │              │◀────────│   invoices)        │       │   clients)     │  │
│   └──────────────┘  Read   └────────────────────┘       └────────────────┘  │
│                     Only            │                           │           │
│                                     ▼                           ▼           │
│                           ┌─────────────────┐          ┌────────────────┐   │
│                           │ Log de Sync     │          │   App React    │   │
│                           │ (auditoría)     │          │   (Cobranza)   │   │
│                           └─────────────────┘          └────────────────┘   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Datos a Importar

Basándonos en la estructura actual de facturas (`invoices`), necesitamos obtener de Odoo:

| Campo App | Modelo Odoo | Campo Odoo | Notas |
|-----------|-------------|------------|-------|
| invoice_number | account.move | name | Serie + Folio |
| uuid_sat | account.move | l10n_mx_edi_cfdi_uuid | UUID del timbrado |
| amount | account.move | amount_total | Total de la factura |
| currency | account.move | currency_id | MXN/USD |
| issue_date | account.move | invoice_date | Fecha de emisión |
| due_date | account.move | invoice_date_due | Fecha de vencimiento |
| purchase_order | account.move | ref o campo personalizado | Orden de compra |
| client_name | res.partner | name | Para mapeo con clients |
| client_rfc | res.partner | vat | RFC del cliente |
| seller_name | res.users | name | Vendedor asignado |
| branch_name | Campo personalizado | - | Depende de tu config |

## Fases de Implementación

### Fase 1: Configuración de Conexión

**Base de datos:**
- Crear tabla `odoo_integration_config` para almacenar credenciales de conexión
- Crear tabla `odoo_sync_log` para auditoría de sincronizaciones

**UI (solo Admin):**
- Agregar sección "Integración Odoo" en la página de Configuración
- Formulario para ingresar: URL, Base de datos, Usuario, API Key/Password
- Botón "Probar Conexión" para validar credenciales sin sincronizar

### Fase 2: Edge Function de Conexión

**Nueva edge function: `odoo-test-connection`**
- Autentica con Odoo usando JSON-RPC (`/jsonrpc`)
- Endpoint: `xmlrpc/2/common` → `authenticate`
- Solo valida que las credenciales funcionan
- Retorna: éxito/error con detalles

### Fase 3: Edge Function de Sincronización

**Nueva edge function: `odoo-sync-invoices`**
- Consulta facturas de Odoo usando JSON-RPC
- Modelo: `account.move` con filtro `move_type = 'out_invoice'`
- Campos a obtener: name, l10n_mx_edi_cfdi_uuid, amount_total, currency_id, invoice_date, invoice_date_due, partner_id, invoice_user_id, ref
- Mapeo automático de clientes usando RFC y nombre (reutilizando `findMatchingClient`)
- Mapeo de vendedores usando `findMatchingSeller`
- Detección de duplicados por UUID SAT
- Inserción de facturas nuevas

### Fase 4: UI de Sincronización

**Página de Configuración ampliada:**
- Botón "Sincronizar Ahora" para ejecución manual
- Vista previa de facturas encontradas antes de importar
- Log de última sincronización con estadísticas
- Filtro por rango de fechas para sincronización

### Fase 5 (Futura): Sincronización Programada

- Cron job opcional para sincronización automática (diaria/cada X horas)
- Notificaciones de sincronización exitosa/fallida

---

## Detalles Técnicos

### 1. Migración de Base de Datos

```sql
-- Configuración de conexión Odoo
CREATE TABLE public.odoo_integration_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  odoo_url text NOT NULL,
  odoo_database text NOT NULL,
  odoo_username text NOT NULL,
  odoo_api_key text NOT NULL, -- Encriptado o en secrets
  is_active boolean DEFAULT true,
  last_sync_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Log de sincronizaciones
CREATE TABLE public.odoo_sync_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sync_type text NOT NULL, -- 'invoices', 'clients', 'products'
  status text NOT NULL, -- 'success', 'partial', 'error'
  records_found int DEFAULT 0,
  records_created int DEFAULT 0,
  records_updated int DEFAULT 0,
  records_skipped int DEFAULT 0,
  error_message text,
  details jsonb,
  started_at timestamptz NOT NULL,
  completed_at timestamptz,
  created_at timestamptz DEFAULT now()
);
```

### 2. Edge Function: Estructura JSON-RPC

La comunicación con Odoo usa JSON-RPC 2.0:

```text
POST /jsonrpc HTTP/1.1
Content-Type: application/json

{
  "jsonrpc": "2.0",
  "method": "call",
  "params": {
    "service": "object",
    "method": "execute_kw",
    "args": [
      "database_name",
      user_id,
      "api_key",
      "account.move",
      "search_read",
      [[["move_type", "=", "out_invoice"]]],
      {"fields": ["name", "amount_total", ...], "limit": 100}
    ]
  },
  "id": 1
}
```

### 3. Flujo de Sincronización

1. **Autenticación**: Obtener `uid` de Odoo
2. **Consulta**: Buscar facturas con filtros (fecha, estado)
3. **Mapeo**: Para cada factura:
   - Buscar cliente en DB por RFC o nombre
   - Buscar vendedor en DB por nombre
   - Buscar sucursal (si aplica)
4. **Vista Previa**: Mostrar al usuario las facturas encontradas con mapeos
5. **Confirmación**: Usuario aprueba la importación
6. **Inserción**: Insertar solo las nuevas (evitar duplicados por UUID)
7. **Registro**: Guardar log de sincronización

### 4. Archivos a Crear/Modificar

**Nuevos archivos:**
- `supabase/functions/odoo-test-connection/index.ts`
- `supabase/functions/odoo-sync-invoices/index.ts`
- `src/hooks/useOdooIntegration.ts`
- `src/components/cobranza/OdooSyncDialog.tsx`
- `src/components/cobranza/OdooSyncPreview.tsx`

**Archivos a modificar:**
- `src/pages/cobranza/Configuracion.tsx` - Agregar sección de Odoo
- `src/utils/importMatching.ts` - Agregar función para mapeo de RFC

---

## Requisitos del Usuario

Para configurar la integración necesitarás proporcionar:

1. **URL de Odoo**: La dirección de tu instancia (ej: `https://miempresa.odoo.com`)
2. **Nombre de Base de Datos**: El nombre de tu BD en Odoo
3. **Usuario**: Tu usuario de Odoo
4. **API Key**: Se genera en Odoo: Perfil → Preferencias → Seguridad → Claves API

---

## Medidas de Seguridad

1. **Solo Lectura**: Esta fase NO escribe en Odoo, solo consulta
2. **Credenciales Seguras**: API Key almacenada en Supabase Secrets
3. **Vista Previa Obligatoria**: Siempre se muestra preview antes de importar
4. **Auditoría Completa**: Cada sincronización queda registrada
5. **Duplicados Protegidos**: UUID SAT evita duplicar facturas

---

## Siguiente Paso

Al aprobar este plan, procederé a:
1. Crear la migración de base de datos
2. Implementar la edge function de prueba de conexión
3. Agregar la sección de configuración en la UI
4. Implementar la sincronización completa

La sincronización de pagos (escritura hacia Odoo) se implementará en una fase posterior, una vez que confirmemos que la importación funciona correctamente.
