-- Add deactivated_at column to contacts table
ALTER TABLE public.contacts 
ADD COLUMN deactivated_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;

-- Add deactivated_at column to collaborators table
ALTER TABLE public.collaborators 
ADD COLUMN deactivated_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;

-- Create index for efficient cleanup queries
CREATE INDEX idx_contacts_deactivated_at ON public.contacts(deactivated_at) WHERE deactivated_at IS NOT NULL;
CREATE INDEX idx_collaborators_deactivated_at ON public.collaborators(deactivated_at) WHERE deactivated_at IS NOT NULL;