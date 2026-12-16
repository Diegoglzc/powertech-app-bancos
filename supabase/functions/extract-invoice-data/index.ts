import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { buildCorsHeaders, requireApprovedUser } from '../_shared/user-auth.ts';


// Format invoice number with zero-padded folio (minimum 4 digits)
function formatInvoiceNumber(serie: string | null, folio: string | null): string | null {
  if (!folio) return null;
  const paddedFolio = folio.padStart(4, '0');
  return serie ? `${serie}${paddedFolio}` : paddedFolio;
}

serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const denied = await requireApprovedUser(req, corsHeaders);
  if (denied) return denied;

  try {
    const { pdfBase64, xmlContent, pdfFileName, xmlFileName } = await req.json();

    if (!pdfBase64 || !xmlContent) {
      return new Response(
        JSON.stringify({ error: "Se requieren tanto el PDF como el XML" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    // ============ EXTRACT DATA FROM XML ============
    // UUID from XML (authoritative source)
    const uuidMatch = xmlContent.match(/<[^:]*:?TimbreFiscalDigital[^>]*UUID="([^"]*)"/i);
    const xmlUuid = uuidMatch ? uuidMatch[1].trim().toUpperCase() : null;

    // Invoice number from XML: Serie + Folio (zero-padded to 4 digits minimum)
    const folioMatch = xmlContent.match(/Folio="([^"]*)"/i);
    const serieMatch = xmlContent.match(/Serie="([^"]*)"/i);
    const xmlInvoiceNumber = formatInvoiceNumber(
      serieMatch ? serieMatch[1] : null,
      folioMatch ? folioMatch[1] : null
    );

    // Total amount from XML (NOT subtotal - use word boundary)
    const totalMatch = xmlContent.match(/\bTotal="([^"]*)"/i);
    const xmlAmount = totalMatch ? parseFloat(totalMatch[1]) : null;

    // Currency from XML
    const currencyMatch = xmlContent.match(/Moneda="([^"]*)"/i);
    const xmlCurrency = currencyMatch ? currencyMatch[1].toUpperCase() : "MXN";

    // Client name from XML (Receptor) - for auto-matching
    const receptorMatch = xmlContent.match(/<[^:]*:?Receptor[^>]*Nombre="([^"]*)"/i);
    const clientName = receptorMatch ? receptorMatch[1].trim() : null;

    // ============ EXTRACT DATA FROM PDF VIA AI ============
    // The AI will extract: purchase_order, issue_date, due_date, and UUID for validation
    const prompt = `Analiza esta factura mexicana (CFDI) en formato PDF.

Extrae ÚNICAMENTE la siguiente información del PDF:

1. Fecha de emisión (formato: YYYY-MM-DD) - busca "Fecha de factura" o "Fecha de Emisión"
2. Fecha de vencimiento (formato: YYYY-MM-DD) - busca específicamente "Fecha límite" en la tabla de encabezados
3. Folio Fiscal / UUID - busca el texto "Folio Fiscal:" en la sección "Información Extra" cerca del final del documento. El UUID tiene formato: XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX

4. ORDEN DE COMPRA - REGLAS MUY IMPORTANTES:
   - La factura tiene una tabla con columnas como: "Fecha de factura", "Fecha límite", "Fecha de entrega", "Origen", "Código de cliente", "Uso", "Forma de Pago", "Método de Pago"
   - SOLO si existe una columna llamada "Referencia" en esa fila de encabezados, entonces hay Orden de Compra
   - Si existe "Referencia", el número de OC es el valor que está DEBAJO de esa columna (ej: "4547253751")
   - Si NO existe la columna "Referencia" en los encabezados, entonces purchase_order debe ser null
   - NO confundas "Referencia" con otros campos como "Código de cliente", "Origen", etc.

IMPORTANTE: 
- Para la fecha de vencimiento, usa "Fecha límite", NO la fecha de emisión
- Para purchase_order, SOLO devuelve un valor si existe la columna "Referencia"
- El UUID/Folio Fiscal lo usaremos para validar que el PDF corresponda al XML

Responde ÚNICAMENTE con JSON válido:
{
  "issue_date": "YYYY-MM-DD o null",
  "due_date": "YYYY-MM-DD o null",
  "uuid": "string o null",
  "purchase_order": "string o null"
}

No incluyas explicaciones, solo el JSON.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "Eres un experto en extracción de datos de facturas mexicanas CFDI. Extrae datos precisos y responde solo con JSON válido." },
          { 
            role: "user", 
            content: [
              { type: "text", text: prompt },
              { 
                type: "image_url", 
                image_url: { 
                  url: `data:application/pdf;base64,${pdfBase64}` 
                } 
              }
            ]
          }
        ],
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Límite de solicitudes alcanzado. Intenta de nuevo en unos minutos." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "Se requieren créditos. Contacta al administrador." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      
      // Fallback to XML data only (no PDF validation possible)
      return new Response(
        JSON.stringify({
          invoice_number: xmlInvoiceNumber,
          uuid: xmlUuid,
          issue_date: null,
          due_date: null,
          amount: xmlAmount,
          currency: xmlCurrency,
          client_name: clientName,
          purchase_order: "NA",
          source: "xml_only",
          validation_skipped: true
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const aiResponse = await response.json();
    const content = aiResponse.choices?.[0]?.message?.content || "";

    // Parse AI response for PDF data
    let pdfData: any = {};
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        pdfData = JSON.parse(jsonMatch[0]);
      }
    } catch (parseError) {
      console.error("Error parsing AI response:", parseError);
    }

    // ============ VALIDATE UUID MATCH ============
    const pdfUuid = pdfData.uuid ? pdfData.uuid.trim().toUpperCase() : null;
    
    if (xmlUuid && pdfUuid && xmlUuid !== pdfUuid) {
      // UUID mismatch - PDF and XML are from different invoices.
      // IMPORTANT: return 200 so the client can treat this as a validation result
      // (some clients/frameworks surface non-2xx as a fatal error/blank screen).
      return new Response(
        JSON.stringify({
          error: "uuid_mismatch",
          message: "El PDF y el XML no corresponden a la misma factura. Los folios fiscales (UUID) no coinciden.",
          xml_uuid: xmlUuid,
          pdf_uuid: pdfUuid,
          validation_error: true
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ============ BUILD FINAL RESPONSE ============
    // XML is authoritative for: invoice_number, uuid, amount, currency
    // PDF is authoritative for: issue_date, due_date, purchase_order
    const finalData = {
      // From XML (authoritative)
      invoice_number: xmlInvoiceNumber,
      uuid: xmlUuid,
      amount: xmlAmount,
      currency: xmlCurrency,
      client_name: clientName,
      // From PDF (via AI)
      issue_date: pdfData.issue_date || null,
      due_date: pdfData.due_date || null,
      purchase_order: pdfData.purchase_order || "NA",
    };

    return new Response(
      JSON.stringify(finalData),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error) {
    console.error("extract-invoice-data error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Error desconocido" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
