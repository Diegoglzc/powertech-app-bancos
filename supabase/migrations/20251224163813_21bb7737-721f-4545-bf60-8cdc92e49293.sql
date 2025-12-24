-- Create table to store allowed categories per bank account
CREATE TABLE public.account_allowed_categories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  account_id UUID NOT NULL REFERENCES public.bank_accounts(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.movement_categories(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(account_id, category_id)
);

-- Enable RLS
ALTER TABLE public.account_allowed_categories ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Admins can manage account categories"
ON public.account_allowed_categories
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view account categories"
ON public.account_allowed_categories
FOR SELECT
USING (true);

-- Add index for faster lookups
CREATE INDEX idx_account_allowed_categories_account ON public.account_allowed_categories(account_id);
CREATE INDEX idx_account_allowed_categories_category ON public.account_allowed_categories(category_id);