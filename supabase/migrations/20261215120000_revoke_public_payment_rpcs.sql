-- =============================================================================
-- P0 — Confirmação de pagamento não pode ser pública
-- =============================================================================
-- `fn_confirm_checkout_payment` era SECURITY DEFINER e estava concedida a
-- `anon`. Qualquer pessoa com o UUID de uma sessão (ou criando uma via
-- `fn_create_platform_billing_session`) marcava o pedido como pago e ativava
-- módulos SaaS sem transação real.
--
-- Esta migração é idempotente e NÃO altera dados: apenas revoga privilégios.
-- Aplique com `supabase db push` ou pelo SQL Editor após revisão.
-- =============================================================================

begin;

-- 1. Confirmação de pagamento: apenas o servidor (service_role / Edge Function
--    chamada após validar o webhook do gateway) pode executar.
revoke execute on function public.fn_confirm_checkout_payment(uuid, text, text, jsonb) from public;
revoke execute on function public.fn_confirm_checkout_payment(uuid, text, text, jsonb) from anon;
revoke execute on function public.fn_confirm_checkout_payment(uuid, text, text, jsonb) from authenticated;
grant execute on function public.fn_confirm_checkout_payment(uuid, text, text, jsonb) to service_role;

-- 2. Criação de sessão de cobrança de plataforma: exige usuário autenticado
--    (o vínculo com a empresa deve ser checado na Fase 2 / seller_members).
revoke execute on function public.fn_create_platform_billing_session(uuid, text, text, jsonb, text, text) from public;
revoke execute on function public.fn_create_platform_billing_session(uuid, text, text, jsonb, text, text) from anon;
grant execute on function public.fn_create_platform_billing_session(uuid, text, text, jsonb, text, text) to authenticated, service_role;

-- 3. Orçamentos: aprovar/rejeitar não pode ser anônimo.
revoke execute on function public.fn_decision_budget(uuid, text, text) from public;
revoke execute on function public.fn_decision_budget(uuid, text, text) from anon;
grant execute on function public.fn_decision_budget(uuid, text, text) to authenticated, service_role;

revoke execute on function public.fn_create_budget_checkout_session(uuid, boolean) from public;
revoke execute on function public.fn_create_budget_checkout_session(uuid, boolean) from anon;
grant execute on function public.fn_create_budget_checkout_session(uuid, boolean) to authenticated, service_role;

-- 4. Cupons: remove a policy `FOR ALL USING (true)` que permitia a qualquer
--    usuário autenticado criar/alterar/excluir cupons. Leitura pública de
--    cupons ativos continua permitida pela policy existente.
do $$
begin
  if to_regclass('public.coupons') is not null then
    execute 'drop policy if exists "Authenticated users can manage coupons" on public.coupons';
    execute 'drop policy if exists hub_admins_manage_coupons on public.coupons';

    if to_regprocedure('public.fn_is_hub_admin()') is not null then
      execute $policy$
        create policy hub_admins_manage_coupons
          on public.coupons
          for all
          to authenticated
          using (public.fn_is_hub_admin())
          with check (public.fn_is_hub_admin())
      $policy$;
    else
      execute $policy$
        create policy hub_admins_manage_coupons
          on public.coupons
          for all
          to authenticated
          using (
            exists (
              select 1 from public.profiles p
              where p.id = auth.uid()
                and (p.is_master = true or upper(coalesce(p.role, '')) in ('MASTER', 'ADMIN'))
            )
          )
          with check (
            exists (
              select 1 from public.profiles p
              where p.id = auth.uid()
                and (p.is_master = true or upper(coalesce(p.role, '')) in ('MASTER', 'ADMIN'))
            )
          )
      $policy$;
    end if;
  end if;
end $$;

commit;
