-- Keep the Hub permission screen and the shared RBAC catalogue in sync.
-- Safe to run more than once.

INSERT INTO public.permissions (code, module, description) VALUES
  ('dashboard.view', 'Painel Principal', 'Acessar e visualizar o painel inicial'),
  ('dashboard.financial_view', 'Painel Principal', 'Visualizar faturamento e lucro no painel'),
  ('stats.view', 'Estatísticas', 'Visualizar estatísticas e relatórios de desempenho'),
  ('stats.export', 'Estatísticas', 'Exportar relatórios de métricas e vendas'),
  ('categories.view', 'Categorias', 'Visualizar categorias e segmentos'),
  ('categories.create', 'Categorias', 'Criar categorias e subcategorias'),
  ('categories.edit', 'Categorias', 'Editar categorias e seus status'),
  ('categories.delete', 'Categorias', 'Excluir categorias'),
  ('orders.edit', 'Pedidos', 'Atualizar status, rastreamento e notas de pedidos'),
  ('orders.delete', 'Pedidos', 'Cancelar pedidos'),
  ('orders.export', 'Pedidos', 'Exportar pedidos'),
  ('customers.export', 'Clientes', 'Exportar a base de clientes'),
  ('finance.manage', 'Financeiro', 'Gerenciar contas, repasses e conciliação'),
  ('mercado_pago.view', 'Mercado Pago', 'Visualizar status e credenciais de pagamento'),
  ('mercado_pago.manage', 'Mercado Pago', 'Configurar pagamentos, taxas e parcelamento'),
  ('integrations.view', 'Integrações', 'Visualizar canais conectados'),
  ('integrations.sync', 'Integrações', 'Sincronizar catálogo, estoque e preços'),
  ('integrations.manage', 'Integrações', 'Conectar e gerenciar canais'),
  ('settings.edit', 'Configurações', 'Editar configurações gerais')
ON CONFLICT (code) DO UPDATE
  SET module = EXCLUDED.module,
      description = EXCLUDED.description;

INSERT INTO public.role_permissions (role, permission_code)
SELECT role, permission_code
FROM (VALUES
  ('MASTER', 'dashboard.view'), ('MASTER', 'dashboard.financial_view'),
  ('MASTER', 'stats.view'), ('MASTER', 'stats.export'),
  ('MASTER', 'categories.view'), ('MASTER', 'categories.create'), ('MASTER', 'categories.edit'), ('MASTER', 'categories.delete'),
  ('MASTER', 'orders.edit'), ('MASTER', 'orders.delete'), ('MASTER', 'orders.export'),
  ('MASTER', 'customers.export'), ('MASTER', 'finance.manage'),
  ('MASTER', 'mercado_pago.view'), ('MASTER', 'mercado_pago.manage'),
  ('MASTER', 'integrations.view'), ('MASTER', 'integrations.sync'), ('MASTER', 'integrations.manage'),
  ('MASTER', 'settings.edit'),
  ('ADMIN', 'dashboard.view'), ('ADMIN', 'dashboard.financial_view'),
  ('ADMIN', 'stats.view'), ('ADMIN', 'stats.export'),
  ('ADMIN', 'categories.view'), ('ADMIN', 'categories.create'), ('ADMIN', 'categories.edit'), ('ADMIN', 'categories.delete'),
  ('ADMIN', 'orders.edit'), ('ADMIN', 'orders.delete'), ('ADMIN', 'orders.export'),
  ('ADMIN', 'customers.export'), ('ADMIN', 'finance.manage'),
  ('ADMIN', 'mercado_pago.view'), ('ADMIN', 'mercado_pago.manage'),
  ('ADMIN', 'integrations.view'), ('ADMIN', 'integrations.sync'), ('ADMIN', 'integrations.manage'),
  ('ADMIN', 'settings.edit')
) AS grants(role, permission_code)
ON CONFLICT (role, permission_code) DO NOTHING;

-- MASTER users have the same administration scope as ADMIN users.
DROP POLICY IF EXISTS "Hub administrators manage user permissions" ON public.user_permissions;
CREATE POLICY "Hub administrators manage user permissions"
  ON public.user_permissions
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND status = 'ACTIVE'
        AND (is_master = true OR role IN ('MASTER', 'ADMIN'))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND status = 'ACTIVE'
        AND (is_master = true OR role IN ('MASTER', 'ADMIN'))
    )
  );
