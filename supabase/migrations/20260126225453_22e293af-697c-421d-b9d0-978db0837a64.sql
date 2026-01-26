-- Make contact_id nullable since we now use client_id as the primary reference
ALTER TABLE public.invoices ALTER COLUMN contact_id DROP NOT NULL;

-- Update existing invoices that have client_id but null contact_id (if any)
-- This keeps backwards compatibility