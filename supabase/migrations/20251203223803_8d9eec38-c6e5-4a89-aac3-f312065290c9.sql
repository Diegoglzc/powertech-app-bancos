-- Create a function that sets is_identified based on category name
CREATE OR REPLACE FUNCTION public.set_is_identified_on_insert()
RETURNS TRIGGER AS $$
BEGIN
  -- Check if the category is "Pago no identificado"
  IF EXISTS (
    SELECT 1 FROM public.movement_categories 
    WHERE id = NEW.category_id 
    AND LOWER(name) LIKE '%pago no identificado%'
  ) THEN
    NEW.is_identified = false;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Create trigger to run before insert
CREATE TRIGGER set_is_identified_trigger
  BEFORE INSERT ON public.bank_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.set_is_identified_on_insert();