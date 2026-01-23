-- Add new columns to collaborators table for unified form
ALTER TABLE public.collaborators
ADD COLUMN IF NOT EXISTS email text,
ADD COLUMN IF NOT EXISTS phone text,
ADD COLUMN IF NOT EXISTS position text,
ADD COLUMN IF NOT EXISTS department text,
ADD COLUMN IF NOT EXISTS receives_loans boolean NOT NULL DEFAULT false;

-- Add new columns to contacts table for enhanced provider information
ALTER TABLE public.contacts
ADD COLUMN IF NOT EXISTS address text,
ADD COLUMN IF NOT EXISTS bank_account text,
ADD COLUMN IF NOT EXISTS payment_terms text,
ADD COLUMN IF NOT EXISTS credit_limit numeric;

-- Add comment for clarity
COMMENT ON COLUMN public.collaborators.receives_loans IS 'Permission flag for loan payment movements';
COMMENT ON COLUMN public.contacts.bank_account IS 'Bank account number or CLABE for providers';
COMMENT ON COLUMN public.contacts.payment_terms IS 'Payment conditions for providers';
COMMENT ON COLUMN public.contacts.credit_limit IS 'Credit limit for providers';