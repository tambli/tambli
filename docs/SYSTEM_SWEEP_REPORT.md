# Varredura Completa do Sistema — Tambli / TEKNIX

**Data:** 15/12/2026
**Escopo:** `apps/flow`, `apps/hub`, `apps/site`, `apps/play`, `apps/marketplace`, `apps/developers`, `api/` (Vercel), `apps/hub/supabase/functions` (Edge), `packages/`, migrações SQL e configuração de ambiente.
**Modo:** somente leitura na investigação; correções aplicadas apenas onde o risco era inequívoco e não dependia do banco oficial.

---

## 1. Resumo executivo

| Área | Situação |
|---|---|
| **Projeto Supabase** | ⛔ **Bloqueador.** As envs de todos os apps apontam para `iyfdahsdvmqcwlnygyuc` (homologação, 0 produtos, 0 pedidos), mas a loja real está em `ykgprfzfnffooqmfbeox` (13 páginas publicadas, 12 categorias, produtos reais). Não existe chave `service_role` válida do `ykg` no repositório. |
| **Login FLOW/HUB** | ⛔ Bloqueado pelo item acima: a senha do usuário MASTER do `iyfd` é desconhecida e o `ykg` exige a chave correta. |
| **Segurança P0** | ✅ 10 correções aplicadas (Server Actions, confirmação de pagamento no cliente, Pix com chave pessoal, webhooks fail-closed, endpoints públicos). |
| **Segurança P0 pendente** | ⚠️ Migração de `REVOKE` dos RPCs de pagamento criada, **não aplicada**. OAuth ML sem `state`. Segredos `VITE_*` no bundle do site. |
| **Qualidade de frontend** | ⚠️ 60+ achados P1/P2 (links `localhost` em produção, mocks/localStorage em fluxos comerciais, rotas órfãs, estados de erro ausentes). |
| **Build/Typecheck** | ✅ `tsc --noEmit` exit 0 em flow, hub, site, play e marketplace. |

**Conclusão:** o sistema **não está pronto para vendas reais** até que (a) o projeto Supabase oficial seja confirmado e as chaves restauradas, (b) a migração de pagamento seja aplicada e (c) os segredos dos webhooks sejam configurados antes do próximo deploy.

---

## 2. Bloqueador nº 1 — projeto Supabase divergente

### Evidência

| Projeto | Conteúdo verificado | Situação |
|---|---|---|
| `ykgprfzfnffooqmfbeox` | 13 `pages` publicadas (ex.: “Microfone Lapela A'Gold MCF-38D”), 12 `store_categories`, 2 `ads`, 1 `blog_post`; histórico de 7 produtos e 88 pedidos | **Loja real** |
| `iyfdahsdvmqcwlnygyuc` | 1 `profiles` (MASTER `alisonsilvathiago@gmail.com`), 0 `products`, 0 `store_orders`, 0 `pages`; 10 `fiscal_invoices` com `order_id = test-unique-check-001`, natureza “Teste de Unicidade”, ambiente `homologacao` | **Homologação** |

### Causa provável
`apps/flow/.env.local` contém o bloco `# Created by Vercel CLI` + `VERCEL_OIDC_TOKEN` e foi gravado em 14/12 23:31. Um `vercel env pull` sobrescreveu as variáveis locais com os valores do projeto Vercel, que apontam para `iyfd`.

### Agravantes do `iyfd`
- `storefront_products` responde **403 `permission denied for view`** até com `service_role` → catálogo do SITE quebra.
- `store_categories`, `sellers` e `marketplace_store_state` respondem **403** (`GRANT` ausente) → HUB/Marketplace quebram.
- `DATABASE_URL` aponta para `db.iyfd...` com senha placeholder.
- Não há `SUPABASE_ACCESS_TOKEN` no ambiente e o CLI não está autenticado → impossível puxar chaves via Management API.

### O que falta para desbloquear
1. Confirmar qual projeto é o oficial.
2. Fornecer a **secret/service_role key** do projeto oficial (Dashboard → Project Settings → API Keys).
3. Restaurar as envs dos 5 apps + `packages/supabase/client.ts` e reiniciar os dev servers.

> Enquanto isso, **nenhuma env foi alterada** para evitar apontar a loja para o banco errado.

---

## 3. Correções P0 aplicadas nesta varredura

| # | Risco | Arquivo | Correção |
|---|---|---|---|
| 1 | Server Action criava/alterava/excluía usuários do Auth com `service_role` **sem autenticação** | `apps/flow/src/app/actions/colaboradores.ts` | `requireAdmin()` no início de `createColaborador`, `updateColaborador` e `deleteColaborador` + allowlist de cargos |
| 2 | Server Action criava conta com papel arbitrário sem sessão | `apps/flow/src/app/(admin)/sistema/permissoes/actions.ts` | `requireAdmin()` + validação de cargo e de env do Supabase |
| 3 | Endpoint criava Pix e consultava pagamentos de terceiros sem auth | `api/payments/mercadopago.ts` | `requireStaffAuth()` obrigatório |
| 4 | Endpoint de e-mail aberto (spam/phishing com domínio oficial) | `api/notifications/send-email.ts` | Allowlist de `Origin`, rate limit por IP, validação de e-mail e limites de tamanho |
| 5 | Webhook fiscal **fail-open** (forjava NF-e autorizada) | `api/webhooks/focus-nfe.ts` | 503 sem `FOCUS_NFE_WEBHOOK_AUTH_SECRET`, 401 sem assinatura |
| 6 | Webhooks Amazon/Magalu/Shopee/TikTok/genérico sem assinatura | `apps/flow/src/app/api/webhooks/**` + `apps/flow/src/lib/webhook-signature.ts` | HMAC-SHA256 fail-closed, comparação `timingSafeEqual`, 503 sem segredo |
| 7 | Callback OAuth Melhor Envio aceitava `state` ausente | `apps/flow/src/app/oauth/melhor-envio/callback/route.ts` | `state` obrigatório |
| 8 | Play confirmava pagamento no clique do cliente (`fn_confirm_checkout_payment`) | `apps/play/src/App.tsx`, `PixPayment.tsx`, `playSessionService.ts` | Removidos `handleConfirmPayment`, botão “Confirmar Pagamento” e `confirmPayment` |
| 9 | Pix gerado localmente com **chave pessoal hardcoded** e fallback falso | `apps/hub/supabase/functions/integrations-proxy/index.ts`, `apps/play/src/providers/MercadoPagoAdapter.ts` | Pix criado server-side no gateway; falha fechada sem token; removido BR Code falso |
| 10 | Fallback de permissões promovia qualquer autenticado a ADMIN/MASTER | `apps/hub/src/hooks/usePermissions.ts` | Default deny (`VIEWER`, sem permissões) |

### Migração criada (não aplicada)
`supabase/migrations/20261215120000_revoke_public_payment_rpcs.sql`
- `REVOKE` de `fn_confirm_checkout_payment` para `anon`/`authenticated` (só `service_role`).
- `REVOKE` de `fn_create_platform_billing_session` e `fn_decision_budget` para `anon`.
- Remove `coupons FOR ALL USING (true)` e cria policy restrita a `fn_is_hub_admin()`.

### Ação obrigatória antes do deploy
Configurar os segredos que agora são exigidos (fail-closed):

```
AMAZON_WEBHOOK_SECRET
MAGALU_WEBHOOK_SECRET
SHOPEE_WEBHOOK_SECRET
TIKTOK_SHOP_APP_SECRET
MARKETPLACE_WEBHOOK_SECRET
FOCUS_NFE_WEBHOOK_AUTH_SECRET
```

Sem eles, os webhooks respondem **503** por design.

---

## 4. Segurança — pendências P0/P1

| Prioridade | Arquivo | Problema | Correção sugerida |
|---|---|---|---|
| P0 | `apps/play/src/App.tsx` + migração `043` | RPC de confirmação de pagamento continua concedida a `anon` até a migração ser aplicada | Aplicar `20261215120000_revoke_public_payment_rpcs.sql` |
| P1 | `apps/flow/src/app/api/auth/mercadolivre/callback/route.ts` | Callback sem `state`/CSRF e sem sessão staff | Gerar `state` assinado no authorize e validar no callback |
| P1 | `api/oauth/melhor-envio/authorize.ts` + `callback.ts` | Fluxo OAuth público grava credenciais | Exigir sessão staff e amarrar `state` ao usuário |
| P1 | `apps/site/src/services/notifications.ts`, `checkoutEmail.ts`, `roteia.ts` | `VITE_BREVO_API_KEY` e `VITE_ROTEIA_API_KEY` embutidas no bundle público | Mover envio/LLM para rota server-side |
| P1 | `apps/flow/src/app/(admin)/pedidos/actions.ts`, `marketplaces/actions.ts`, `users/actions.ts` | Actions sem checagem de papel | `requireStaff()` / `requireAdmin()` |
| P1 | `apps/flow/src/app/api/system/security-health/route.ts` | Qualquer sessão acessa diagnóstico; segredo de teste hardcoded | `requireStaff()` + remover segredo |
| P1 | `apps/hub/supabase/migrations` (marketplace/compass) | RLS `USING (auth.uid() IS NOT NULL)` | Restringir por dono após `seller_members` |
| P1 | `apps/hub/supabase/functions/integrations-proxy` | `seller_id` fixo em algumas rotas | Isolamento real por vendedor (Frente 2) |
| P2 | `apps/flow/src/lib/require-staff.ts`, `api/_auth.ts` | Comparações de papel já normalizadas; SQL ainda usa `status = 'ACTIVE'` case-sensitive | Padronizar `upper()` no banco |
| P2 | `apps/site/src/components/TambliHeader.tsx` | `user_metadata.is_master` usado como atalho admin | Usar `profiles`/`app_metadata` |
| P2 | `api/payments`, `api/notifications`, checkout público | Sem rate limit de gateway | Rate limit por IP no WAF/Upstash |

---

## 5. Integridade de rotas e navegação (P1)

| App | Arquivo:linha | Problema |
|---|---|---|
| site | `apps/site/src/App.tsx:180` | `isNewsRoute` captura `/blog` antes das `Routes` → rotas de blog inalcançáveis |
| site | `apps/site/src/App.tsx:393` | Rota `/:slug` antes do catch-all captura páginas CMS de um segmento |
| site | `apps/site/src/App.tsx:158` | `CheckoutEntryTransition` força 4 s de espera em toda entrada no checkout |
| site | `OrderLookup.tsx:97` | `?demo=1` retorna pedido fictício inclusive em produção |
| site | `ProductLineupGallery.tsx:68`, `MarketplaceHome.tsx:143` | Links para `/ferramentas/demo-1..4` (404) |
| hub | `HubLayout.tsx:599-600,999` | Links fixos para `localhost:5177`, `localhost:5178`, `localhost:3000` |
| hub | `App.tsx:47,72` | `BusinessDetails`/`MarketingHub` sem rota; sem catch-all `*` |
| hub | `PagesList.tsx:213` | Editar página navega para rota que redireciona ao dashboard |
| hub | `MarketplaceChannelHub.tsx:254` | `<a href="/ao-vivo">` não existe no HUB |
| flow | `(admin)/stock/page.tsx:96` | Link `/products/${id}` inexistente (rota é `/produtos/${id}`) |
| flow | `components/Header.tsx:662`, `Sidebar.tsx:188` | `localhost:5174` e `href="/"` (que redireciona ao dashboard) |
| play | `App.tsx:54` | `return` condicional antes de hooks (`useEffect`) → risco de “Rendered more/fewer hooks” |
| marketplace | `MarketplaceLoginView.tsx:49` | Botões sociais chamam `demoLogin` e navegam mesmo sem sessão |

---

## 6. Mocks, seeds e `localStorage` em fluxo comercial (P1)

| App | Arquivo | Problema |
|---|---|---|
| marketplace | `packages/core/src/marketplace/service.ts:509` | Estado em `localStorage` com `INITIAL_SELLER`, `INITIAL_PRODUCTS`, `INITIAL_ORDERS`, `INITIAL_FINANCIAL` |
| marketplace | `dashboard/DashboardView.tsx:24` | `SELLER_ID = 'seller-teknix-001'` fixo |
| marketplace | `services/marketplaceService.ts:56` | `salesCount: 142`, `rating: 4.9` hardcoded |
| hub | `pages/SettingsHub.tsx:120` | Salva configurações só em `localStorage` |
| hub | `components/FeaturedProducts.tsx:9` | `mockProducts` como default |
| hub | `contexts/InternalChatContext.tsx:254` | `demo_user_active` → “Admin Demo Teknix” MASTER |
| site | `components/ProductReviewsAndQA.tsx:32` | Avaliações/perguntas em `localStorage` com `verified: true` |
| site | `components/StockNotifyModal.tsx:65` | Notificação de estoque só local |
| site | `components/StorefrontProductCard.tsx:84` | Rating “fictício” por seed do id |
| developers | `App.tsx:20` | `MOCK_TENANTS` e apps em `localStorage` |
| play | `App.tsx:138` | `handleCreateTestBilling` usa primeira empresa do banco e cliente fictício |

---

## 7. Estados de UI e acessibilidade (P2)

- `site/pages/Home.tsx:35,41` e `StorefrontHome.tsx:210,238,526`: erros só em `console.error`, sem estado visível.
- `marketplace/produtos/ProdutosView.tsx:55,59,84`: `.catch(() => {})` engole erros.
- `hub/pages/FinanceOverview.tsx`: sem loading/erro/vazio explícitos.
- Botões só com ícone sem `aria-label`: `GlobalHeaderRenderer.tsx:526,566,636,677,728,776,826`, `ReceiptModal.tsx:53`, `ShipmentsList.tsx:455`, `AdsList.tsx:610,910`.
- Tabela do `NovoProdutoWizard.tsx` sem wrapper de overflow em 360 px.

---

## 8. Consistência visual (P2)

Maiores ofensores de cor hardcoded fora dos tokens:

| Arquivo | Ocorrências |
|---|---|
| `apps/hub/src/pages/PageEditor.tsx` | 569 hex no TSX + 492 no CSS |
| `apps/site/src/components/WidgetRenderer.tsx` | 547 hex |
| `apps/flow/src/components/ProductDetailClient.tsx` | 391 classes `[#hex]` |
| `apps/site/src/pages/Checkout.tsx` | 51 hex + 340 no CSS |
| `apps/hub/src/components/editor/Inspector.tsx` | 374 hex |
| `apps/hub/src/pages/ProductForm.tsx:1494` | `isPrimary ? '#1D5EFF' : '#1D5EFF'` (ramos iguais) |

---

## 9. Ambiente e configuração

| Item | Situação |
|---|---|
| `.env` versionados no git | ✅ Nenhum (só `.env.example`) |
| `.gitignore` | ✅ Cobre `.env*` |
| `apps/flow/.env.local` | ⛔ Aponta para `iyfd`; `SUPABASE_SERVICE_ROLE_KEY` é `sb_secret_...` válida só no `iyfd` |
| `apps/hub/.env`, `apps/site/.env`, `apps/play/.env` | ⛔ Apontam para `iyfd` |
| `packages/supabase/client.ts` | Fallback em `ykg` (divergente das envs) |
| `DATABASE_URL` | ⛔ `db.iyfd...` com senha placeholder |
| Supabase CLI | Linkado em `ykg`, sem access token → não puxa chaves |
| `api/` (Vercel) | Sem `tsconfig` próprio; typecheck manual não configurado |
| Edge Functions | Deno não instalado → revisão apenas estática |
| Dev servers | flow 3000, site 5173, hub 5174, play 5176 ativos; marketplace 5177 não sobe |

---

## 10. Próximos passos recomendados (ordem)

1. **Confirmar o projeto Supabase oficial** e fornecer a `service_role` key.
2. Restaurar envs dos 5 apps + `packages/supabase/client.ts`; reiniciar dev servers; validar login FLOW → `/dashboard` e HUB → `/hub`.
3. Aplicar `20261215120000_revoke_public_payment_rpcs.sql` no projeto oficial.
4. Configurar os 6 segredos de webhook antes do próximo deploy.
5. Corrigir `isNewsRoute` (site) e o `return` antes de hooks (play) — ambos quebram funcionalidade.
6. Remover mocks/`localStorage` de marketplace, SettingsHub e avaliações do site.
7. Substituir links `localhost` por envs (`VITE_SITE_URL`, `VITE_HUB_URL`, `VITE_MARKETPLACE_URL`, `VITE_FLOW_URL`).
8. Frente 2: `seller_members`, RLS por vendedor, Buy Box, carrinho multi-vendedor e split Mercado Pago.

---

## 11. Evidências de verificação

- `tsc --noEmit` exit 0 em `apps/flow`, `apps/hub`, `apps/site`, `apps/play`, `apps/marketplace`.
- Smoke HTTP: `200` em `localhost:3000/login`, `localhost:5173/`, `localhost:5174/login`, `localhost:5176/`; `000` em `localhost:5177/` (marketplace não está rodando).
- Consultas REST ao `iyfd` com `service_role`: `products` 0, `store_orders` 0, `pages` 0, `profiles` 1, `fiscal_invoices` 10 (todas de teste).
- Consultas REST ao `ykg` com a anon key encontrada em `.vercel/.env.preview.local`: `pages` 13, `store_categories` 12, `ads` 2, `blog_posts` 1.
