-- Add is_seller flag to collaborators table
ALTER TABLE public.collaborators
ADD COLUMN IF NOT EXISTS is_seller BOOLEAN NOT NULL DEFAULT false;

-- Create clients table for Cobranza module
CREATE TABLE public.clients (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  branch TEXT NULL,
  rfc TEXT NULL,
  email TEXT NULL,
  phone TEXT NULL,
  requires_review BOOLEAN NOT NULL DEFAULT false,
  requires_counterreceipt BOOLEAN NOT NULL DEFAULT false,
  requires_portal_entry BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add unique constraint on client name
ALTER TABLE public.clients ADD CONSTRAINT clients_name_unique UNIQUE (name);

-- Create client_contacts table for multiple contacts per client
CREATE TABLE public.client_contacts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position TEXT NULL,
  department TEXT NULL,
  plant TEXT NULL,
  email TEXT NULL,
  phone TEXT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on new tables
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_contacts ENABLE ROW LEVEL SECURITY;

-- RLS policies for clients
CREATE POLICY "Authenticated users can view clients"
ON public.clients
FOR SELECT
USING (true);

CREATE POLICY "Admins can manage clients"
ON public.clients
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- RLS policies for client_contacts
CREATE POLICY "Authenticated users can view client contacts"
ON public.client_contacts
FOR SELECT
USING (true);

CREATE POLICY "Admins can manage client contacts"
ON public.client_contacts
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- Add client_id column to invoices (references new clients table)
ALTER TABLE public.invoices
ADD COLUMN IF NOT EXISTS client_id UUID NULL REFERENCES public.clients(id);

-- Add seller_id column to invoices (references collaborators with is_seller = true)
ALTER TABLE public.invoices
ADD COLUMN IF NOT EXISTS seller_id UUID NULL REFERENCES public.collaborators(id);

-- Create updated_at triggers for new tables
CREATE TRIGGER update_clients_updated_at
  BEFORE UPDATE ON public.clients
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_client_contacts_updated_at
  BEFORE UPDATE ON public.client_contacts
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();