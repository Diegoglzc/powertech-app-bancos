-- Make the invoice-documents bucket public
UPDATE storage.buckets 
SET public = true 
WHERE id = 'invoice-documents';