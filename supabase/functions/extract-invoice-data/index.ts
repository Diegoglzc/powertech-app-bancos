import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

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

    // Extract UUID from XML first for validation
    const uuidMatch = xmlContent.match(/<[^:]*:?TimbreFiscalDigital[^>]*UUID="([^"]*)"/i);
    const xmlUuid = uuidMatch ? uuidMatch[1].trim().toUpperCase() : null;

    // Extract invoice number from XML
    const folioMatch = xmlContent.match(/Folio="([^"]*)"/i);
    const serieMatch = xmlContent.match(/Serie="([^"]*)"/i);
    const xmlInvoiceNumber = serieMatch && folioMatch 
      ? `${serieMatch[1]}${folioMatch[1]}` 
      : folioMatch ? folioMatch[1] : null;

    // Extract TOTAL amount from XML (not subtotal)
    // NOTE: Use \bTotal to avoid matching SubTotal="..."
    const totalMatch = xmlContent.match(/\bTotal="([^"]*)"/i);
    const xmlAmount = totalMatch ? parseFloat(totalMatch[1]) : null;

    // Extract currency from XML
    const currencyMatch = xmlContent.match(/Moneda="([^"]*)"/i);
    const xmlCurrency = currencyMatch ? currencyMatch[1].toUpperCase() : "MXN";

    // Extract issue date from XML
    const fechaMatch = xmlContent.match(/Fecha="([^"]*)"/i);
    const xmlIssueDate = fechaMatch ? fechaMatch[1].split("T")[0] : null;

    // Extract client name from XML (Receptor)
    const receptorMatch = xmlContent.match(/<[^:]*:?Receptor[^>]*Nombre="([^"]*)"/i);
    const clientName = receptorMatch ? receptorMatch[1].trim() : null;

    // Extract CondicionesDePago from XML (may contain due date info)
    const condicionesPagoMatch = xmlContent.match(/CondicionesDePago="([^"]*)"/i);
    const condicionesPago = condicionesPagoMatch ? condicionesPagoMatch[1] : null;

    const extractPurchaseOrderFromXml = (xml: string): string | null => {
      const attr = xml.match(/\b(?:OrdenCompra|PurchaseOrder|BuyerOrder|BuyerOrderReference|OrderReference|Referencia)="([^"]{4,80})"/i);
      if (attr?.[1]) {
        const v = String(attr[1]).trim();
        // Prefer long digit-ish values
        const digits = v.match(/\d{6,20}/)?.[0];
        return digits || v;
      }

      const patterns = [
        /(?:Orden\s*de\s*Compra|Orden\s*Compra|O\.?\s*C\.?|Purchase\s*Order|PO|Referencia|Ref\.?)[^\d]{0,30}(\d{6,20})/i,
        /\b(\d{8,20})\b(?=[^\n]{0,60}(?:Orden\s*de\s*Compra|O\.?\s*C\.?|Purchase\s*Order|PO|Referencia|Ref\.?))/i,
      ];
      for (const p of patterns) {
        const m = xml.match(p);
        if (m?.[1]) return m[1];
      }
      return null;
    };

    const extractPurchaseOrderFromPdf = (pdfB64: string): string | null => {
      try {
        const bytes = Uint8Array.from(atob(pdfB64), (c) => c.charCodeAt(0));
        // Latin1 keeps byte values 0-255 without throwing on invalid UTF-8
        const text = new TextDecoder("latin1").decode(bytes);

        // Look for long digit sequences near keywords (Referencia/OC/PO)
        const keywordRegex = /(referencia|orden\s*de\s*compra|orden\s*compra|\boc\b|purchase\s*order|\bpo\b)/i;

        // First pass: digits near keywords in a small window
        const digitIter = text.matchAll(/\b\d{8,20}\b/g);
        for (const m of digitIter) {
          const start = Math.max(0, m.index! - 120);
          const end = Math.min(text.length, m.index! + m[0].length + 120);
          const window = text.slice(start, end);
          if (keywordRegex.test(window)) return m[0];
        }

        // Second pass: common label patterns
        const labeled = text.match(/(?:Referencia|Orden\s*de\s*Compra|OC|PO|Purchase\s*Order)\s*[:#-]?\s*(\d{8,20})/i);
        if (labeled?.[1]) return labeled[1];

        return null;
      } catch {
        return null;
      }
    };

    const xmlPurchaseOrder = extractPurchaseOrderFromXml(xmlContent);
    const pdfPurchaseOrder = extractPurchaseOrderFromPdf(pdfBase64);

    // Use AI to extract additional data from PDF (including purchase order and due date)
    const prompt = `Analiza el siguiente contenido de una factura mexicana (CFDI) en formato PDF codificado en base64.

Extrae la siguiente información:
1. Número de factura (serie + folio, ej: "A1234" o "FAC-001")
2. UUID/Folio Fiscal (formato: XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX)
3. Fecha de emisión (formato: YYYY-MM-DD)
4. Fecha de vencimiento / Fecha límite de pago (formato: YYYY-MM-DD) - Busca específicamente en campos como "Fecha límite", "Fecha de vencimiento", "Vencimiento", "Due date", o en las condiciones de pago
5. Monto TOTAL (el monto final CON impuestos incluidos, NO el subtotal)
6. Moneda (MXN, USD, EUR)
7. Nombre del cliente/receptor
8. Orden de Compra / Número de referencia / Purchase Order - Busca en campos como "Referencia", "OC", "Orden de Compra", "PO", "Purchase Order", "No. de Orden". En algunas facturas, este dato viene bajo la columna "Referencia".

IMPORTANTE: 
- Para el monto, SIEMPRE usa el TOTAL final (con IVA incluido), NO el subtotal
- Para la fecha de vencimiento, busca campos específicos de fecha límite de pago, NO la fecha de emisión

El PDF está codificado en base64. Analiza el contenido y extrae los datos.

Responde ÚNICAMENTE con un objeto JSON válido con esta estructura:
{
  "invoice_number": "string o null",
  "uuid": "string o null",
  "issue_date": "YYYY-MM-DD o null",
  "due_date": "YYYY-MM-DD o null",
  "amount": number o null,
  "currency": "MXN" | "USD" | "EUR",
  "client_name": "string o null",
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
          { role: "system", content: "Eres un experto en extracción de datos de facturas mexicanas CFDI. Extrae datos precisos y responde solo con JSON válido. Para el monto siempre usa el TOTAL (con impuestos), nunca el subtotal." },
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
      
      // Fallback to XML data only
      return new Response(
        JSON.stringify({
          invoice_number: xmlInvoiceNumber,
          uuid: xmlUuid,
          issue_date: xmlIssueDate,
          due_date: null,
          amount: xmlAmount,
          currency: xmlCurrency,
          client_name: clientName,
          purchase_order: null,
          source: "xml_only"
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const aiResponse = await response.json();
    const content = aiResponse.choices?.[0]?.message?.content || "";

    // Parse AI response
    let extractedData: any = {};
    try {
      // Try to extract JSON from response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        extractedData = JSON.parse(jsonMatch[0]);
      }
    } catch (parseError) {
      console.error("Error parsing AI response:", parseError);
    }

    // Merge AI data with XML data (XML takes precedence for certain fields like UUID and Total)
    const finalData = {
      invoice_number: extractedData.invoice_number || xmlInvoiceNumber,
      uuid: xmlUuid || extractedData.uuid, // XML UUID is authoritative
      issue_date: xmlIssueDate || extractedData.issue_date,
      due_date: extractedData.due_date || null, // AI extraction for due date
      amount: xmlAmount || extractedData.amount, // XML Total is authoritative
      currency: xmlCurrency || extractedData.currency || "MXN",
      client_name: clientName || extractedData.client_name,
      purchase_order: xmlPurchaseOrder || extractedData.purchase_order || pdfPurchaseOrder || null,
    };

    // Validate UUID consistency between PDF extraction and XML
    if (extractedData.uuid && xmlUuid && 
        extractedData.uuid.toUpperCase() !== xmlUuid.toUpperCase()) {
      console.warn("UUID mismatch between PDF and XML, using XML UUID");
    }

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
