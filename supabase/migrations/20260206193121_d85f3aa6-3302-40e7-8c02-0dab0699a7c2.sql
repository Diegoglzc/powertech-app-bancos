
-- ============================================
-- PERFORMANCE / DESEMPEÑO MODULE TABLES
-- ============================================

-- 1. Performance Periods - tracks monthly report periods per branch
CREATE TABLE public.performance_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  year integer NOT NULL,
  month integer NOT NULL CHECK (month >= 1 AND month <= 12),
  branch_id uuid NOT NULL REFERENCES public.branches(id),
  status text NOT NULL DEFAULT 'draft', -- draft, published, closed
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(year, month, branch_id)
);

ALTER TABLE public.performance_periods ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage performance periods"
  ON public.performance_periods FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view performance periods"
  ON public.performance_periods FOR SELECT
  USING (true);

CREATE TRIGGER update_performance_periods_updated_at
  BEFORE UPDATE ON public.performance_periods
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Sales Budgets - monthly sales targets per branch/seller
CREATE TABLE public.sales_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid NOT NULL REFERENCES public.performance_periods(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id),
  seller_id uuid REFERENCES public.collaborators(id),
  budget_amount numeric NOT NULL DEFAULT 0,
  line_type text NOT NULL DEFAULT 'general', -- clientes_actuales, nuevos, proyectos, mostrador, servicios, general
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.sales_budgets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage sales budgets"
  ON public.sales_budgets FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view sales budgets"
  ON public.sales_budgets FOR SELECT
  USING (true);

CREATE TRIGGER update_sales_budgets_updated_at
  BEFORE UPDATE ON public.sales_budgets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Performance Sales - detailed sales records per period
CREATE TABLE public.performance_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid NOT NULL REFERENCES public.performance_periods(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id),
  seller_id uuid REFERENCES public.collaborators(id),
  client_name text NOT NULL,
  product_name text,
  amount numeric NOT NULL DEFAULT 0,
  cost numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'MXN',
  sale_type text NOT NULL DEFAULT 'producto', -- producto, servicio, proyecto
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.performance_sales ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage performance sales"
  ON public.performance_sales FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view performance sales"
  ON public.performance_sales FOR SELECT
  USING (true);

-- 4. Performance Costs - cost breakdown per period
CREATE TABLE public.performance_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid NOT NULL REFERENCES public.performance_periods(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id),
  category text NOT NULL,
  subcategory text,
  amount numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.performance_costs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage performance costs"
  ON public.performance_costs FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view performance costs"
  ON public.performance_costs FOR SELECT
  USING (true);

-- 5. Performance Expenses - expenses per period (by seller or general)
CREATE TABLE public.performance_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid NOT NULL REFERENCES public.performance_periods(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id),
  seller_id uuid REFERENCES public.collaborators(id),
  category text NOT NULL,
  subcategory text,
  amount numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.performance_expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage performance expenses"
  ON public.performance_expenses FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view performance expenses"
  ON public.performance_expenses FOR SELECT
  USING (true);

-- 6. ADF Config - administrative expense distribution configuration
CREATE TABLE public.adf_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  year integer NOT NULL,
  month integer NOT NULL CHECK (month >= 1 AND month <= 12),
  total_adf_amount numeric NOT NULL DEFAULT 0,
  distribution_method text NOT NULL DEFAULT 'proportional_sales', -- proportional_sales, fixed_percentage, manual
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(year, month)
);

ALTER TABLE public.adf_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage adf config"
  ON public.adf_config FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view adf config"
  ON public.adf_config FOR SELECT
  USING (true);

CREATE TRIGGER update_adf_config_updated_at
  BEFORE UPDATE ON public.adf_config
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
