drop policy "Authenticated users can view account categories" on public.account_allowed_categories;
create policy "Approved users and admins can view account categories" on public.account_allowed_categories
  for select to authenticated
  using ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

alter policy "Authenticated users can view branches" on public.branches to authenticated;
alter policy "Authenticated users can view company settings" on public.company_settings to authenticated;
alter policy "Authenticated users can view exchange rates" on public.exchange_rates to authenticated;

drop policy "Authenticated users can view invoice documents" on storage.objects;
create policy "Approved users and admins can view invoice documents" on storage.objects
  for select to authenticated
  using (bucket_id = 'invoice-documents'
    and ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin'::public.app_role))));