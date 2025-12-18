-- Create table for company collaborators
CREATE TABLE public.collaborators (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  branch TEXT NOT NULL,
  manages_petty_cash BOOLEAN NOT NULL DEFAULT false,
  uses_travel_expenses BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add unique constraint for name
ALTER TABLE public.collaborators ADD CONSTRAINT collaborators_name_unique UNIQUE (name);

-- Enable RLS
ALTER TABLE public.collaborators ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Admins can manage collaborators"
ON public.collaborators
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view collaborators"
ON public.collaborators
FOR SELECT
USING (true);

CREATE POLICY "Authenticated users can insert collaborators"
ON public.collaborators
FOR INSERT
WITH CHECK (true);

-- Trigger for updated_at
CREATE TRIGGER update_collaborators_updated_at
BEFORE UPDATE ON public.collaborators
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();