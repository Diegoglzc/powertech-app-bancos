drop trigger if exists notify_admins_pending_recurring_charge on public.recurring_charges;
drop trigger if exists enforce_recurring_charge_approval on public.recurring_charges;
drop function if exists public.notify_admins_pending_recurring_charge();
drop function if exists public.enforce_recurring_charge_approval();

update public.recurring_charges set is_approved = true where not is_approved;

comment on column public.recurring_charges.is_approved is 'DEPRECATED: recurring charges no longer need admin approval; always true';
comment on column public.recurring_charges.created_by is 'DEPRECATED: was only filled by the removed approval trigger';