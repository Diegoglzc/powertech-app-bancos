-- Create app_role enum for user roles
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

-- Create currency enum
CREATE TYPE public.currency_type AS ENUM ('MXN', 'USD', 'EUR');

-- Create account type enum
CREATE TYPE public.account_type AS ENUM ('checking', 'savings', 'credit', 'investment');

-- Create movement type enum (income/expense)
CREATE TYPE public.movement_type AS ENUM ('income', 'expense');

-- Create profiles table
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Create user_roles table
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL DEFAULT 'user',
  UNIQUE (user_id, role)
);

-- Create banks table
CREATE TABLE public.banks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Create bank_accounts table
CREATE TABLE public.bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_id UUID REFERENCES public.banks(id) ON DELETE CASCADE NOT NULL,
  account_number TEXT NOT NULL,
  account_alias TEXT NOT NULL,
  currency currency_type DEFAULT 'MXN' NOT NULL,
  account_type account_type DEFAULT 'checking' NOT NULL,
  initial_balance DECIMAL(15,2) DEFAULT 0 NOT NULL,
  current_balance DECIMAL(15,2) DEFAULT 0 NOT NULL,
  credit_limit DECIMAL(15,2),
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Create movement_categories table
CREATE TABLE public.movement_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  type movement_type NOT NULL,
  description TEXT,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Create contacts table (clients and suppliers)
CREATE TABLE public.contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('client', 'supplier')),
  rfc TEXT,
  email TEXT,
  phone TEXT,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Create bank_movements table
CREATE TABLE public.bank_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID REFERENCES public.bank_accounts(id) ON DELETE CASCADE NOT NULL,
  category_id UUID REFERENCES public.movement_categories(id),
  contact_id UUID REFERENCES public.contacts(id),
  movement_date DATE NOT NULL DEFAULT CURRENT_DATE,
  type movement_type NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  description TEXT,
  reference TEXT,
  balance_after DECIMAL(15,2) NOT NULL,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Create cash_flow_entries table (for scheduled/projected expenses)
CREATE TABLE public.cash_flow_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID REFERENCES public.bank_accounts(id) ON DELETE CASCADE NOT NULL,
  category_id UUID REFERENCES public.movement_categories(id),
  contact_id UUID REFERENCES public.contacts(id),
  scheduled_date DATE NOT NULL,
  type movement_type NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  description TEXT,
  is_executed BOOLEAN DEFAULT false NOT NULL,
  executed_date DATE,
  movement_id UUID REFERENCES public.bank_movements(id),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movement_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_flow_entries ENABLE ROW LEVEL SECURITY;

-- Create security definer function to check roles
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- RLS Policies for profiles
CREATE POLICY "Users can view their own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert their own profile" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

-- RLS Policies for user_roles (only admins can manage roles)
CREATE POLICY "Users can view their own roles" ON public.user_roles
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Admins can manage all roles" ON public.user_roles
  FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- RLS Policies for shared data (all authenticated users can read)
CREATE POLICY "Authenticated users can view banks" ON public.banks
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins can manage banks" ON public.banks
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Authenticated users can view accounts" ON public.bank_accounts
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins can manage accounts" ON public.bank_accounts
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Authenticated users can view categories" ON public.movement_categories
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins can manage categories" ON public.movement_categories
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Authenticated users can view contacts" ON public.contacts
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins can manage contacts" ON public.contacts
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Authenticated users can view movements" ON public.bank_movements
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated users can insert movements" ON public.bank_movements
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Admins can manage all movements" ON public.bank_movements
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Authenticated users can view cash flow" ON public.cash_flow_entries
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins can manage cash flow" ON public.cash_flow_entries
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Triggers for updated_at
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_banks_updated_at
  BEFORE UPDATE ON public.banks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_bank_accounts_updated_at
  BEFORE UPDATE ON public.bank_accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_contacts_updated_at
  BEFORE UPDATE ON public.contacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_bank_movements_updated_at
  BEFORE UPDATE ON public.bank_movements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_cash_flow_entries_updated_at
  BEFORE UPDATE ON public.cash_flow_entries
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Function to handle new user creation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data ->> 'full_name');
  
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user');
  
  RETURN NEW;
END;
$$;

-- Trigger to create profile and role on signup
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Function to update account balance after movement
CREATE OR REPLACE FUNCTION public.update_account_balance()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.type = 'income' THEN
      UPDATE public.bank_accounts 
      SET current_balance = current_balance + NEW.amount
      WHERE id = NEW.account_id;
    ELSE
      UPDATE public.bank_accounts 
      SET current_balance = current_balance - NEW.amount
      WHERE id = NEW.account_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Trigger to update balance on new movement
CREATE TRIGGER update_balance_on_movement
  AFTER INSERT ON public.bank_movements
  FOR EACH ROW EXECUTE FUNCTION public.update_account_balance();

-- Insert default movement categories
INSERT INTO public.movement_categories (name, type, description) VALUES
  ('Pago de Cliente', 'income', 'Pagos recibidos de clientes'),
  ('Depósito', 'income', 'Depósitos en efectivo o transferencias'),
  ('Intereses Ganados', 'income', 'Intereses generados por inversiones'),
  ('Devolución', 'income', 'Devoluciones de pagos'),
  ('Otro Ingreso', 'income', 'Otros ingresos varios'),
  ('Pago a Proveedor', 'expense', 'Pagos realizados a proveedores'),
  ('Pago de Crédito', 'expense', 'Pagos de líneas de crédito'),
  ('Pago de Nómina', 'expense', 'Pagos de sueldos y salarios'),
  ('Pago de Impuestos', 'expense', 'Pagos de impuestos federales y locales'),
  ('Impuestos de Importación', 'expense', 'Aranceles y derechos de importación'),
  ('Comisiones Bancarias', 'expense', 'Comisiones cobradas por el banco'),
  ('Caja Chica', 'expense', 'Gastos menores de caja chica'),
  ('Servicios', 'expense', 'Pagos de servicios (luz, agua, teléfono)'),
  ('Otro Gasto', 'expense', 'Otros gastos varios');