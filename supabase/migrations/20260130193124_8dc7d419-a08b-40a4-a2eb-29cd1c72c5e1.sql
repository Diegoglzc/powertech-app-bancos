-- Collection notification settings table
CREATE TABLE public.collection_notification_settings (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  setting_type text NOT NULL, -- 'email_cc', 'alert_upcoming', 'alert_overdue'
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  email_addresses text[], -- For email_cc type, stores CC addresses
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Email templates table for collection
CREATE TABLE public.collection_email_templates (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  template_type text NOT NULL UNIQUE, -- 'reminder', 'account_statement', 'seller_report', 'kpis_report'
  subject text NOT NULL,
  body text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Collection notifications table for user alerts
CREATE TABLE public.collection_notifications (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  type text NOT NULL, -- 'upcoming_invoice', 'overdue_invoice'
  title text NOT NULL,
  message text NOT NULL,
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE CASCADE,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.collection_notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_notifications ENABLE ROW LEVEL SECURITY;

-- RLS Policies for collection_notification_settings
CREATE POLICY "Admins can manage notification settings"
ON public.collection_notification_settings
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view notification settings"
ON public.collection_notification_settings
FOR SELECT
USING (true);

-- RLS Policies for collection_email_templates  
CREATE POLICY "Admins can manage email templates"
ON public.collection_email_templates
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view email templates"
ON public.collection_email_templates
FOR SELECT
USING (true);

-- RLS Policies for collection_notifications
CREATE POLICY "Users can view their own collection notifications"
ON public.collection_notifications
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own collection notifications"
ON public.collection_notifications
FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Authenticated users can create collection notifications"
ON public.collection_notifications
FOR INSERT
WITH CHECK (true);

-- Insert default email templates
INSERT INTO public.collection_email_templates (template_type, subject, body) VALUES
('reminder', 'Recordatorio de pago - Factura [Número]', 'Estimado [Cliente],

Le recordamos que la factura [Número] con monto [Monto] vence el [Fecha]. Favor de realizar el pago correspondiente.

Saludos cordiales,
[Empresa]'),
('account_statement', 'Estado de Cuenta - [Cliente]', 'Estimado [Cliente],

Adjunto encontrará su estado de cuenta actualizado al [Fecha].

Si tiene alguna duda o aclaración, no dude en contactarnos.

Saludos cordiales,
[Empresa]'),
('seller_report', 'Reporte de Cobranza - [Vendedor]', 'Estimado [Vendedor],

Adjunto encontrará su reporte de cobranza actualizado al [Fecha].

Saludos cordiales,
Departamento de Cobranza'),
('kpis_report', 'Reporte KPIs de Cobranza - [Fecha]', 'Estimado Directivo,

Adjunto encontrará el reporte de KPIs de cobranza correspondiente al periodo [Periodo].

Saludos cordiales,
Departamento de Cobranza');

-- Create update trigger for timestamps
CREATE TRIGGER update_collection_notification_settings_updated_at
BEFORE UPDATE ON public.collection_notification_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_collection_email_templates_updated_at
BEFORE UPDATE ON public.collection_email_templates
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();