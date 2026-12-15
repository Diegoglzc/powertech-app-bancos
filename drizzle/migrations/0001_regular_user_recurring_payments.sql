create policy "Approved users can update charge instances" on public.recurring_charge_instances
  for update to authenticated
  using ((select public.is_approved_user((select auth.uid()))))
  with check ((select public.is_approved_user((select auth.uid()))));