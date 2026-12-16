-- TEKNIX — bloqueio de credenciais de integração
--
-- As migrações legadas concediam FOR ALL para qualquer usuário autenticado
-- em api_keys e webhooks. Isso permitia acesso cruzado entre contas. Chaves,
-- hashes e segredos nunca devem ser lidos diretamente pelo navegador.

BEGIN;

DO $$
DECLARE
  target_table text;
  current_policy record;
BEGIN
  FOREACH target_table IN ARRAY ARRAY['api_keys', 'webhooks'] LOOP
    IF to_regclass('public.' || target_table) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', target_table);

      FOR current_policy IN
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public' AND tablename = target_table
      LOOP
        EXECUTE format('DROP POLICY %I ON public.%I', current_policy.policyname, target_table);
      END LOOP;

      -- Não há acesso direto do cliente. Operações passam por APIs de servidor
      -- que validam sessão, papel e escopo antes de usar service_role.
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', target_table);
      EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', target_table);
    END IF;
  END LOOP;
END $$;

COMMIT;
