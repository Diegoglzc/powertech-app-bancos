-- bank_movements
drop policy "Admins can manage all movements" on public.bank_movements;
drop policy "Approved users can update movements" on public.bank_movements;
drop policy "Approved users can delete movements" on public.bank_movements;
create policy "Approved users and admins can update movements" on public.bank_movements
  for update to authenticated
  using ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Approved users and admins can delete movements" on public.bank_movements
  for delete to authenticated
  using ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')));

-- bank_accounts
drop policy "Admins can manage accounts" on public.bank_accounts;
drop policy "Approved users can create accounts" on public.bank_accounts;
drop policy "Approved users can update accounts" on public.bank_accounts;
create policy "Approved users and admins can create accounts" on public.bank_accounts
  for insert to authenticated
  with check ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Approved users and admins can update accounts" on public.bank_accounts
  for update to authenticated
  using ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can delete accounts" on public.bank_accounts
  for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- banks
drop policy "Admins can manage banks" on public.banks;
drop policy "Approved users can create banks" on public.banks;
drop policy "Approved users can update banks" on public.banks;
create policy "Approved users and admins can create banks" on public.banks
  for insert to authenticated
  with check ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Approved users and admins can update banks" on public.banks
  for update to authenticated
  using ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can delete banks" on public.banks
  for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- account_allowed_categories
drop policy "Admins can manage account categories" on public.account_allowed_categories;
drop policy "Approved users can add account categories" on public.account_allowed_categories;
drop policy "Approved users can remove account categories" on public.account_allowed_categories;
create policy "Approved users and admins can add account categories" on public.account_allowed_categories
  for insert to authenticated
  with check ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can update account categories" on public.account_allowed_categories
  for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Approved users and admins can remove account categories" on public.account_allowed_categories
  for delete to authenticated
  using ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')));

-- recurring_charges
drop policy "Admins can manage recurring charges" on public.recurring_charges;
drop policy "Approved users can create recurring charges" on public.recurring_charges;
drop policy "Approved users can update recurring charges" on public.recurring_charges;
create policy "Approved users and admins can create recurring charges" on public.recurring_charges
  for insert to authenticated
  with check ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Approved users and admins can update recurring charges" on public.recurring_charges
  for update to authenticated
  using ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can delete recurring charges" on public.recurring_charges
  for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- recurring_charge_instances
drop policy "Admins can manage charge instances" on public.recurring_charge_instances;
drop policy "Approved users can update charge instances" on public.recurring_charge_instances;
create policy "Admins can create charge instances" on public.recurring_charge_instances
  for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Approved users and admins can update charge instances" on public.recurring_charge_instances
  for update to authenticated
  using ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.is_approved_user((select auth.uid()))) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can delete charge instances" on public.recurring_charge_instances
  for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));