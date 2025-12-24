-- Add is_approved column to profiles table
ALTER TABLE public.profiles 
ADD COLUMN is_approved boolean NOT NULL DEFAULT false;

-- Update the handle_new_user function to create notification for admins
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  admin_user RECORD;
BEGIN
  -- Insert profile with is_approved = false
  INSERT INTO public.profiles (id, email, full_name, is_approved)
  VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data ->> 'full_name', false);
  
  -- Insert default user role
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user');
  
  -- Create notification for all admin users
  FOR admin_user IN 
    SELECT user_id FROM public.user_roles WHERE role = 'admin'
  LOOP
    INSERT INTO public.notifications (user_id, type, title, message, created_by)
    VALUES (
      admin_user.user_id,
      'user_registration',
      'Nuevo usuario pendiente de aprobación',
      'El usuario ' || COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email) || ' (' || NEW.email || ') ha solicitado acceso al sistema.',
      NEW.id
    );
  END LOOP;
  
  RETURN NEW;
END;
$$;