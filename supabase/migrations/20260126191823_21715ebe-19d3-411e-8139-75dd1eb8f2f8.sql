-- Add client_id column to bank_movements for linking to clients table
ALTER TABLE public.bank_movements 
ADD COLUMN client_id uuid REFERENCES public.clients(id);

-- Create index for better query performance
CREATE INDEX idx_bank_movements_client_id ON public.bank_movements(client_id);