-- Create exchange_rates table to store daily exchange rates from DOF
CREATE TABLE public.exchange_rates (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  rate_date date NOT NULL UNIQUE,
  usd_to_mxn numeric NOT NULL,
  source text NOT NULL DEFAULT 'DOF',
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;

-- Anyone authenticated can view exchange rates
CREATE POLICY "Authenticated users can view exchange rates"
ON public.exchange_rates
FOR SELECT
USING (true);

-- Only admins can manage exchange rates
CREATE POLICY "Admins can manage exchange rates"
ON public.exchange_rates
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- Create index for faster lookups by date
CREATE INDEX idx_exchange_rates_date ON public.exchange_rates(rate_date DESC);