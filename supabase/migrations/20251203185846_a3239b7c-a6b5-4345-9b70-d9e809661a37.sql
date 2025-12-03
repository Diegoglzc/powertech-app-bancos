-- Add input_mode column to movement_categories
-- 'reference' = requires reference field, auto-generates description
-- 'description' = requires description field, no reference
ALTER TABLE public.movement_categories 
ADD COLUMN input_mode text DEFAULT 'description' CHECK (input_mode IN ('reference', 'description'));

-- Set default for existing categories
UPDATE public.movement_categories 
SET input_mode = 'description' 
WHERE input_mode IS NULL;