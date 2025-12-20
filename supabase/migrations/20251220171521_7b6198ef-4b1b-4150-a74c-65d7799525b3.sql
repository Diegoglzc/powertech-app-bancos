-- Add unique constraint for contacts (name + type must be unique)
-- This allows the same name to exist as both client and supplier
ALTER TABLE public.contacts 
ADD CONSTRAINT contacts_name_type_unique UNIQUE (name, type);