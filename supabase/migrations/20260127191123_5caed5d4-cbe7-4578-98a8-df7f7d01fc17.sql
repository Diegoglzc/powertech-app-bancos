-- Create report_history table for storing generated reports
CREATE TABLE public.report_history (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('seller', 'client', 'manager')),
  filters JSONB NOT NULL DEFAULT '{}',
  file_path TEXT,
  file_url TEXT,
  created_by UUID,
  seller_id UUID REFERENCES public.collaborators(id),
  client_id UUID REFERENCES public.clients(id),
  sent_at TIMESTAMP WITH TIME ZONE,
  sent_to_email TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + INTERVAL '6 days')
);

-- Enable RLS
ALTER TABLE public.report_history ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Admins can manage report history" 
ON public.report_history 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view report history" 
ON public.report_history 
FOR SELECT 
USING (true);

CREATE POLICY "Authenticated users can insert report history" 
ON public.report_history 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Authenticated users can update report history" 
ON public.report_history 
FOR UPDATE 
USING (true);

-- Create storage bucket for report PDFs
INSERT INTO storage.buckets (id, name, public) 
VALUES ('report-pdfs', 'report-pdfs', false)
ON CONFLICT (id) DO NOTHING;

-- Create storage policies for report PDFs
CREATE POLICY "Authenticated users can upload report PDFs" 
ON storage.objects 
FOR INSERT 
WITH CHECK (bucket_id = 'report-pdfs' AND auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can view report PDFs" 
ON storage.objects 
FOR SELECT 
USING (bucket_id = 'report-pdfs' AND auth.role() = 'authenticated');

CREATE POLICY "Admins can delete report PDFs" 
ON storage.objects 
FOR DELETE 
USING (bucket_id = 'report-pdfs' AND has_role(auth.uid(), 'admin'::app_role));