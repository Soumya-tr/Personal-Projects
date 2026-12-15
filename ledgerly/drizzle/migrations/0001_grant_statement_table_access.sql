GRANT SELECT, INSERT, UPDATE, DELETE ON public.statements TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.transactions TO authenticated;
GRANT ALL ON public.statements TO service_role;
GRANT ALL ON public.transactions TO service_role;