import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { authenticateCronRequest } from '../_shared/cron-auth.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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
    
    const now = new Date().toISOString();

    console.log(`[cleanup-expired-reports] Starting cleanup. Current time: ${now}`);

    // Get expired reports with their file paths
    const { data: expiredReports, error: fetchError } = await supabase
      .from('report_history')
      .select('id, file_path, name')
      .lt('expires_at', now);

    if (fetchError) {
      console.error('[cleanup-expired-reports] Error fetching expired reports:', fetchError);
      throw fetchError;
    }

    console.log(`[cleanup-expired-reports] Found ${expiredReports?.length || 0} expired reports`);

    // Delete files from storage for each expired report
    const filePaths = expiredReports
      ?.filter(r => r.file_path)
      .map(r => r.file_path) || [];

    if (filePaths.length > 0) {
      const { error: storageError } = await supabase.storage
        .from('report-pdfs')
        .remove(filePaths);

      if (storageError) {
        console.error('[cleanup-expired-reports] Error deleting files from storage:', storageError);
        // Continue with report deletion even if storage deletion fails
      } else {
        console.log(`[cleanup-expired-reports] Deleted ${filePaths.length} files from storage`);
      }
    }

    // Delete expired reports from database
    const { data: deletedReports, error: deleteError } = await supabase
      .from('report_history')
      .delete()
      .lt('expires_at', now)
      .select('id, name');

    if (deleteError) {
      console.error('[cleanup-expired-reports] Error deleting reports:', deleteError);
      throw deleteError;
    }

    console.log(`[cleanup-expired-reports] Deleted ${deletedReports?.length || 0} reports:`, 
      deletedReports?.map(r => r.name));

    const result = {
      success: true,
      deletedReports: deletedReports?.length || 0,
      deletedFiles: filePaths.length,
      timestamp: now,
    };

    console.log('[cleanup-expired-reports] Cleanup completed:', result);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('[cleanup-expired-reports] Error:', errorMessage);
    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
