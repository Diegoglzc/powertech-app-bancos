-- Add payment_scheme column to collaborators table
ALTER TABLE public.collaborators 
ADD COLUMN payment_scheme text NOT NULL DEFAULT 'quincenal' 
CHECK (payment_scheme IN ('semanal', 'quincenal'));