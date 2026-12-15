DO $$
DECLARE
  _pred constant text := '((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), ''admin''::public.app_role)))';
  _r record;
BEGIN
  FOR _r IN
    SELECT * FROM (VALUES
      ('invoices', 'Authenticated users can view invoices', 'SELECT', 'Approved users and admins can view invoices'),
      ('sales_budgets', 'Authenticated users can view sales budgets', 'SELECT', 'Approved users and admins can view sales budgets'),
      ('payroll_employees', 'Authenticated users can view payroll employees', 'SELECT', 'Approved users and admins can view payroll employees'),
      ('payroll_employees', 'Authenticated users can insert payroll employees', 'INSERT', 'Approved users and admins can insert payroll employees'),
      ('notifications', 'Authenticated users can create notifications', 'INSERT', 'Approved users and admins can create notifications'),
      ('recurring_charges', 'Authenticated users can view recurring charges', 'SELECT', 'Approved users and admins can view recurring charges'),
      ('adf_config', 'Authenticated users can view adf config', 'SELECT', 'Approved users and admins can view adf config'),
      ('collection_email_templates', 'Authenticated users can view email templates', 'SELECT', 'Approved users and admins can view email templates'),
      ('clients', 'Authenticated users can view clients', 'SELECT', 'Approved users and admins can view clients'),
      ('performance_periods', 'Authenticated users can view performance periods', 'SELECT', 'Approved users and admins can view performance periods'),
      ('contacts', 'Authenticated users can view contacts', 'SELECT', 'Approved users and admins can view contacts'),
      ('bank_movements', 'Authenticated users can view movements', 'SELECT', 'Approved users and admins can view movements'),
      ('bank_movements', 'Authenticated users can insert movements', 'INSERT', 'Approved users and admins can insert movements'),
      ('collection_notifications', 'Authenticated users can create collection notifications', 'INSERT', 'Approved users and admins can create collection notifications'),
      ('invoice_documents', 'Authenticated users can view invoice documents', 'SELECT', 'Approved users and admins can view invoice documents'),
      ('invoice_documents', 'Authenticated users can insert invoice documents', 'INSERT', 'Approved users and admins can insert invoice documents'),
      ('recurring_charge_instances', 'Authenticated users can view charge instances', 'SELECT', 'Approved users and admins can view charge instances'),
      ('cash_flow_entries', 'Authenticated users can view cash flow', 'SELECT', 'Approved users and admins can view cash flow'),
      ('performance_sales', 'Authenticated users can view performance sales', 'SELECT', 'Approved users and admins can view performance sales'),
      ('client_contacts', 'Authenticated users can view client contacts', 'SELECT', 'Approved users and admins can view client contacts'),
      ('collection_notification_settings', 'Authenticated users can view notification settings', 'SELECT', 'Approved users and admins can view notification settings'),
      ('bank_accounts', 'Authenticated users can view accounts', 'SELECT', 'Approved users and admins can view accounts'),
      ('performance_expenses', 'Authenticated users can view performance expenses', 'SELECT', 'Approved users and admins can view performance expenses'),
      ('performance_costs', 'Authenticated users can view performance costs', 'SELECT', 'Approved users and admins can view performance costs'),
      ('report_history', 'Authenticated users can view report history', 'SELECT', 'Approved users and admins can view report history'),
      ('report_history', 'Authenticated users can insert report history', 'INSERT', 'Approved users and admins can insert report history'),
      ('report_history', 'Authenticated users can update report history', 'UPDATE', 'Approved users and admins can update report history'),
      ('collaborators', 'Authenticated users can view collaborators', 'SELECT', 'Approved users and admins can view collaborators'),
      ('collaborators', 'Authenticated users can insert collaborators', 'INSERT', 'Approved users and admins can insert collaborators')
    ) AS t(tbl, old_name, cmd, new_name)
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', _r.old_name, _r.tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', _r.new_name, _r.tbl);
    IF _r.cmd = 'SELECT' THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (%s)', _r.new_name, _r.tbl, _pred);
    ELSIF _r.cmd = 'INSERT' THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (%s)', _r.new_name, _r.tbl, _pred);
    ELSE
      EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s)', _r.new_name, _r.tbl, _pred, _pred);
    END IF;
  END LOOP;
END $$;

-- Company logo: only admins may upload, replace or delete it.
DROP POLICY IF EXISTS "Admins can upload logos" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update logos" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete logos" ON storage.objects;

CREATE POLICY "Admins can upload logos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'company-logos' AND (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Admins can update logos" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'company-logos' AND (select public.has_role((select auth.uid()), 'admin'::public.app_role)))
  WITH CHECK (bucket_id = 'company-logos' AND (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Admins can delete logos" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'company-logos' AND (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

-- Report PDFs and invoice files: approved accounts and admins only.
DROP POLICY IF EXISTS "Authenticated users can view report PDFs" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload report PDFs" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload invoice documents" ON storage.objects;

CREATE POLICY "Approved users and admins can view report PDFs" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'report-pdfs' AND ((select public.is_approved_user((select auth.uid()))) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))));

CREATE POLICY "Approved users and admins can upload report PDFs" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'report-pdfs' AND ((select public.is_approved_user((select auth.uid()))) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))));

CREATE POLICY "Approved users and admins can upload invoice documents" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'invoice-documents' AND ((select public.is_approved_user((select auth.uid()))) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))));