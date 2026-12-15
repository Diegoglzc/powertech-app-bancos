create or replace function public.is_approved_user(_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = _user_id and is_approved
  )
$$;

revoke execute on function public.is_approved_user(uuid) from public, anon;
grant execute on function public.is_approved_user(uuid) to authenticated, service_role;

-- Movimientos: editar y eliminar
create policy "Approved users can update movements" on public.bank_movements
  for update to authenticated
  using ((select public.is_approved_user((select auth.uid()))))
  with check ((select public.is_approved_user((select auth.uid()))));

create policy "Approved users can delete movements" on public.bank_movements
  for delete to authenticated
  using ((select public.is_approved_user((select auth.uid()))));

-- Cuentas bancarias: crear y editar
create policy "Approved users can create accounts" on public.bank_accounts
  for insert to authenticated
  with check ((select public.is_approved_user((select auth.uid()))));

create policy "Approved users can update accounts" on public.bank_accounts
  for update to authenticated
  using ((select public.is_approved_user((select auth.uid()))))
  with check ((select public.is_approved_user((select auth.uid()))));

-- Bancos: crear y editar
create policy "Approved users can create banks" on public.banks
  for insert to authenticated
  with check ((select public.is_approved_user((select auth.uid()))));

create policy "Approved users can update banks" on public.banks
  for update to authenticated
  using ((select public.is_approved_user((select auth.uid()))))
  with check ((select public.is_approved_user((select auth.uid()))));

-- Categorías permitidas por cuenta
create policy "Approved users can add account categories" on public.account_allowed_categories
  for insert to authenticated
  with check ((select public.is_approved_user((select auth.uid()))));

create policy "Approved users can remove account categories" on public.account_allowed_categories
  for delete to authenticated
  using ((select public.is_approved_user((select auth.uid()))));

-- Cargos recurrentes: aprobación
alter table public.recurring_charges
  add column is_approved boolean not null default true,
  add column created_by uuid;

create policy "Approved users can create recurring charges" on public.recurring_charges
  for insert to authenticated
  with check ((select public.is_approved_user((select auth.uid()))));

create policy "Approved users can update recurring charges" on public.recurring_charges
  for update to authenticated
  using ((select public.is_approved_user((select auth.uid()))))
  with check ((select public.is_approved_user((select auth.uid()))));

create or replace function public.enforce_recurring_charge_approval()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    if auth.uid() is not null and not public.has_role(auth.uid(), 'admin') then
      new.is_approved := false;
    end if;
  else
    new.created_by := old.created_by;
    if auth.uid() is not null and not public.has_role(auth.uid(), 'admin') then
      new.is_approved := old.is_approved;
    end if;
  end if;
  return new;
end;
$$;

create trigger enforce_recurring_charge_approval
  before insert or update on public.recurring_charges
  for each row execute function public.enforce_recurring_charge_approval();

create or replace function public.notify_admins_pending_recurring_charge()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not new.is_approved then
    insert into public.notifications (user_id, type, title, message, created_by)
    select ur.user_id,
           'recurring_charge_pending',
           'Cargo recurrente por aprobar',
           format('Se registró el cargo "%s" y espera tu aprobación para comenzar a funcionar.', new.description),
           new.created_by
    from public.user_roles ur
    where ur.role = 'admin';
  end if;
  return new;
end;
$$;

create trigger notify_admins_pending_recurring_charge
  after insert on public.recurring_charges
  for each row execute function public.notify_admins_pending_recurring_charge();

revoke execute on function public.enforce_recurring_charge_approval() from public, anon, authenticated;
revoke execute on function public.notify_admins_pending_recurring_charge() from public, anon, authenticated;