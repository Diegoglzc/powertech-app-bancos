CREATE OR REPLACE FUNCTION public.create_bank_movements_batch(p_account_id uuid, p_import jsonb, p_rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _acct public.bank_accounts%ROWTYPE;
  _start numeric;
  _bal numeric;
  _row jsonb;
  _i integer := 0;
  _type text;
  _amount numeric;
  _date date;
  _desc text;
  _ref text;
  _cat public.movement_categories%ROWTYPE;
  _client uuid;
  _contact uuid;
  _import_id uuid;
  _name text;
  _pstart date;
  _pend date;
  _bank text;
  _key text;
  _person boolean;
  _unidentified boolean;
  _inst uuid;
  _inst_status text;
  _inst_account uuid;
  _charge_status text;
  _mov_id uuid;
  _paid integer := 0;
  _transfer uuid;
  _other public.bank_accounts%ROWTYPE;
  _tamount numeric;
  _trate numeric;
  _mxn numeric;
  _usd numeric;
  _obal numeric;
  _transfers integer := 0;
  _touched uuid[] := '{}';
  _chk record;
BEGIN
  IF _uid IS NULL OR NOT (
    coalesce(public.is_approved_user(_uid), false)
    OR coalesce(public.has_role(_uid, 'admin'::public.app_role), false)
  ) THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0 THEN
    RAISE EXCEPTION 'No hay movimientos para guardar' USING ERRCODE = 'P0001';
  END IF;
  IF jsonb_array_length(p_rows) > 5000 THEN
    RAISE EXCEPTION 'Demasiados movimientos en una sola carga (máximo 5000)' USING ERRCODE = 'P0001';
  END IF;

  -- Lock the statement account and every transfer counterpart in one fixed order,
  -- so two loads that move money between the same accounts cannot deadlock.
  PERFORM 1 FROM public.bank_accounts a
  WHERE a.id = p_account_id
     OR a.id::text IN (
       SELECT lower(r.value->>'transfer_account_id') FROM jsonb_array_elements(p_rows) AS r(value)
       WHERE r.value->>'transfer_account_id' IS NOT NULL
     )
  ORDER BY a.id
  FOR UPDATE;

  SELECT * INTO _acct FROM public.bank_accounts WHERE id = p_account_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La cuenta bancaria no existe' USING ERRCODE = 'P0001';
  END IF;
  IF NOT _acct.is_active THEN
    RAISE EXCEPTION 'La cuenta bancaria está inactiva' USING ERRCODE = 'P0001';
  END IF;

  _start := _acct.current_balance;
  _bal := _start;

  BEGIN
    _pstart := nullif(p_import->>'period_start', '')::date;
    _pend := nullif(p_import->>'period_end', '')::date;
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'El periodo del extracto no es válido' USING ERRCODE = 'P0001';
  END;

  SELECT coalesce(nullif(full_name, ''), email) INTO _name FROM public.profiles WHERE id = _uid;

  INSERT INTO public.bank_statement_imports (
    account_id, file_path, file_name, file_sha256, period_start, period_end,
    opening_balance, closing_balance, extracted_count, saved_count, skipped_count,
    status, created_by, created_by_name
  ) VALUES (
    p_account_id,
    nullif(p_import->>'file_path', ''),
    nullif(p_import->>'file_name', ''),
    nullif(p_import->>'file_sha256', ''),
    _pstart, _pend,
    nullif(p_import->>'opening_balance', '')::numeric,
    nullif(p_import->>'closing_balance', '')::numeric,
    coalesce(nullif(p_import->>'extracted_count', '')::integer, 0),
    jsonb_array_length(p_rows),
    coalesce(nullif(p_import->>'skipped_count', '')::integer, 0),
    'saved', _uid, _name
  ) RETURNING id INTO _import_id;

  FOR _row IN
    SELECT t.value FROM jsonb_array_elements(p_rows) WITH ORDINALITY AS t(value, ord) ORDER BY t.ord
  LOOP
    _i := _i + 1;

    _type := _row->>'type';
    IF _type IS NULL OR _type NOT IN ('income', 'expense') THEN
      RAISE EXCEPTION 'Fila %: el tipo debe ser Ingreso o Egreso', _i USING ERRCODE = 'P0001';
    END IF;

    BEGIN
      _amount := round((_row->>'amount')::numeric, 2);
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Fila %: el monto no es válido', _i USING ERRCODE = 'P0001';
    END;
    IF _amount IS NULL OR _amount <= 0 THEN
      RAISE EXCEPTION 'Fila %: el monto debe ser mayor a cero', _i USING ERRCODE = 'P0001';
    END IF;

    BEGIN
      _date := (_row->>'movement_date')::date;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Fila %: la fecha no es válida', _i USING ERRCODE = 'P0001';
    END;
    IF _date IS NULL THEN
      RAISE EXCEPTION 'Fila %: la fecha es obligatoria', _i USING ERRCODE = 'P0001';
    END IF;
    IF _pstart IS NOT NULL AND _pend IS NOT NULL AND (_date < _pstart OR _date > _pend) THEN
      RAISE EXCEPTION 'Fila %: la fecha está fuera del periodo del extracto', _i USING ERRCODE = 'P0001';
    END IF;

    -- A transfer between own accounts: this row plus the mirror movement in the other account.
    BEGIN
      _transfer := nullif(_row->>'transfer_account_id', '')::uuid;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Fila %: la cuenta del traspaso no es válida', _i USING ERRCODE = 'P0001';
    END;

    IF _transfer IS NOT NULL THEN
      IF nullif(_row->>'recurring_instance_id', '') IS NOT NULL THEN
        RAISE EXCEPTION 'Fila %: un traspaso no puede ligarse a un cargo programado', _i USING ERRCODE = 'P0001';
      END IF;
      IF _transfer = p_account_id THEN
        RAISE EXCEPTION 'Fila %: la cuenta del traspaso debe ser distinta a la del extracto', _i USING ERRCODE = 'P0001';
      END IF;
      SELECT * INTO _other FROM public.bank_accounts WHERE id = _transfer;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Fila %: la cuenta del traspaso no existe', _i USING ERRCODE = 'P0001';
      END IF;
      IF NOT _other.is_active THEN
        RAISE EXCEPTION 'Fila %: la cuenta "%" del traspaso está inactiva', _i, _other.account_alias USING ERRCODE = 'P0001';
      END IF;

      IF _other.currency = _acct.currency THEN
        _tamount := _amount;
        _trate := NULL;
      ELSE
        -- Same pairs as transferKind() in src/lib/transfer.ts.
        IF NOT (
          (_acct.currency::text = 'MXN' AND _other.currency::text = 'USD')
          OR (_acct.currency::text = 'USD' AND _other.currency::text = 'MXN')
        ) THEN
          RAISE EXCEPTION 'Fila %: no hay traspasos entre esas dos monedas', _i USING ERRCODE = 'P0001';
        END IF;
        BEGIN
          _tamount := round((_row->>'transfer_amount')::numeric, 2);
          _trate := (_row->>'transfer_rate')::numeric;
        EXCEPTION WHEN others THEN
          RAISE EXCEPTION 'Fila %: el tipo de cambio del traspaso no es válido', _i USING ERRCODE = 'P0001';
        END;
        IF _tamount IS NULL OR _tamount <= 0 OR _trate IS NULL OR _trate <= 0 THEN
          RAISE EXCEPTION 'Fila %: falta el tipo de cambio del traspaso', _i USING ERRCODE = 'P0001';
        END IF;
        _mxn := CASE WHEN _acct.currency::text = 'MXN' THEN _amount ELSE _tamount END;
        _usd := CASE WHEN _acct.currency::text = 'MXN' THEN _tamount ELSE _amount END;
        -- Same tolerance as exchangeConsistent() in src/lib/transfer.ts.
        IF abs(_mxn - _usd * _trate) > 0.01 + _usd * 0.00005 THEN
          RAISE EXCEPTION 'Fila %: el tipo de cambio no corresponde a los montos del traspaso', _i USING ERRCODE = 'P0001';
        END IF;
      END IF;

      _cat := NULL;
      _client := NULL;
      _contact := NULL;
      _inst := NULL;
      _ref := NULL;
      _desc := nullif(btrim(coalesce(_row->>'description', '')), '');
      IF _desc IS NULL THEN
        RAISE EXCEPTION 'Fila %: la descripción es obligatoria', _i USING ERRCODE = 'P0001';
      END IF;
      _bank := nullif(btrim(coalesce(_row->>'bank_description', '')), '');
    ELSE

    BEGIN
      SELECT * INTO _cat FROM public.movement_categories WHERE id = (_row->>'category_id')::uuid;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Fila %: la categoría no es válida', _i USING ERRCODE = 'P0001';
    END;
    IF _cat.id IS NULL THEN
      RAISE EXCEPTION 'Fila %: la categoría es obligatoria', _i USING ERRCODE = 'P0001';
    END IF;
    IF NOT _cat.is_active THEN
      RAISE EXCEPTION 'Fila %: la categoría "%" está inactiva', _i, _cat.name USING ERRCODE = 'P0001';
    END IF;
    IF _cat.type::text <> _type THEN
      RAISE EXCEPTION 'Fila %: la categoría "%" no corresponde al tipo del movimiento', _i, _cat.name USING ERRCODE = 'P0001';
    END IF;

    _desc := nullif(btrim(coalesce(_row->>'description', '')), '');
    _ref := nullif(btrim(coalesce(_row->>'reference', '')), '');
    IF _desc IS NULL THEN
      RAISE EXCEPTION 'Fila %: la descripción es obligatoria', _i USING ERRCODE = 'P0001';
    END IF;
    _bank := nullif(btrim(coalesce(_row->>'bank_description', '')), '');

    -- Same rules as rowRules() in src/lib/bankStatement.ts.
    _key := lower(btrim(_cat.name));
    _person := _key IN ('caja chica', 'pago de viáticos', 'pago de préstamo');
    _unidentified := _key LIKE '%pago no identificado%';
    IF _ref IS NULL AND (
      _person
      OR (NOT _unidentified AND (_cat.input_mode = 'reference' OR _key <> 'comisiones bancarias'))
    ) THEN
      RAISE EXCEPTION 'Fila %: la categoría "%" exige llenar la referencia', _i, _cat.name USING ERRCODE = 'P0001';
    END IF;

    BEGIN
      _client := nullif(_row->>'client_id', '')::uuid;
      _contact := nullif(_row->>'contact_id', '')::uuid;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Fila %: el cliente o proveedor no es válido', _i USING ERRCODE = 'P0001';
    END;
    IF _person OR _unidentified THEN
      _client := NULL;
      _contact := NULL;
    ELSIF _cat.input_mode = 'reference' AND _client IS NULL AND _contact IS NULL THEN
      RAISE EXCEPTION 'Fila %: la categoría "%" exige cliente o proveedor', _i, _cat.name USING ERRCODE = 'P0001';
    END IF;
    IF _type = 'income' AND _contact IS NOT NULL THEN
      RAISE EXCEPTION 'Fila %: un ingreso no puede llevar proveedor', _i USING ERRCODE = 'P0001';
    END IF;
    IF _type = 'expense' AND _client IS NOT NULL THEN
      RAISE EXCEPTION 'Fila %: un egreso no puede llevar cliente', _i USING ERRCODE = 'P0001';
    END IF;
    IF _client IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.clients WHERE id = _client) THEN
      RAISE EXCEPTION 'Fila %: el cliente no existe', _i USING ERRCODE = 'P0001';
    END IF;
    IF _contact IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.contacts WHERE id = _contact) THEN
      RAISE EXCEPTION 'Fila %: el proveedor no existe', _i USING ERRCODE = 'P0001';
    END IF;

    -- Scheduled payment of a recurring charge that this row settles (optional).
    BEGIN
      _inst := nullif(_row->>'recurring_instance_id', '')::uuid;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Fila %: el cargo programado no es válido', _i USING ERRCODE = 'P0001';
    END;
    IF _inst IS NOT NULL THEN
      IF _type <> 'expense' THEN
        RAISE EXCEPTION 'Fila %: solo un egreso puede ligarse a un cargo programado', _i USING ERRCODE = 'P0001';
      END IF;
      SELECT i.status, c.account_id, c.status
        INTO _inst_status, _inst_account, _charge_status
      FROM public.recurring_charge_instances i
      JOIN public.recurring_charges c ON c.id = i.recurring_charge_id
      WHERE i.id = _inst
      FOR UPDATE OF i;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Fila %: el cargo programado ya no existe', _i USING ERRCODE = 'P0001';
      END IF;
      IF _inst_account <> p_account_id THEN
        RAISE EXCEPTION 'Fila %: el cargo programado es de otra cuenta', _i USING ERRCODE = 'P0001';
      END IF;
      IF _charge_status <> 'active' THEN
        RAISE EXCEPTION 'Fila %: el cargo recurrente está liquidado o cancelado', _i USING ERRCODE = 'P0001';
      END IF;
      IF _inst_status NOT IN ('pending', 'overdue') THEN
        RAISE EXCEPTION 'Fila %: el cargo programado ya fue pagado u omitido. Quita el vínculo o desmarca la fila.', _i USING ERRCODE = 'P0001';
      END IF;
    END IF;

    END IF; -- transfer or regular row

    _bal := round(_bal + CASE WHEN _type = 'income' THEN _amount ELSE -_amount END, 2);

    INSERT INTO public.bank_movements (
      account_id, category_id, contact_id, client_id, movement_date, type, amount,
      description, reference, bank_description, balance_after, created_by, statement_import_id, source, created_at
    ) VALUES (
      p_account_id, _cat.id, _contact, _client, _date, _type::public.movement_type, _amount,
      _desc, CASE WHEN _cat.input_mode = 'reference' THEN _ref END, _bank, _bal, _uid, _import_id, 'statement_import',
      -- Keep the statement's row order where lists sort by created_at.
      now() + (_i * interval '1 microsecond')
    ) RETURNING id INTO _mov_id;

    IF _transfer IS NOT NULL THEN
      -- Mirror movement in the other account: money that left here arrived there, and the reverse.
      SELECT current_balance INTO _obal FROM public.bank_accounts WHERE id = _transfer;
      _obal := round(_obal + CASE WHEN _type = 'income' THEN -_tamount ELSE _tamount END, 2);
      INSERT INTO public.bank_movements (
        account_id, movement_date, type, amount, description, balance_after,
        created_by, statement_import_id, source, created_at
      ) VALUES (
        _transfer, _date,
        (CASE WHEN _type = 'income' THEN 'expense' ELSE 'income' END)::public.movement_type,
        _tamount, _desc, _obal, _uid, _import_id, 'statement_import',
        now() + (_i * interval '1 microsecond')
      );
      -- The insert trigger already moved it; set it explicitly so it is right either way.
      UPDATE public.bank_accounts SET current_balance = _obal WHERE id = _transfer;
      _transfers := _transfers + 1;
      IF NOT (_transfer = ANY(_touched)) THEN
        _touched := _touched || _transfer;
      END IF;
    END IF;

    IF _inst IS NOT NULL THEN
      -- Same effect as paying it from Cargos recurrentes, without a second movement.
      UPDATE public.recurring_charge_instances
      SET status = 'paid', actual_amount = _amount, paid_date = _date, movement_id = _mov_id
      WHERE id = _inst;
      _paid := _paid + 1;
    END IF;
  END LOOP;

  -- Only the final balance is checked: the statement mirrors what the bank already did.
  IF _bal < 0 THEN
    IF _acct.account_type::text <> 'credit' THEN
      RAISE EXCEPTION 'El saldo final de la cuenta quedaría en negativo (%). Revisa el saldo inicial de la cuenta o los movimientos incluidos.', to_char(_bal, 'FM999G999G999G990D00') USING ERRCODE = 'P0001';
    ELSIF abs(_bal) > coalesce(_acct.credit_limit, 0) THEN
      RAISE EXCEPTION 'El saldo final excedería el límite de crédito de la cuenta.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  -- The insert trigger already moved current_balance row by row; set it explicitly so it is right either way.
  UPDATE public.bank_accounts SET current_balance = _bal WHERE id = p_account_id;

  -- The other accounts of the transfers follow the same rule: only their final balance is checked.
  FOR _chk IN
    SELECT account_alias, current_balance, account_type, credit_limit
    FROM public.bank_accounts WHERE id = ANY(_touched)
  LOOP
    IF _chk.current_balance < 0 THEN
      IF _chk.account_type::text <> 'credit' THEN
        RAISE EXCEPTION 'Con los traspasos, el saldo de la cuenta "%" quedaría en negativo (%). Revisa su saldo en el sistema o los traspasos incluidos.', _chk.account_alias, to_char(_chk.current_balance, 'FM999G999G999G990D00') USING ERRCODE = 'P0001';
      ELSIF abs(_chk.current_balance) > coalesce(_chk.credit_limit, 0) THEN
        RAISE EXCEPTION 'Los traspasos excederían el límite de crédito de la cuenta "%".', _chk.account_alias USING ERRCODE = 'P0001';
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('import_id', _import_id, 'saved_count', _i, 'final_balance', _bal, 'charges_paid', _paid, 'transfers', _transfers);
END;
$function$;
