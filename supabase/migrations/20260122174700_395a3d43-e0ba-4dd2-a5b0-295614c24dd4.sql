
-- =====================================================
-- FASE 1: Modificar tabla contacts
-- =====================================================
ALTER TABLE public.contacts
ADD COLUMN requires_review boolean NOT NULL DEFAULT false,
ADD COLUMN requires_counterreceipt boolean NOT NULL DEFAULT false,
ADD COLUMN requires_portal_entry boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.contacts.requires_review IS 'Revisar antes de confirmar pago';
COMMENT ON COLUMN public.contacts.requires_counterreceipt IS 'Necesita contrarecibo';
COMMENT ON COLUMN public.contacts.requires_portal_entry IS 'Capturar en portal del cliente';

-- =====================================================
-- FASE 2: Migrar collaborators.branch a branch_id
-- =====================================================

-- Agregar nueva columna con FK
ALTER TABLE public.collaborators
ADD COLUMN branch_id uuid REFERENCES public.branches(id);

-- Migrar datos existentes (buscar coincidencias por nombre)
UPDATE public.collaborators c
SET branch_id = b.id
FROM public.branches b
WHERE LOWER(TRIM(c.branch)) = LOWER(TRIM(b.name));

-- Para colaboradores sin coincidencia, crear sucursales faltantes e insertar
INSERT INTO public.branches (name)
SELECT DISTINCT TRIM(c.branch)
FROM public.collaborators c
WHERE c.branch_id IS NULL
  AND c.branch IS NOT NULL
  AND TRIM(c.branch) <> ''
  AND NOT EXISTS (
    SELECT 1 FROM public.branches b 
    WHERE LOWER(TRIM(b.name)) = LOWER(TRIM(c.branch))
  );

-- Actualizar nuevamente con las sucursales recién creadas
UPDATE public.collaborators c
SET branch_id = b.id
FROM public.branches b
WHERE c.branch_id IS NULL
  AND LOWER(TRIM(c.branch)) = LOWER(TRIM(b.name));

-- Hacer obligatorio después de migración
ALTER TABLE public.collaborators
ALTER COLUMN branch_id SET NOT NULL;

-- Eliminar columna texto antigua
ALTER TABLE public.collaborators
DROP COLUMN branch;

-- =====================================================
-- FASE 3: Crear tipos ENUM para cobranza
-- =====================================================

CREATE TYPE invoice_status AS ENUM ('pending', 'partial', 'paid', 'cancelled');
CREATE TYPE invoice_document_type AS ENUM ('xml', 'pdf', 'payment_proof', 'credit_note', 'contract', 'purchase_order', 'other');

-- =====================================================
-- FASE 4: Crear tabla invoices
-- =====================================================

CREATE TABLE public.invoices (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  contact_id uuid NOT NULL REFERENCES public.contacts(id),
  invoice_number text NOT NULL,
  uuid_sat text,
  issue_date date NOT NULL,
  due_date date NOT NULL,
  currency currency_type NOT NULL DEFAULT 'MXN',
  subtotal numeric NOT NULL DEFAULT 0,
  tax_amount numeric NOT NULL DEFAULT 0,
  total_amount numeric NOT NULL DEFAULT 0,
  status invoice_status NOT NULL DEFAULT 'pending',
  paid_amount numeric NOT NULL DEFAULT 0,
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT invoices_invoice_number_unique UNIQUE (invoice_number),
  CONSTRAINT invoices_positive_amounts CHECK (subtotal >= 0 AND tax_amount >= 0 AND total_amount >= 0 AND paid_amount >= 0),
  CONSTRAINT invoices_paid_not_exceed_total CHECK (paid_amount <= total_amount)
);

-- Índices para búsquedas frecuentes
CREATE INDEX idx_invoices_contact_id ON public.invoices(contact_id);
CREATE INDEX idx_invoices_status ON public.invoices(status);
CREATE INDEX idx_invoices_due_date ON public.invoices(due_date);
CREATE INDEX idx_invoices_issue_date ON public.invoices(issue_date);

-- Trigger para updated_at
CREATE TRIGGER update_invoices_updated_at
  BEFORE UPDATE ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- RLS para invoices
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view invoices"
  ON public.invoices
  FOR SELECT
  USING (true);

CREATE POLICY "Admins can manage invoices"
  ON public.invoices
  FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

-- =====================================================
-- FASE 5: Crear tabla invoice_documents
-- =====================================================

CREATE TABLE public.invoice_documents (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  document_type invoice_document_type NOT NULL,
  file_name text NOT NULL,
  file_url text NOT NULL,
  file_size integer,
  uploaded_by uuid REFERENCES auth.users(id),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX idx_invoice_documents_invoice_id ON public.invoice_documents(invoice_id);
CREATE INDEX idx_invoice_documents_type ON public.invoice_documents(document_type);

-- Trigger para updated_at
CREATE TRIGGER update_invoice_documents_updated_at
  BEFORE UPDATE ON public.invoice_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- RLS para invoice_documents
ALTER TABLE public.invoice_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view invoice documents"
  ON public.invoice_documents
  FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can insert invoice documents"
  ON public.invoice_documents
  FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Admins can manage invoice documents"
  ON public.invoice_documents
  FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

-- =====================================================
-- FASE 6: Crear bucket de storage para documentos
-- =====================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('invoice-documents', 'invoice-documents', false);

-- Políticas de storage
CREATE POLICY "Authenticated users can view invoice documents"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'invoice-documents' AND auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can upload invoice documents"
  ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'invoice-documents' AND auth.role() = 'authenticated');

CREATE POLICY "Admins can delete invoice documents"
  ON storage.objects
  FOR DELETE
  USING (bucket_id = 'invoice-documents' AND has_role(auth.uid(), 'admin'::app_role));
