-- Add is_identified column to bank_movements for tracking unidentified payments
ALTER TABLE public.bank_movements 
ADD COLUMN is_identified boolean NOT NULL DEFAULT true;

-- Create index for faster queries on unidentified payments
CREATE INDEX idx_bank_movements_is_identified ON public.bank_movements(is_identified) WHERE is_identified = false;