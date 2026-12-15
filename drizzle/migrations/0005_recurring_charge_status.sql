ALTER TABLE public.recurring_charges
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS status_changed_at timestamptz;

ALTER TABLE public.recurring_charges
  ADD CONSTRAINT recurring_charges_status_check CHECK (status IN ('active', 'settled', 'cancelled'));

COMMENT ON COLUMN public.recurring_charges.status IS 'active, settled (liquidado) or cancelled. Only active charges can be modified.';
COMMENT ON COLUMN public.recurring_charges.is_active IS 'Pause switch inside status = active: false means paused.';

CREATE INDEX IF NOT EXISTS recurring_charges_status_idx ON public.recurring_charges (status);

-- A settled or cancelled charge is read-only; the only change allowed is reactivating it.
CREATE OR REPLACE FUNCTION public.guard_recurring_charge_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.status <> 'active' AND NEW.status <> 'active' THEN
    RAISE EXCEPTION 'Este cargo está liquidado o cancelado y es solo de consulta. Reactívalo para modificarlo.'
      USING ERRCODE = 'P0001';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.status_changed_at := now();
    IF NEW.status = 'active' THEN
      NEW.is_active := true;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_recurring_charge_status ON public.recurring_charges;
CREATE TRIGGER guard_recurring_charge_status
BEFORE UPDATE ON public.recurring_charges
FOR EACH ROW EXECUTE FUNCTION public.guard_recurring_charge_status();

-- Payments of a settled or cancelled charge are read-only too.
CREATE OR REPLACE FUNCTION public.guard_recurring_charge_instance_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.recurring_charges
    WHERE id = NEW.recurring_charge_id AND status <> 'active'
  ) THEN
    RAISE EXCEPTION 'Este cargo está liquidado o cancelado: sus pagos son solo de consulta.'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_recurring_charge_instance_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_recurring_charge_status() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS guard_recurring_charge_instance_update ON public.recurring_charge_instances;
CREATE TRIGGER guard_recurring_charge_instance_update
BEFORE UPDATE ON public.recurring_charge_instances
FOR EACH ROW EXECUTE FUNCTION public.guard_recurring_charge_instance_update();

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
    WHERE is_active AND status = 'active' AND (_charge_id IS NULL OR id = _charge_id)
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

  -- A charge whose term ended and has no payment left to attend is settled.
  UPDATE public.recurring_charges rc
  SET status = 'settled'
  WHERE rc.status = 'active'
    AND rc.end_date IS NOT NULL AND rc.end_date < _today
    AND (_charge_id IS NULL OR rc.id = _charge_id)
    AND NOT EXISTS (
      SELECT 1 FROM public.recurring_charge_instances i
      WHERE i.recurring_charge_id = rc.id AND i.status IN ('pending', 'overdue')
    );

  RETURN _total;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_recurring_charge_instances(uuid, date) FROM PUBLIC, anon, authenticated;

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
    IF NEW.is_active AND NEW.status = 'active' THEN
      PERFORM public.generate_recurring_charge_instances(NEW.id, NEW.start_date);
    END IF;
    RETURN NEW;
  END IF;

  -- Settled or cancelled: withdraw every payment that was never paid.
  IF NEW.status <> 'active' THEN
    IF OLD.status = 'active' THEN
      DELETE FROM public.recurring_charge_instances
      WHERE recurring_charge_id = NEW.id
        AND status IN ('pending', 'overdue') AND movement_id IS NULL;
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

  IF OLD.status <> 'active'
     OR NOT OLD.is_active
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

-- Backfill: settle the charges whose term already ended.
SELECT public.generate_recurring_charge_instances(NULL, NULL);