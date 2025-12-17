-- Add initial_balance_date column to bank_accounts
ALTER TABLE public.bank_accounts 
ADD COLUMN initial_balance_date date DEFAULT CURRENT_DATE;