# Auditoria Completa do Ecossistema Flow Hub — Tambli

**Data da Auditoria:** 10/12/2026  
**Escopo:** Investigação técnica, funcional e operacional 100% somente leitura sobre o código-fonte real do monorepo Tambli (`apps/flow`, `apps/hub`, `apps/site`, `apps/play`, `api/`, `packages/`, `supabase/` e `scripts/`).  
**Regra de Segurança:** Nenhuma senha, token, chave privada ou credencial foi exposta neste documento.

---

## 1. Resumo Executivo

O ecossistema **Tambli** é um monorepo moderno (`pnpm@9.15.0` + `Turborepo`) composto por **4 aplicações oficiais** (`apps/flow`, `apps/hub`, `apps/site`, `apps/play`), **9 funções serverless na raiz (`api/`)**, **4 Edge Functions no Supabase** e **20 pacotes compartilhados em `packages/`**, sustentados por **Supabase (PostgreSQL + Auth + Realtime + Storage)** e hospedagem **Vercel**.

### Veredito Técnico Real
- **Pontos Fortes:**
  - Separação clara de domínios (`Flow` = marketplaces, `Hub` = administração loja própria + Page Builder, `Site` = loja pública, `Play` = checkout).
  - Motor de **Mercado Livre** no `Flow` bem estruturado (OAuth + refresh com mutex single-flight, webhooks com idempotência, sincronização de pedidos/catálogo/perguntas/mensagens e geração de etiquetas).
  - Motor de **estoque atômico** (`deduct_central_stock_atomic`) e propagação multicanal no `Flow`.
  - **Page Builder** completo no `Hub` + pré-renderização SEO e sitemaps no `Site`.
  - Integração real com **Focus NFe** (`api/fiscal/*` + webhook) e **Melhor Envio** (OAuth + webhook HMAC-SHA256).
  - Barramento em tempo real `TambliEcosystemBus` (`packages/core/src/ecosystemBus.ts`) conectando os 4 apps via Supabase Realtime Broadcast.
- **Pontos Críticos que Exigem Ação Imediata Antes de Escalar:**
  1. **Vulnerabilidades de Segurança Críticas:** endpoints fiscais/internos na raiz (`api/fiscal/emit.ts`, `cancel.ts`, `receipt.ts`, `api/internal/migrate-fiscal.ts`) e `api/webhooks/outbound-test.ts` (risco SSRF) **sem autenticação**; crons `/api/cron/sync-orders` e `/api/cron/refresh-tokens` sem `CRON_SECRET`; fail-open de permissões no `Hub` (`usePermissions.ts`); `api/internal/migrate-fiscal.ts` abrindo RLS público (`USING (true)`).
  2. **Automações e Pagamentos Simulados/Mascarados:** `/api/cron/refresh-tokens` é 100% simulado; `sync-ml-fees` e `sync-ml-shipping` gravam dados mockados; `apps/play` (`MercadoPagoAdapter.ts`) e `packages/payments` são simulados; `EdgeProxy.ts` no `Hub` mascara falhas retornando `status: 'connected'`.
  3. **Integrações de Outros Marketplaces Incompletas:** Shopee, Amazon, Magalu e TikTok Shop são apenas classes *stub* vazias + webhooks que apenas gravam log sem sincronizar pedidos/estoque.
  4. **Ausência de Filas/Cache Persistente:** rate limiting, reservas de estoque em `packages/inventory` e idempotência em memória (`Map`) perdem estado em ambiente serverless na Vercel.

---

## 2. Inventário Completo do Sistema

### 2.1 Aplicações Oficiais do Monorepo

| App | Diretório | Porta Local | Framework / Stack | Responsabilidade |
| :--- | :--- | :--- | :--- | :--- |
| **Tambli Flow** | `apps/flow/` | `3000` | Next.js `16.3.1` (App Router), React `19.2.8`, Tailwind `4`, Recharts, `pg`, `@vercel/functions` | Operação de marketplaces, estoque central, pedidos, expedição, precificação e financeiro operacional |
| **Tambli Hub** | `apps/hub/` | `5174` | Vite `8.2.2`, React `19.2.8`, React Router `7.18.2`, `jspdf`, `xlsx` | Administração da loja própria, catálogo, Page Builder, Ads, Blog, fiscal, governança multi-tenant |
| **Tambli Site** | `apps/site/` | `5173` | Vite `8.2.2`, React `19.2.8`, React Router, SEO Prerender | E-commerce público, vitrine, busca, frete, sacola, checkout e área do cliente |
| **Tambli Play** | `apps/play/` | `5176` | Vite `8.2.2`, React `19.2.8` | Checkout universal / links de pagamento |

### 2.2 Inventário de Páginas e Módulos

#### `apps/flow` (97 rotas: 7 públicas/auth + 90 administrativas)
- **Auth/Públicas (7):** `/`, `/login`, `/login/welcome`, `/esqueci-senha`, `/redefinir-senha`, `/auth/signout`, `/access-denied`.
- **Dashboard & Monitoramento:** `/dashboard`, `/ao-vivo`, `/monitor-ao-vivo`, `/operacao`, `/atividades`, `/conversas`, `/notifications`.
- **Pedidos, Vendas & Expedição:** `/pedidos`, `/pedidos/[id]`, `/pedidos/[id]/etiqueta`, `/pedidos/[id]/nota`, `/orders`, `/orders/new`, `/orders/[id]`, `/vendas`, `/vendas/[id]`, `/sales`, `/sales/new`, `/sales/[id]`, `/picking`, `/etiquetas`, `/shipping`.
- **Produtos & Catálogo:** `/produtos`, `/produtos/[id]`, `/produtos/[id]/editar`, `/produtos/publicacao`, `/products`, `/products/new`.
- **Estoque, Compras & Fornecedores:** `/estoque`, `/stock`, `/conferencia`, `/compras`, `/purchases`, `/purchases/new`, `/purchases/[id]`, `/purchases/[id]/nota`, `/fornecedores`, `/fornecedores/[id]`, `/fornecedores/[id]/editar`, `/suppliers`, `/suppliers/new`, `/suppliers/[id]`.
- **Marketplaces & Multicanal:** `/marketplaces`, `/marketplaces/new`, `/marketplaces/vincular`, `/marketplaces/[id]`, `/marketplaces/[id]/contas/[accountId]`, `/multicanal`.
- **Financeiro, Análises & Precificação:** `/financeiro`, `/financeiro/faturamento`, `/financeiro/lucro`, `/financeiro/margem`, `/analises`, `/analises/relatorio-contas`, `/reports`, `/precificacao`, `/real-cost`, `/pricing/custo-real`, `/pricing/minha-margem`, `/pricing/preco-sugerido`, `/pricing/preco-venda`, `/pricing/simulator`.
- **Clientes & Usuários:** `/clientes`, `/clientes/[id]`, `/users`.
- **Sistema & Configurações (25 rotas):** `/sistema` + 23 sub-rotas (`api`, `atividade`, `auditoria`, `backup`, `colaboradores`, `colaboradores-accounts`, `empresa`, `estoque-config`, `financeiro-config`, `import-export`, `integracoes`, `integracoes-logs`, `marketplaces`, `notificacoes`, `perfil`, `permissoes`, `precificacao-config`, `preferencias`, `seguranca`, `sessoes`, `sincronizacao`, `vendas-config`, `webhooks`), `/settings/integrations`, `/import-export`.

#### `apps/hub` (56 arquivos de páginas)
- **Principal:** `/hub` (Painel), `/hub/estatisticas`.
- **Administrar:** `/hub/produtos` (+ novo/editar/detalhe), `/hub/destaques`, `/hub/categorias` (+ nova/editar), `/hub/tabelas-de-precos`, `/hub/avisos-estoque`, `/hub/pedidos` (+ detalhe), `/hub/envios`, `/hub/clientes` (+ detalhe), `/hub/assinaturas` (*Placeholder*).
- **Negócios & Ecossistema:** `/hub/negocios` (+ detalhe), `/hub/governanca`.
- **Financeiro & Fiscal:** `/hub/financeiro`, `/hub/pagamentos`, `/hub/notas-fiscais`.
- **Promoções & Marketing:** `/hub/descontos`, `/hub/cupons`, `/hub/promocoes`, `/hub/descontos-frete`, `/hub/ads` (+ add/edit/analytics).
- **Canais & Integrações:** `/hub/mercado-livre`, `/hub/shopee`, `/hub/amazon`, `/hub/magalu`, `/hub/integracoes` (+ add/api/`:channelId`), `/hub/whatsapp`.
- **Conteúdo & Page Builder:** `/hub/paginas`, `/hub/editor/:kind/:id?`, `/editor/page/:id`, `/hub/blog` (+ add/editar/analytics/seo).
- **Sistema:** `/hub/usuarios`, `/hub/configuracoes`, `/hub/notificacoes`.

### 2.3 Inventário de Endpoints e APIs

- **Raiz (`api/` — 9 funções Vercel Node):**
  - OAuth Melhor Envio: `api/oauth/melhor-envio/authorize.ts`, `callback.ts`.
  - Webhooks: `api/webhooks/melhor-envio.ts`, `focus-nfe.ts`, `outbound-test.ts`.
  - Fiscal: `api/fiscal/emit.ts`, `cancel.ts`, `receipt.ts`, `api/internal/migrate-fiscal.ts`.
- **`apps/flow/src/app/api/` (43 rotas):**
  - Auth/OAuth (5): `/api/auth/mercadolivre/*`, `/oauth/melhor-envio/callback`.
  - Marketplaces/ML (10): `/api/sync/mercadolivre`, `/api/mercadolivre/{catalog/search,messages,questions}`, `/api/marketplaces/{connect,listing-action,match,publish-offer}`, `/api/products/[id]/{marketplace-action,price}`.
  - Operação/Chat/Upload (12): `/api/products`, `/api/shipments/{labels,mercadolivre/label,print-log,status}`, `/api/chat/{conversations,messages,upload}`, `/api/upload/{avatar,catalog}`, `/storage/[...path]`, `/api/admin/collaborators/invite`.
  - Crons (4): `/api/cron/{refresh-tokens,sync-orders,sync-ml-fees,sync-ml-shipping}`.
  - Webhooks (8): `/api/webhooks/{mercadolivre,melhor-envio,shopee,amazon,magalu,tiktok,[marketplace]}` e `/webhooks/melhor-envio`.
  - Saúde/Internas (4): `/api/health/integrations`, `/api/system/security-health`, `/api/internal/{check-schema,migrate}` (desativadas com `410`).
- **Supabase Edge Functions (`apps/hub/supabase/functions/` — 4 funções):**
  - `integrations-proxy`, `create-order`, `mercadopago-webhook`, `sql-exec` (stub).

### 2.4 Packages Compartilhados (`packages/` — 20 pacotes)
- **Funcionais/Reais:** `@tambli/core` (re-export central + `ecosystemBus`, `unifiedCatalogService`, `categoryRules`, `brevo`, `resilience`), `@tambli/design-system`, `@tambli/types`, `@tambli/notifications`, `@tambli/supabase`, `@tambli/config`, `@tambli/auth`.
- **Parciais / In-Memory (não persistem em serverless):** `@tambli/inventory`, `@tambli/orders`, `@tambli/security`, `@tambli/permissions`, `@tambli/2fa`, `@tambli/customers`, `@tambli/users`, `@tambli/audiences`, `@tambli/campaigns`, `@tambli/communications`.
- **Stub / Mock / Mínimos:** `@tambli/payments` (100% mock), `@tambli/database` (5 linhas), `@tambli/ui` (2 linhas).

### 2.5 Banco de Dados (Supabase PostgreSQL)
- **48 migrations** no total (`2` em `supabase/migrations/` + `46` em `apps/hub/supabase/migrations/` de `001` a `044`, com prefixos duplicados em `003_*` e `027_*`).
- **Principais Domínios de Tabelas:** `products`, `product_store_metadata`, `store_categories`, `store_segments`, `orders`, `store_orders`, `store_order_items`, `inventory_movements`, `marketplace_accounts`, `marketplace_webhook_events`, `webhook_events`, `melhor_envio_webhook_events`, `store_invoices`, `store_receipts`, `store_fiscal_settings`, `fiscal_audit_events`, `integration_configs`, `pages`, `blog_posts`, `profiles`, `role_permissions`, `user_permissions`, além das tabelas multi-tenant (Ondas 1–4).
- **View SSOT Pública:** `public.storefront_products` (blindada com `security_invoker = true` contra vazamento de custos e tokens nas migrations `025`, `029` e `030`).

---

## 3. Integrações Existentes e Classificação Real

| Integração | Onde Vive | Status Real | Detalhes |
| :--- | :--- | :--- | :--- |
| **Mercado Livre** | `apps/flow` | **FUNCIONAL** | OAuth, refresh com mutex, webhooks, sync de pedidos/envios/catálogo/perguntas/mensagens e etiquetas. |
| **Melhor Envio** | `api/` + `apps/flow` + `apps/hub` | **PARCIAL / IMPLEMENTADA NÃO VALIDADA** | OAuth e webhook HMAC-SHA256 funcionais. Falta compra/geração automática de etiqueta via `api/` e `MelhorEnvioService.ts` tem fallback hardcoded (R$25/R$15). |
| **Focus NFe (Fiscal)** | `api/fiscal/*` + `apps/hub` | **PARCIAL / IMPLEMENTADA NÃO VALIDADA** | Emissão, cancelamento e webhook reais em `api/fiscal/*`, mas sem autenticação nos endpoints e sem disparo automático pós-venda. No `Flow`, NF-e é somente interface/mock. |
| **Mercado Pago** | `apps/hub` (Edge Functions) + `apps/site` + `apps/play` | **PARCIAL (SITE) / SIMULADA (PLAY)** | No `Site`, chama Edge Function `integrations-proxy` real. No `Play`, `MercadoPagoAdapter.ts` é **100% simulado**. No `Hub`, `EdgeProxy.ts` mascara erros. |
| **Brevo (E-mail)** | `apps/hub` (Edge Function) + `packages/core` | **PARCIAL** | Envio real via API v3 do Brevo na Edge Function, mas teste na UI do Hub é simulado (`alert()`). |
| **Shopee / Amazon / Magalu / TikTok** | `apps/flow` | **PARCIAL / STUB** | Classes vazias em `services/integrations/others.ts`; webhooks apenas gravam payload bruto sem processar pedidos/estoque. |
| **WhatsApp Business** | `apps/hub` | **SOMENTE INTERFACE / SIMULADA** | Apenas `useState` local e `alert()` em `WhatsAppHub.tsx`. |
| **Bling / Tiny / Omie (ERPs)** | — | **INEXISTENTE** | Nenhuma integração ERP encontrada. |
| **Bancos / Conciliação Bancária (OFX/Open Finance)** | — | **INEXISTENTE** | Nenhuma integração bancária direta encontrada. |
| **IA (OpenAI / Gemini / Anthropic)** | — | **INEXISTENTE** | `intelligence-engine.ts` no Flow é puramente matemático/determinístico (sem LLM). |
| **Google Analytics / Search Console** | — | **INEXISTENTE** | Nenhuma integração externa configurada no Hub. |

---

## 4. Automações, Crons, Webhooks e Robôs Existentes

| Automação | Tipo | Acionamento / Frequência | Status Real | Observação Crítica |
| :--- | :--- | :--- | :--- | :--- |
| **Sync de Pedidos ML** | Cron (`apps/flow/vercel.json`) | `0 6 * * *` (`GET /api/cron/sync-orders`) | **PARCIAL / SEM AUTH** | Executa sync real + retry de estoque, mas **sem `CRON_SECRET`**. |
| **Refresh de Tokens** | Cron (`apps/flow/vercel.json`) | `0 5 * * *` (`GET /api/cron/refresh-tokens`) | **SIMULADA** | Não chama nenhuma API externa; apenas soma +30 dias no banco e gera log falso. |
| **Sync Taxas/Frete ML** | Cron (não agendado) | `/api/cron/sync-ml-fees`, `sync-ml-shipping` | **SIMULADA / MOCK** | Grava taxas fixas (14%) e tabelas estáticas hardcoded. |
| **Webhook Mercado Livre** | Webhook | `POST /api/webhooks/mercadolivre` | **FUNCIONAL (COM RISCO)** | Usa `void processWebhook(...)` sem `waitUntil` — pode ser morto pela Vercel antes de concluir. |
| **Webhook Melhor Envio** | Webhook | `POST /api/webhooks/melhor-envio` | **FUNCIONAL** | Valida HMAC-SHA256 e atualiza status em `orders`/`store_orders`. |
| **Webhook Focus NFe** | Webhook | `POST /api/webhooks/focus-nfe` | **IMPLEMENTADA NÃO VALIDADA** | Atualiza `store_invoices` e `store_orders.fiscal_status` (requer `FOCUS_NFE_WEBHOOK_AUTH_SECRET`). |
| **Webhook Mercado Pago** | Edge Function | `mercadopago-webhook` | **PARCIAL (COM RISCO)** | Entra em modo mock se token não for encontrado no banco. |
| **Barramento Ecossistema** | Realtime Broadcast | `TambliEcosystemBus` (`tambli:ecosystem`) | **FUNCIONAL** | Conecta `Flow`, `Hub`, `Site` e `Play` em tempo real. |
| **Agentes de IA / RPA / Crawlers / Filas** | — | — | **INEXISTENTE** | Não existem agentes autônomos, RPA, crawlers ou filas (Redis/BullMQ/Vercel Queues). |

---

## 5. Fluxo Completo de uma Venda (16 Etapas)

| # | Etapa | Marketplace (Mercado Livre / Flow) | Loja Própria (Site / Play / Hub) |
| :--- | :--- | :--- | :--- |
| 1 | Identificação da venda | **Automática** (webhook ML + cron diário) | **Automática** (checkout Site/Play) |
| 2 | Importação do pedido | **Automática** (`syncOrder.ts` → `orders`) | **Automática** (Edge Function → `store_orders`) |
| 3 | Confirmação do pagamento | **Automática** (status ML) | **Parcial** (Site via `mercadopago-webhook`; Play é **simulado**) |
| 4 | Reserva de estoque | **Parcial** (`stockService.ts` TTL) | **Parcial** (`packages/inventory` usa `Map` em memória) |
| 5 | Sincronização entre canais | **Automática** (`stockPropagationService.ts`) | **Parcial** (depende de propagação/broadcast) |
| 6 | Emissão da nota fiscal | **Inexistente** (somente UI/mock no Flow) | **Manual** (`api/fiscal/emit.ts` real, `emissao_automatica=false`) |
| 7 | Autorização fiscal | **Inexistente** | **Automática pós-envio** (`api/webhooks/focus-nfe.ts`) |
| 8 | Geração da etiqueta | **Automática/Sob demanda** (`/api/shipments/mercadolivre/label`) | **Manual / Parcial** (sem compra automática de etiqueta Melhor Envio) |
| 9 | Separação do pedido (Picking) | **Manual** (`/picking`, `/operacao`) | **Manual** (`/hub/envios`) |
| 10 | Expedição | **Manual** | **Manual** |
| 11 | Rastreamento | **Automática** (webhook ML / Melhor Envio) | **Automática** (webhook Melhor Envio) |
| 12 | Confirmação da entrega | **Automática** (webhook) | **Automática** (webhook Melhor Envio) |
| 13 | Recebimento financeiro | **Parcial** (registro no pedido, sem conciliação bancária) | **Parcial** (sem conciliação bancária/repasse) |
| 14 | Conciliação financeira | **Inexistente** | **Inexistente** |
| 15 | Cálculo do lucro real | **Parcial** (`intelligence-engine.ts` no Flow) | **Inexistente no E2E** (sem consolidação automática de taxa+frete+imposto) |
| 16 | Pós-venda / Trocas e Devoluções | **Manual** (mensagens/perguntas ML) | **Parcial / Manual** (e-mails Brevo básicos, sem fluxo RMA/troca) |

---

## 6. Diagnóstico Consolidado de Problemas e Riscos

### Segurança (Prioridade Crítica)
1. **Endpoints fiscais e DDL sem autenticação:** `api/fiscal/emit.ts`, `cancel.ts`, `receipt.ts` e `api/internal/migrate-fiscal.ts` usam `SUPABASE_SERVICE_ROLE_KEY` sem validar JWT/role.
2. **RLS aberto em tabelas fiscais:** `api/internal/migrate-fiscal.ts` cria policies `FOR ALL USING (true) WITH CHECK (true)` em `store_invoices`, `store_receipts`, `fiscal_audit_events` e `store_fiscal_settings`.
3. **SSRF aberto:** `api/webhooks/outbound-test.ts` faz `POST` para qualquer URL HTTPS enviada sem autenticação.
4. **Crons públicos sem `CRON_SECRET`:** `/api/cron/sync-orders` e `/api/cron/refresh-tokens` no `Flow`.
5. **Fail-open de permissões no `Hub`:** `usePermissions.ts` inicializa com `role = 'ADMIN'` e `isMaster = true`.
6. **Webhooks sem validação HMAC:** Shopee, Amazon, Magalu e bypass no TikTok (se omitir header `authorization`).

### Operação, Dados e Confiabilidade
7. **Falso-positivo em `EdgeProxy.ts`:** retorna `status: 'connected'` mesmo quando a Edge Function falha.
8. **Risco de perda de webhook ML na Vercel:** `void processWebhook(...)` sem `waitUntil` (`@vercel/functions`).
9. **Risco de pedido órfão sem itens:** `create-order` e `integrations-proxy` não fazem rollback se falhar a inserção em `store_order_items`.
10. **Pagamento simulado no `Play`:** `MercadoPagoAdapter.ts` aprova qualquer cartão localmente e chama `fn_confirm_checkout_payment` pelo browser.
11. **Inconsistência de tabelas (`orders` vs `store_orders`):** `HubLayout.tsx` lê faturamento de `orders` enquanto pedidos da loja própria ficam em `store_orders`.
12. **Duplicidade de rotas e código legado:** ~30 rotas duplicadas PT-BR/EN no `Flow`; componentes antigos de loja pública no `Hub`; prefixos duplicados de migrations (`003_*`, `027_*`); links hardcoded (`http://localhost:3000`, `/hub/seguranca` inexistente).
13. **Edge Function fora do repo:** `apps/site` depende de `integrations-proxy` no Supabase remoto, mas `supabase/functions/` na raiz não existe localmente (o código está apenas em `apps/hub/supabase/functions/`).

---

## 7. Quantidade de Funcionalidades por Status (Resumo)

| Status | Qtd. Aproximada de Áreas/Módulos | Exemplos Principais |
| :--- | :--- | :--- |
| **FUNCIONAL** | **12** | Auth/Sessões, Catálogo/Produtos, Page Builder, Checkout Site, Frete CEP, OAuth/Sync/Etiquetas ML, Estoque Atômico Flow, Webhook Melhor Envio, Exportação XLSX/PDF, Chat Interno, EcosystemBus, SEO/Sitemaps |
| **IMPLEMENTADA, NÃO VALIDADA** | **6** | Focus NFe (`api/fiscal/*`), Webhook Focus NFe, OAuth Melhor Envio, Mercado Pago Edge Proxy, Brevo E-mail, Multi-tenant Ondas 1–4 |
| **PARCIAL** | **9** | Reservas de estoque (in-memory), Propagação multicanal, Recibo fiscal (sem PDF), Taxas/Frete ML, Pós-venda, Lucro real, Rate limit/Idempotência |
| **SIMULADA** | **5** | Cron `refresh-tokens`, Crons `sync-ml-fees`/`shipping`, Checkout `apps/play` (`MercadoPagoAdapter`), `packages/payments`, Testes de conexão Brevo/WhatsApp na UI |
| **SOMENTE INTERFACE** | **5** | WhatsApp Business Hub, NF-e no Flow, Assinaturas (`/hub/assinaturas`), Marketplaces secundários (Temu/Shein/AliExpress/etc.), Relatórios avançados estáticos |
| **COM ERRO / RISCO CRÍTICO** | **7** | Endpoints `api/fiscal/*` e `migrate-fiscal` sem auth, SSRF `outbound-test`, `EdgeProxy` mascarando falhas, `usePermissions` fail-open, `HubLayout` links quebrados |
| **INEXISTENTE** | **8** | ERP (Bling/Tiny), Conciliação bancária/OFX, Trocas/Devoluções (RMA), Agentes de IA/LLM, Filas assíncronas (Redis/Queues), Cache distribuído, Compra automática de etiqueta Melhor Envio, Backups automatizados |

---

## 8. Oportunidades de Evolução e Priorização

| Prioridade | Ação Recomendada | Impacto | Risco | Complexidade |
| :--- | :--- | :--- | :--- | :--- |
| **P0 (Imediato)** | Fechar brechas de segurança: adicionar auth JWT/role em `api/fiscal/*`, remover/bloquear `api/internal/migrate-fiscal.ts` e `outbound-test.ts`, corrigir RLS das tabelas fiscais, exigir `CRON_SECRET` nos crons e corrigir fail-open em `usePermissions.ts`. | Altíssimo | Crítico | Baixa |
| **P0 (Imediato)** | Remover mocks perigosos: corrigir `EdgeProxy.ts` (parar de mascarar erros), substituir `MercadoPagoAdapter.ts` do `Play` por gateway real e usar `waitUntil` no webhook do Mercado Livre. | Altíssimo | Alto | Média |
| **P1 (Curto Prazo)** | Fechar automação da venda ponta a ponta: pagamento aprovado → baixa atômica de estoque → emissão automática NF-e (`Focus NFe`) → compra/geração de etiqueta (`Melhor Envio`) → notificação cliente (Brevo/WhatsApp). | Altíssimo | Médio | Média |
| **P1 (Curto Prazo)** | Introduzir fila durável e cache (ex.: **Vercel Queues** ou **Upstash Redis / BullMQ**) para processar webhooks, retries de estoque e rate limiting sem depender de memória volátil. | Alto | Médio | Média |
| **P2 (Médio Prazo)** | Implementar conectores reais para Shopee, Amazon e Magalu (ou integrar um hub/ERP open-source/conector dedicado) + módulo real de **Conciliação Financeira** e **RMA (Trocas/Devoluções)**. | Alto | Médio | Alta |
| **P2 (Médio Prazo)** | Adicionar **Agentes de IA** (via Vercel AI SDK): atendimento automático de perguntas do Mercado Livre e WhatsApp, geração/otimização de títulos/SEO de produtos, detecção proativa de anomalias de margem/estoque e resumo diário executivo. | Alto | Baixo | Média |
| **P3 (Limpeza)** | Unificar rotas duplicadas PT-BR/EN no `Flow`, consolidar `orders` vs `store_orders` em camada SSOT, remover componentes legados do `Hub` e padronizar numeração das migrations. | Médio | Baixo | Baixa |
