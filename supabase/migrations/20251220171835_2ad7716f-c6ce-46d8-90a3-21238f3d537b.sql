-- Create branches table
CREATE TABLE public.branches (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add unique constraint for branch names
ALTER TABLE public.branches ADD CONSTRAINT branches_name_unique UNIQUE (name);

-- Enable RLS
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Admins can manage branches" 
ON public.branches 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view branches" 
ON public.branches 
FOR SELECT 
USING (true);

-- Create trigger for updated_at
CREATE TRIGGER update_branches_updated_at
BEFORE UPDATE ON public.branches
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert existing branches from collaborators
INSERT INTO public.branches (name)
SELECT DISTINCT branch FROM public.collaborators
WHERE branch IS NOT NULL AND branch <> ''
ON CONFLICT (name) DO NOTHING;