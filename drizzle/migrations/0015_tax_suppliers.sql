ALTER TABLE public.contacts ADD COLUMN is_tax_entity boolean NOT NULL DEFAULT false;
ALTER TABLE public.movement_categories ADD COLUMN tax_suppliers_only boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.contacts.is_tax_entity IS 'Proveedor que recibe pagos de impuestos (SAT, IMSS...)';
COMMENT ON COLUMN public.movement_categories.tax_suppliers_only IS 'La categoría solo admite proveedores con is_tax_entity';

UPDATE public.contacts SET is_tax_entity = true WHERE id = '5fba7942-4fdc-4e47-bb1f-5ecc5839cd93';
UPDATE public.movement_categories SET tax_suppliers_only = true WHERE id = '1512f9c7-fe2b-4f53-ab08-6e2337375f23';

DROP POLICY "Approved users can create suppliers" ON public.contacts;
CREATE POLICY "Approved users can create suppliers" ON public.contacts
FOR INSERT TO authenticated
WITH CHECK (
  type = 'supplier'
  AND (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (is_tax_entity = false AND (SELECT public.is_approved_user((SELECT auth.uid()))))
  )
);

CREATE OR REPLACE FUNCTION public.guard_tax_supplier()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_category text;
BEGIN
  IF NEW.category_id IS NULL OR NEW.contact_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND NEW.category_id IS NOT DISTINCT FROM OLD.category_id
     AND NEW.contact_id IS NOT DISTINCT FROM OLD.contact_id THEN
    RETURN NEW;
  END IF;
  SELECT c.name INTO v_category
  FROM public.movement_categories c
  WHERE c.id = NEW.category_id AND c.tax_suppliers_only;
  IF v_category IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.contacts ct WHERE ct.id = NEW.contact_id AND ct.is_tax_entity
  ) THEN
    RAISE EXCEPTION 'La categoría "%" solo admite proveedores marcados para pago de impuestos', v_category
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_tax_supplier() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER guard_tax_supplier_on_movement
BEFORE INSERT OR UPDATE OF category_id, contact_id ON public.bank_movements
FOR EACH ROW EXECUTE FUNCTION public.guard_tax_supplier();

CREATE TRIGGER guard_tax_supplier_on_recurring_charge
BEFORE INSERT OR UPDATE OF category_id, contact_id ON public.recurring_charges
FOR EACH ROW EXECUTE FUNCTION public.guard_tax_supplier();