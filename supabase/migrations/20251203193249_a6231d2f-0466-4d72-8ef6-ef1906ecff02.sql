-- Create recurring_charges table
CREATE TABLE public.recurring_charges (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  contact_id UUID NOT NULL REFERENCES public.contacts(id),
  account_id UUID NOT NULL REFERENCES public.bank_accounts(id),
  category_id UUID REFERENCES public.movement_categories(id),
  description TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  currency currency_type NOT NULL DEFAULT 'MXN',
  periodicity TEXT NOT NULL CHECK (periodicity IN ('weekly', 'biweekly', 'monthly', 'bimonthly', 'quarterly', 'semiannual', 'annual')),
  payment_day INTEGER NOT NULL CHECK (payment_day >= 1 AND payment_day <= 31),
  start_date DATE NOT NULL,
  end_date DATE,
  is_automatic BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create recurring_charge_instances for tracking each payment occurrence
CREATE TABLE public.recurring_charge_instances (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  recurring_charge_id UUID NOT NULL REFERENCES public.recurring_charges(id) ON DELETE CASCADE,
  due_date DATE NOT NULL,
  expected_amount NUMERIC NOT NULL,
  actual_amount NUMERIC,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'skipped', 'overdue')),
  movement_id UUID REFERENCES public.bank_movements(id),
  paid_date DATE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.recurring_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_charge_instances ENABLE ROW LEVEL SECURITY;

-- RLS policies for recurring_charges
CREATE POLICY "Admins can manage recurring charges" 
ON public.recurring_charges 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view recurring charges" 
ON public.recurring_charges 
FOR SELECT 
USING (true);

-- RLS policies for recurring_charge_instances
CREATE POLICY "Admins can manage charge instances" 
ON public.recurring_charge_instances 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view charge instances" 
ON public.recurring_charge_instances 
FOR SELECT 
USING (true);

-- Triggers for updated_at
CREATE TRIGGER update_recurring_charges_updated_at
BEFORE UPDATE ON public.recurring_charges
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_recurring_charge_instances_updated_at
BEFORE UPDATE ON public.recurring_charge_instances
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();