-- Migrate clients from contacts table to clients table
INSERT INTO clients (name, rfc, email, phone, requires_review, requires_counterreceipt, requires_portal_entry, is_active, created_at, updated_at)
SELECT 
  name,
  rfc,
  email,
  phone,
  requires_review,
  requires_counterreceipt,
  requires_portal_entry,
  is_active,
  created_at,
  updated_at
FROM contacts 
WHERE type = 'client'
AND NOT EXISTS (
  SELECT 1 FROM clients WHERE UPPER(clients.name) = UPPER(contacts.name)
);

-- Delete client records from contacts table (they are now in clients table)
DELETE FROM contacts WHERE type = 'client';