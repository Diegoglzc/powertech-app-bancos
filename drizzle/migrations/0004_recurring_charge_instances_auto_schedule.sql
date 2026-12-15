CREATE UNIQUE INDEX IF NOT EXISTS recurring_charge_instances_charge_due_date_key
  ON public.recurring_charge_instances (recurring_charge_id, due_date);

-- Internal: creates the missing scheduled payments of active recurring charges.
-- _from NULL = continue after the last scheduled payment, or from today when a charge has none.
CREATE OR REPLACE FUNCTION public.generate_recurring_charge_instances(_charge_id uuid DEFAULT NULL, _from date DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _today date := (now() AT TIME ZONE 'America/Mexico_City')::date;
  _horizon date := (_today + interval '12 months')::date;
  _c record;
  _last date;
  _first date;
  _until date;
  _n integer;
  _total integer := 0;
BEGIN
  FOR _c IN
    SELECT * FROM public.recurring_charges
    WHERE is_active AND (_charge_id IS NULL OR id = _charge_id)
  LOOP
    SELECT max(due_date) INTO _last
    FROM public.recurring_charge_instances
    WHERE recurring_charge_id = _c.id;

    _first := CASE
      WHEN _from IS NOT NULL THEN _from
      WHEN _last IS NOT NULL THEN _last + 1
      ELSE _today
    END;
    _first := greatest(_first, _c.start_date);
    _until := least(_horizon, coalesce(_c.end_date, _horizon));

    IF _first > _until THEN
      CONTINUE;
    END IF;

    IF _c.periodicity IN ('weekly', 'biweekly') THEN
      INSERT INTO public.recurring_charge_instances (recurring_charge_id, due_date, expected_amount, status)
      SELECT _c.id, d::date, _c.amount,
             CASE WHEN d::date < _today THEN 'overdue' ELSE 'pending' END
      FROM generate_series(
             _c.start_date::timestamp,
             _until::timestamp,
             make_interval(days => CASE _c.periodicity WHEN 'weekly' THEN 7 ELSE 14 END)
           ) AS d
      WHERE d::date >= _first
      ON CONFLICT (recurring_charge_id, due_date) DO NOTHING;
    ELSE
      INSERT INTO public.recurring_charge_instances (recurring_charge_id, due_date, expected_amount, status)
      SELECT _c.id, x.d, _c.amount,
             CASE WHEN x.d < _today THEN 'overdue' ELSE 'pending' END
      FROM generate_series(
             date_trunc('month', _c.start_date::timestamp),
             date_trunc('month', _until::timestamp),
             make_interval(months => CASE _c.periodicity
               WHEN 'monthly' THEN 1
               WHEN 'bimonthly' THEN 2
               WHEN 'quarterly' THEN 3
               WHEN 'semiannual' THEN 6
               ELSE 12 END)
           ) AS m
      CROSS JOIN LATERAL (
        SELECT (m::date + (least(_c.payment_day, extract(day FROM (m + interval '1 month' - interval '1 day'))::int) - 1)) AS d
      ) AS x
      WHERE x.d >= _first AND x.d <= _until
      ON CONFLICT (recurring_charge_id, due_date) DO NOTHING;
    END IF;

    GET DIAGNOSTICS _n = ROW_COUNT;
    _total := _total + _n;
  END LOOP;

  RETURN _total;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_recurring_charge_instances(uuid, date) FROM PUBLIC, anon, authenticated;

-- Callable from the app: keeps the 12-month window filled.
CREATE OR REPLACE FUNCTION public.sync_recurring_charge_instances()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (
    coalesce(public.is_approved_user(auth.uid()), false)
    OR coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false)
  ) THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  RETURN public.generate_recurring_charge_instances(NULL, NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.sync_recurring_charge_instances() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_recurring_charge_instances() TO authenticated;

-- Keeps scheduled payments in step with their recurring charge.
CREATE OR REPLACE FUNCTION public.sync_instances_on_recurring_charge_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _today date := (now() AT TIME ZONE 'America/Mexico_City')::date;
  _from date;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.is_active THEN
      PERFORM public.generate_recurring_charge_instances(NEW.id, NEW.start_date);
    END IF;
    RETURN NEW;
  END IF;

  -- Paused: withdraw the payments that have not come due yet.
  IF NOT NEW.is_active THEN
    IF OLD.is_active THEN
      DELETE FROM public.recurring_charge_instances
      WHERE recurring_charge_id = NEW.id
        AND status = 'pending' AND movement_id IS NULL AND due_date >= _today;
    END IF;
    RETURN NEW;
  END IF;

  IF NOT OLD.is_active
     OR NEW.periodicity IS DISTINCT FROM OLD.periodicity
     OR NEW.payment_day IS DISTINCT FROM OLD.payment_day
     OR NEW.start_date IS DISTINCT FROM OLD.start_date
     OR NEW.end_date IS DISTINCT FROM OLD.end_date THEN
    DELETE FROM public.recurring_charge_instances
    WHERE recurring_charge_id = NEW.id
      AND status = 'pending' AND movement_id IS NULL AND due_date >= _today;

    _from := _today;
    -- A period already paid or skipped this month is not scheduled a second time.
    IF NEW.periodicity NOT IN ('weekly', 'biweekly') AND EXISTS (
      SELECT 1 FROM public.recurring_charge_instances
      WHERE recurring_charge_id = NEW.id
        AND status IN ('paid', 'skipped')
        AND due_date >= date_trunc('month', _today::timestamp)::date
    ) THEN
      _from := (date_trunc('month', _today::timestamp) + interval '1 month')::date;
    END IF;

    PERFORM public.generate_recurring_charge_instances(NEW.id, _from);
  ELSIF NEW.amount IS DISTINCT FROM OLD.amount THEN
    UPDATE public.recurring_charge_instances
    SET expected_amount = NEW.amount
    WHERE recurring_charge_id = NEW.id
      AND status = 'pending' AND movement_id IS NULL AND due_date >= _today;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_instances_on_recurring_charge_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS sync_instances_on_recurring_charge_change ON public.recurring_charges;
CREATE TRIGGER sync_instances_on_recurring_charge_change
AFTER INSERT OR UPDATE ON public.recurring_charges
FOR EACH ROW EXECUTE FUNCTION public.sync_instances_on_recurring_charge_change();

-- Backfill: schedule the missing payments of the active charges, from today on.
SELECT public.generate_recurring_charge_instances(NULL, NULL);