import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { authenticateCronRequest } from '../_shared/cron-auth.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const DAYS_BEFORE_DELETION = 20;

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // Scheduled task: only the scheduler's secret may run it.
  const denied = authenticateCronRequest(req);
  if (denied) return denied;

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    // Use service role key for admin operations
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - DAYS_BEFORE_DELETION);
    const cutoffDateISO = cutoffDate.toISOString();

    console.log(`[cleanup-inactive-records] Starting cleanup. Cutoff date: ${cutoffDateISO}`);

    // Delete inactive contacts older than 20 days
    const { data: deletedContacts, error: contactsError } = await supabase
      .from('contacts')
      .delete()
      .eq('is_active', false)
      .lt('deactivated_at', cutoffDateISO)
      .select('id, name');

    if (contactsError) {
      console.error('[cleanup-inactive-records] Error deleting contacts:', contactsError);
      throw contactsError;
    }

    console.log(`[cleanup-inactive-records] Deleted ${deletedContacts?.length || 0} contacts:`, 
      deletedContacts?.map(c => c.name));

    // Delete inactive collaborators older than 20 days
    const { data: deletedCollaborators, error: collaboratorsError } = await supabase
      .from('collaborators')
      .delete()
      .eq('is_active', false)
      .lt('deactivated_at', cutoffDateISO)
      .select('id, name');

    if (collaboratorsError) {
      console.error('[cleanup-inactive-records] Error deleting collaborators:', collaboratorsError);
      throw collaboratorsError;
    }

    console.log(`[cleanup-inactive-records] Deleted ${deletedCollaborators?.length || 0} collaborators:`, 
      deletedCollaborators?.map(c => c.name));

    const result = {
      success: true,
      deletedContacts: deletedContacts?.length || 0,
      deletedCollaborators: deletedCollaborators?.length || 0,
      cutoffDate: cutoffDateISO,
      timestamp: new Date().toISOString(),
    };

    console.log('[cleanup-inactive-records] Cleanup completed:', result);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('[cleanup-inactive-records] Error:', errorMessage);
    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
