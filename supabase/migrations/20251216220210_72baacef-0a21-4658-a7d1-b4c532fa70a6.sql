-- Create payroll_employees table for predictive text
CREATE TABLE public.payroll_employees (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create unique index for name (case-insensitive)
CREATE UNIQUE INDEX idx_payroll_employees_name_lower ON public.payroll_employees (LOWER(name));

-- Enable RLS
ALTER TABLE public.payroll_employees ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Admins can manage payroll employees" 
ON public.payroll_employees 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view payroll employees" 
ON public.payroll_employees 
FOR SELECT 
USING (true);

CREATE POLICY "Authenticated users can insert payroll employees" 
ON public.payroll_employees 
FOR INSERT 
WITH CHECK (true);

-- Trigger for updated_at
CREATE TRIGGER update_payroll_employees_updated_at
BEFORE UPDATE ON public.payroll_employees
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();