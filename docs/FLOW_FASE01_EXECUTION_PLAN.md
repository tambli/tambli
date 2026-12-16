# FLOW — FASE 01: ESTABILIZAÇÃO E CORREÇÕES CRÍTICAS

**Repositório:** `/Volumes/ALYSON THIAGO/PROJETOS/APPS/TEKNIX`
**Referência obrigatória:** `~/Downloads/TAMBLI_AUDITORIA_MASTER_COMPLETA.md`
**Autorização:** correções críticas em ambiente local/homologação. Sem deploy em produção, sem exclusão de dados, sem migração destrutiva.
**Última atualização:** 2026-12-12

---

## 1. Hierarquia de Governança

| Nível | Aplicação | Papel |
| :--- | :--- | :--- |
| **Autoridade** | FLOW (`apps/flow`, 3000) | Governa o ecossistema, RBAC central, operação de marketplaces externos. |
| **Operação** | HUB (`apps/hub`, 5174) | Administra a loja própria, catálogo, pedidos, financeiro, publicações e vendedores. |
| **Compradores** | SITE (`apps/site`, 5173) + Play (`apps/play`, 5176) | Vitrine, conta, sacola e checkout. |
| **Vendedores** | MARKETPLACE (`apps/marketplace`, 5177) | Portal do vendedor multi-tenant. |

Skills de governança: `flow-master-architect` (master) → `hub-operations`, `marketplace-specialist`, `commerce-specialist`, `catalog-engine`, `design-system-guardian`, `automation-integration`, `security-guardian`, `qa-release-guardian`.

---

## 2. Plano Rastreável de Execução

Legenda de status: `CONCLUÍDO` · `EM ANDAMENTO` · `PENDENTE` · `BLOQUEADO`

| # | Tarefa | Prioridade | Aplicação | Dependências | Agente | Arquivos principais | Status | Testes / Evidências |
| :-- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 01.1 | MASTER reconhecido no middleware do FLOW | P0 | FLOW | — | master | `apps/flow/src/utils/supabase/middleware.ts` | **CONCLUÍDO** | `isAdminOrMaster()` cobre `is_master`, `MASTER`, `ADMIN`; rota `/users` liberada para MASTER. |
| 01.2 | MASTER recebe todas as permissões | P0 | FLOW | 01.1 | master | `apps/flow/src/lib/permissions.ts`, `permissions-context.tsx` | **CONCLUÍDO** | `getUserPermissions` concede o conjunto completo para MASTER/ADMIN; `isAdmin` inclui MASTER. |
| 01.3 | Liberar recuperação de senha no middleware | P1 | FLOW | 01.1 | master | `middleware.ts` | **CONCLUÍDO** | `/esqueci-senha` e `/redefinir-senha` na allowlist. |
| 01.4 | Troca de `code`/`token_hash` por sessão (PKCE) | P1 | FLOW | 01.3 | master | `src/app/auth/callback/route.ts`, `esqueci-senha/ForgotPasswordForm.tsx`, `redefinir-senha/ResetPasswordForm.tsx` | **CONCLUÍDO** | Callback server-side grava cookies; formulários tratam `code`/`token_hash`. |
| 01.5 | Guarda server-side da página `/users` | P0 | FLOW | 01.2 | master | `src/app/(admin)/users/page.tsx` | **CONCLUÍDO** | Bloqueia quem não é `is_master`/MASTER/ADMIN. |
| 02.1 | Skill master `flow-master-architect` | P1 | Governança | — | master | `.agents/skills/flow-master-architect/SKILL.md` | **CONCLUÍDO** | Já existente; referencia as 8 skills especializadas. |
| 02.2 | Skills especializadas restantes | P1 | Governança | 02.1 | docs-agent | `.agents/skills/{design-system-guardian,automation-integration,security-guardian,qa-release-guardian}/SKILL.md` | **CONCLUÍDO** | 4 skills criadas no formato oficial, subordinadas a `flow-master-architect`, sem duplicar as existentes. |
| 03.1 | Recalcular preço/estoque/status no servidor | P0 | SITE/HUB | — | master | `apps/hub/supabase/functions/integrations-proxy/index.ts` | **CONCLUÍDO** | `create_order` reconstrói itens do catálogo, valida estoque/published/ACTIVE, gera `order_number`, ignora preço do cliente. |
| 03.2 | Remover Edge Function legada `create-order` | P0 | HUB | 03.1 | master | `apps/hub/supabase/functions/create-order/` | **CONCLUÍDO** | Sem referências no código; removida para eliminar superfície com `service_role` sem auth. |
| 03.3 | Remover `sql-exec` | P0 | HUB | — | master | `apps/hub/supabase/functions/sql-exec/` | **CONCLUÍDO** | Função removida do repositório. |
| 03.4 | HMAC `x-signature` no webhook Mercado Pago | P0 | HUB | — | master | `apps/hub/supabase/functions/mercadopago-webhook/index.ts` | **CONCLUÍDO** | Valida HMAC-SHA256 do manifest `id/request-id/ts`; fail-closed sem secret; não marca pago sem confirmação server-to-server. |
| 03.5 | RLS lockdown Marketplace/Compass | P0 | Supabase | 03.5-dep | master | `supabase/migrations/20261212211000_lockdown_marketplace_and_compass_rls.sql` | **CÓDIGO PRONTO / APLICAÇÃO CONDICIONADA** | Remove `USING (true)`/`anon`; deve ser aplicada junto com a Fase 2 (`seller_members`), pois `seller_id` é id de negócio e não `auth.uid()`. |
| 03.6 | Proteger rotas `/api/*` abertas do FLOW | P0 | FLOW | — | flow-api-agent | `apps/flow/src/app/api/**` | **CONCLUÍDO** | 25 arquivos atualizados; `requireStaff()` nas rotas internas, webhooks públicos preservados, crons fail-closed, fallbacks de credencial removidos; `tsc --noEmit` exit 0. |
| 03.7 | Isolamento de vendedor no `MarketplaceAuthContext` | P0 | MARKETPLACE | 03.5 | master | `apps/marketplace/src/core/auth/MarketplaceAuthContext.tsx` | **PARCIAL** | Sessão Supabase é fonte primária e cache é validado por `user.id`; ainda falta vínculo relacional `auth.uid() → seller_id` e RLS por seller. |
| 03.8 | SITE lê catálogo do Supabase (sem dev-only) | P0 | SITE | — | master | `apps/site/src/services/products.ts` | **CONCLUÍDO** | Supabase `storefront_products` é fonte primária; `unified_products.json` e `localStorage` só em `import.meta.env.DEV`. |
| 03.9 | Remover linha digitável de boleto hardcoded | P0 | SITE | — | master | `apps/site/src/services/checkout.ts` | **CONCLUÍDO** | Fallback fictício removido; UI trata pendência. |
| 03.10 | Reconciliar view `storefront_products` | P0 | SITE/Supabase | 03.8 | master | `supabase/migrations/20261212220000_reconcile_storefront_products_view.sql`, `apps/site/src/services/products.ts`, `scripts/{prerender-seo,generate-sitemaps}.mjs` | **CONCLUÍDO (código) / PENDENTE (aplicar)** | Banco real expõe view achatada; SITE agora lê `select('*')` e normaliza os dois formatos. Migration recria o contrato canônico. Build do SITE OK. |
| 03.11 | Autorização de staff nas APIs fiscais da raiz | P0 | API Vercel | — | master | `api/_auth.ts` | **CONCLUÍDO** | Antes só validava sessão (qualquer cliente podia emitir/cancelar NF-e) e aceitava anon key; agora exige `SUPABASE_SERVICE_ROLE_KEY`, status ACTIVE e papel MASTER/ADMIN/GERENTE/is_master. |
| 03.12 | Cron de carrinho abandonado fail-closed | P1 | API Vercel | — | master | `api/cron/abandoned-cart.ts` | **CONCLUÍDO** | `CRON_SECRET` obrigatório e remoção do fallback para anon key. |
| 03.13 | Isolamento no login do Portal do Vendedor | P0 | MARKETPLACE | 03.7 | master | `apps/marketplace/src/core/auth/MarketplaceAuthContext.tsx` | **CONCLUÍDO (mitigação)** | Login não atribui mais o vendedor "TEKNIX" por padrão; `demoLogin` restrito a `import.meta.env.DEV`. |
| 04.1 | Preservar identidade visual e layout | P0 | Todas | — | master | — | **CONCLUÍDO** | Nenhuma alteração de layout/tokens nesta fase. |
| 05.1 | Fonte oficial por domínio | P1 | Todas | 03.5 | master | `docs/FLOW_FASE01_EXECUTION_PLAN.md` | **EM ANDAMENTO** | Catálogo → Supabase; pedidos → `store_orders`/`store_order_items`; auth → Supabase Auth. |
| 07.1 | Gates de qualidade (typecheck/build) | P0 | Todas | — | qa-agent | — | **CONCLUÍDO (Fase 1)** | FLOW: `tsc --noEmit` exit 0 + `next build --webpack` OK (proxy/middleware compilado). SITE: build OK. HUB: `tsc --noEmit` exit 0. MARKETPLACE: `tsc --noEmit` exit 0. |
| 09.1 | Plano central rastreável | P1 | Governança | — | master | este documento | **CONCLUÍDO** | Mantido durante a execução. |

---

## 3. Fonte Oficial de Dados por Domínio

| Domínio | Fonte oficial | Fontes proibidas em produção |
| :--- | :--- | :--- |
| Identidade / sessão | Supabase Auth + `profiles` (`role`, `is_master`, `status`) | `localStorage` de identidade, listas de e-mails hardcoded |
| Catálogo público | Supabase `products` + `product_store_metadata` + view `storefront_products` | `unified_products.json` (dev-only), `marketplaceCoreService` |
| Pedidos da loja própria | `store_orders` + `store_order_items` (Edge Function `integrations-proxy`) | `localStorage` |
| Pagamentos | Mercado Pago (server-to-server) + `webhook_events` idempotente e assinado | status enviado pelo cliente |
| Estoque | `products.stock` + `deduct_central_stock_atomic` (FLOW como SSOT) | estoque informado no payload do cliente |
| Vendedores / ofertas | Supabase (a ser migrado de `marketplace_store_state`) | `localStorage` (`tmk_auth_seller`, seeds) |

---

## 4. Bloqueadores Restantes

| Prioridade | Bloqueador | Motivo | Próximo passo |
| :--- | :--- | :--- | :--- |
| P0 | Divergência de projeto Supabase entre ambientes | `apps/site/.env` e `apps/flow/.env.local` apontam para `iyfdahsdvmqcwlnygyuc.supabase.co`; `.env.production.local` e a `SUPABASE_SERVICE_ROLE_KEY` da raiz apontam para `ykgprfzfnffooqmfbeox.supabase.co`. Requisições com a service role disponível retornam 401 no projeto usado pelo SITE. | Consolidar um único projeto por ambiente e validar chaves antes de qualquer teste E2E. |
| P0 | Aplicar migrations de RLS e da view em homologação | Código pronto, banco ainda não migrado | Revisar SQL e aplicar via Supabase CLI/CI em homologação. |
| P0 | Vínculo relacional `auth.uid() → seller_id` | Sem tabela `sellers`/`seller_members` com RLS por seller, isolamento real do Marketplace é parcial | Fase 2: schema relacional + RLS. |
| P0 | Split real Mercado Pago / carrinho multi-vendedor | Requer OAuth por vendedor e `marketplace_fee` | Frente 2 (não bloqueia loja própria). |
| P1 | Webhooks Amazon/Magalu/Shopee/`[marketplace]` sem assinatura | Persistem evento sem validar origem | Configurar segredo por canal e validar HMAC. |
| P1 | `api/cron/abandoned-cart.ts` fail-open | Só valida `CRON_SECRET` se a env existir e faz fallback para anon key | Aplicar o mesmo padrão fail-closed do FLOW. |
| P1 | Divergência RBAC `MANAGER` vs `GERENTE` em `@teknix/permissions` | Pacote legado usa papéis em inglês | Unificar vocabulário no pacote. |
| P1 | Crons `refresh-tokens` / `sync-ml-fees` / `sync-ml-shipping` | Tokens/taxas ainda simulados | Implementar OAuth real com `service_role` e segredo obrigatório. |
| P2 | `StorePage` público e devoluções em `localStorage` | Superfície do Marketplace multivendedores | Desativar/ocultar até Frente 2, conforme §21.7 da auditoria. |

---

## 5. Regras de Autonomia e Aprovação

**Executar sem pedir aprovação:** correções reversíveis dentro do escopo autorizado (auth, RLS de homologação, proteção de rotas, remoção de fallbacks de segredo, refatoração interna sem mudança de layout/contrato público).

**Exigir aprovação:** deploy em produção, migração de produção, alteração financeira (split/comissões), exclusão de dados, alterações estruturais irreversíveis.

---

## 6. Evidências de Validação

- **FLOW:** `npx tsc --noEmit` → exit 0; `next build --webpack` → OK (Proxy/Middleware compilado).
- **SITE:** `pnpm --filter @tambli/site build` → OK, incluindo pré-render SEO sem erro de schema.
- **HUB:** `npx tsc --noEmit` → exit 0.
- **MARKETPLACE:** `npx tsc --noEmit` → exit 0.
- **Skills:** 9 skills especializadas + master presentes em `.agents/skills/`.
- **Edge Functions:** revisão estática (Deno não instalado localmente). Validar em homologação com `MERCADOPAGO_WEBHOOK_SECRET` configurado.
- **Banco:** view `storefront_products` real divergente das migrations; reconciliação criada e SITE tornado tolerante aos dois formatos.
- **Variáveis obrigatórias em homologação:** `MERCADOPAGO_WEBHOOK_SECRET`, `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` (do mesmo projeto do app), `MERCADOLIVRE_CLIENT_SECRET`.

---

## 7. Varredura Completa (15/12/2026)

Relatório detalhado: [`docs/SYSTEM_SWEEP_REPORT.md`](./SYSTEM_SWEEP_REPORT.md).

### Bloqueador atual
As envs de `flow`, `hub`, `site` e `play` foram sobrescritas para o projeto `iyfdahsdvmqcwlnygyuc` (homologação: 0 produtos, 0 pedidos, faturas “Teste de Unicidade”). A loja real está em `ykgprfzfnffooqmfbeox` (13 páginas publicadas, 12 categorias). Não há `service_role` válida do `ykg` no repositório e o CLI Supabase não está autenticado. **Aguardando confirmação do projeto oficial e da chave para restaurar as envs.**

### P0 corrigidos nesta rodada
- `apps/flow/src/app/actions/colaboradores.ts` e `apps/flow/src/app/(admin)/sistema/permissoes/actions.ts`: `requireAdmin()` + allowlist de cargos.
- `api/payments/mercadopago.ts`: `requireStaffAuth()`.
- `api/notifications/send-email.ts`: allowlist de origem, rate limit e validação.
- `api/webhooks/focus-nfe.ts`: fail-closed sem segredo.
- Webhooks Amazon/Magalu/Shopee/TikTok/genérico: HMAC fail-closed via `apps/flow/src/lib/webhook-signature.ts`.
- `apps/flow/src/app/oauth/melhor-envio/callback/route.ts`: `state` obrigatório.
- Play: removida confirmação de pagamento no cliente, botão “Confirmar Pagamento” e QR enviado a terceiros; Pix agora é criado server-side.
- `integrations-proxy`: removida chave Pix pessoal hardcoded e o fallback de BR Code falso.
- `apps/hub/src/hooks/usePermissions.ts`: default deny.
- Migração criada (não aplicada): `supabase/migrations/20261215120000_revoke_public_payment_rpcs.sql`.

### Segredos obrigatórios antes do próximo deploy
`AMAZON_WEBHOOK_SECRET`, `MAGALU_WEBHOOK_SECRET`, `SHOPEE_WEBHOOK_SECRET`, `TIKTOK_SHOP_APP_SECRET`, `MARKETPLACE_WEBHOOK_SECRET`, `FOCUS_NFE_WEBHOOK_AUTH_SECRET`.

### Gates
`tsc --noEmit` exit 0 em flow, hub, site, play e marketplace.

