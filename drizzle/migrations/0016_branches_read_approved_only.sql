DROP POLICY IF EXISTS "Authenticated users can view branches" ON public.branches;
CREATE POLICY "Approved users can view branches" ON public.branches
  FOR SELECT TO authenticated
  USING (public.is_approved_user(auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role));