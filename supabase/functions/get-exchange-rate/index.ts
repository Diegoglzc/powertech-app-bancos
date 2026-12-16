import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.2'
import { buildCorsHeaders, requireApprovedUser } from '../_shared/user-auth.ts';


interface ExchangeRateResponse {
  rate: number;
  date: string;
  source: string;
}

Deno.serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req);

  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const denied = await requireApprovedUser(req, corsHeaders);
  if (denied) return denied;

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get yesterday's date (the exchange rate we need)
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    // Skip weekends - if yesterday was Sunday, use Friday's rate
    // if yesterday was Saturday, use Friday's rate
    const dayOfWeek = yesterday.getDay();
    if (dayOfWeek === 0) { // Sunday
      yesterday.setDate(yesterday.getDate() - 2); // Go to Friday
    } else if (dayOfWeek === 6) { // Saturday
      yesterday.setDate(yesterday.getDate() - 1); // Go to Friday
    }
    
    const targetDate = yesterday.toISOString().split('T')[0];
    
    console.log(`Looking for exchange rate for date: ${targetDate}`);

    // First check if we already have this rate in the database
    const { data: existingRate, error: fetchError } = await supabase
      .from('exchange_rates')
      .select('*')
      .eq('rate_date', targetDate)
      .maybeSingle();

    if (fetchError) {
      console.error('Error fetching existing rate:', fetchError);
      throw fetchError;
    }

    if (existingRate) {
      console.log('Found existing rate in database:', existingRate);
      return new Response(
        JSON.stringify({
          rate: existingRate.usd_to_mxn,
          date: existingRate.rate_date,
          source: existingRate.source,
        } as ExchangeRateResponse),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // If not in database, fetch from DOF
    console.log('Rate not found, fetching from DOF...');
    
    // DOF API endpoint for exchange rates
    // We'll scrape the indicadores page or use Banxico API as fallback
    let exchangeRate: number | null = null;

    // Try Banxico API first (more reliable)
    try {
      const banxicoUrl = `https://www.banxico.org.mx/SieAPIRest/service/v1/series/SF43718/datos/${targetDate}/${targetDate}`;
      console.log('Fetching from Banxico:', banxicoUrl);
      
      const banxicoResponse = await fetch(banxicoUrl, {
        headers: {
          'Bmx-Token': 'tu-token-aqui', // Banxico requires a token
        }
      });
      
      if (banxicoResponse.ok) {
        const banxicoData = await banxicoResponse.json();
        if (banxicoData?.bmx?.series?.[0]?.datos?.[0]?.dato) {
          exchangeRate = parseFloat(banxicoData.bmx.series[0].datos[0].dato);
          console.log('Got rate from Banxico:', exchangeRate);
        }
      }
    } catch (banxicoError) {
      console.log('Banxico API not available, trying alternative...');
    }

    // Fallback: Try to get from a public exchange rate API
    if (!exchangeRate) {
      try {
        // Using exchangerate-api as fallback
        const fallbackUrl = `https://api.exchangerate-api.com/v4/latest/USD`;
        console.log('Fetching from fallback API...');
        
        const fallbackResponse = await fetch(fallbackUrl);
        if (fallbackResponse.ok) {
          const fallbackData = await fallbackResponse.json();
          if (fallbackData?.rates?.MXN) {
            exchangeRate = fallbackData.rates.MXN;
            console.log('Got rate from fallback API:', exchangeRate);
          }
        }
      } catch (fallbackError) {
        console.error('Fallback API error:', fallbackError);
      }
    }

    // If we still don't have a rate, try to get the most recent one from DB
    if (!exchangeRate) {
      const { data: latestRate } = await supabase
        .from('exchange_rates')
        .select('*')
        .order('rate_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestRate) {
        console.log('Using most recent rate from DB:', latestRate);
        return new Response(
          JSON.stringify({
            rate: latestRate.usd_to_mxn,
            date: latestRate.rate_date,
            source: `${latestRate.source} (cached)`,
          } as ExchangeRateResponse),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Last resort: use a default rate
      exchangeRate = 17.5; // Default fallback rate
      console.log('Using default rate:', exchangeRate);
    }

    // Save the rate to database
    const { error: insertError } = await supabase
      .from('exchange_rates')
      .insert({
        rate_date: targetDate,
        usd_to_mxn: exchangeRate,
        source: 'API',
      });

    if (insertError) {
      console.error('Error saving rate to database:', insertError);
      // Don't throw, still return the rate
    } else {
      console.log('Saved new rate to database');
    }

    return new Response(
      JSON.stringify({
        rate: exchangeRate,
        date: targetDate,
        source: 'API',
      } as ExchangeRateResponse),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in get-exchange-rate function:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
