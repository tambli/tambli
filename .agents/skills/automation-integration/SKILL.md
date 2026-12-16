---
name: automation-integration
description: >-
  Governança de webhooks, crons, OAuth, proxies e Edge Functions do ecossistema Tambli.
  Mapeia os eventos reais de Mercado Pago, Melhor Envio, Focus NF-e, Mercado Livre,
  TikTok, Shopee, Amazon e Magalu; exige assinatura, idempotência, CRON_SECRET
  fail-closed e segredos somente no servidor.
---

# Automation & Integration — Webhooks, Crons, OAuth e Proxies

Skill de governança das automações do monorepo Tambli (`/Volumes/ALYSON THIAGO/PROJETOS/APPS/TEKNIX`). Está **subordinada à `flow-master-architect`**: integrações de marketplace pertencem ao FLOW; integrações da loja própria e do checkout pertencem ao HUB/FLOW server-side; o SITE apenas consome endpoints seguros.

---

## 1. Topologia Real das Automações

| Camada | Caminho | Runtime | Papel |
| :--- | :--- | :--- | :--- |
| API serverless da raiz | `api/**/*.ts` | Vercel Node (`vercel.json` → `@vercel/node`) | Webhooks, OAuth, fiscal, pagamentos, cron de carrinho e notificações |
| Rotas do FLOW | `apps/flow/src/app/api/**/route.ts` | Next.js 16 (porta `3000`) | Operação de marketplaces, OAuth ML, webhooks, crons e integrações internas |
| Edge Functions do HUB | `apps/hub/supabase/functions/<fn>/index.ts` | Deno / Supabase | Proxy de integrações server-side e webhook do Mercado Pago |
| Serviços Python | `services/*` (ai, browser, crawler, search, workers) | Python | Automação assíncrona; nunca fonte de verdade comercial |
| Cliente de integração do HUB | `apps/hub/src/services/integrations/EdgeProxy.ts` | Browser → Supabase Functions | Chama `integrations-proxy`; sem tokens no navegador |

**Estado real atual:** `apps/hub/supabase/functions/` contém `integrations-proxy/` e `mercadopago-webhook/`. Funções legadas de execução arbitrária ou criação de pedido fora do proxy (`sql-exec`, `create-order` antigo) **não devem existir nem ser reintroduzidas**; se reaparecerem em branch, deploy ou histórico, trate como P0 e remova. O caminho oficial de criação de pedido é `integrations-proxy` com `provider: 'mercado_pago'`, `action: 'create_order'`, endurecido server-side.

---

## 2. Mapa Real dos Eventos

| Evento / Fluxo | Entrada real | Segurança obrigatória | Destino |
| :--- | :--- | :--- | :--- |
| Pagamento Mercado Pago (Orders/Payments) | `apps/hub/supabase/functions/mercadopago-webhook/index.ts` | HMAC-SHA256 de `x-signature` no manifest `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`, comparação em tempo constante, `MERCADOPAGO_WEBHOOK_SECRET` fail-closed | Atualiza status do pedido e registra `webhook_events` |
| Criação de pedido/pagamento no checkout | `apps/site/src/services/checkout.ts` → `integrations-proxy` (`create_order`) | `requirePrivilegedCaller` (service key de servidor confiável ou JWT de perfil `MASTER`/`ADMIN`/`GERENTE` ativo/`is_master`), recálculo de valores no servidor | Grava pedido/pagamento com credencial de servidor |
| Frete Melhor Envio | `api/webhooks/melhor-envio.ts` (rewrites `/webhooks/melhor-envio`, `/api/webhooks/melhor-envio/**`) | HMAC-SHA256 base64 de `x-me-signature` sobre o corpo bruto; probe sem assinatura responde 200 apenas como health-check; segredo ausente = 401 | Atualiza rastreio/etiqueta; `apps/flow/src/app/api/webhooks/melhor-envio` para o lado FLOW |
| OAuth Melhor Envio | `api/oauth/melhor-envio/authorize.ts` e `callback.ts` (rewrites `/oauth/melhor-envio/*`) | `state` assinado/validado, callback server-side, tokens nunca no browser | Persiste credenciais no servidor |
| NF-e Focus NFe | `api/webhooks/focus-nfe.ts`; emissão/cancelamento em `api/fiscal/{emit,cancel,receipt}.ts` | `FOCUS_NFE_WEBHOOK_AUTH_SECRET` + `timingSafeEqual`; rotas fiscais com `requireStaffAuth` | Atualiza nota fiscal no banco |
| Mercado Livre | `vercel.json` redireciona `/webhooks/mercadolivre` e `/auth/mercadolivre/callback` para `flow.teknixbrasil.com.br`; implementação em `apps/flow/src/app/api/webhooks/mercadolivre/route.ts` e `apps/flow/src/app/api/auth/mercadolivre/*` | `challenge_code` = SHA-256 de `challenge_code + client_secret + client_id`; OAuth com state e tokens server-side | Sincroniza pedidos, perguntas, catálogo e tokens |
| TikTok Shop | `apps/flow/src/app/api/webhooks/tiktok/route.ts` | HMAC-SHA256 (`authorization`) com `TIKTOK_SHOP_APP_SECRET` | Eventos de pedido/produto/conversa |
| Shopee / Amazon / Magalu | `apps/flow/src/app/api/webhooks/{shopee,amazon,magalu}/route.ts` e `[marketplace]/route.ts` | Assinatura/validação do provedor + idempotência | Operação de marketplace |
| Carrinho abandonado | `api/cron/abandoned-cart.ts`, cron `0 * * * *` em `vercel.json` | `CRON_SECRET` (hoje fail-open: corrigir para negar quando ausente) | E-mail oficial via Brevo (`renderTambliMasterEmail`) |
| Tokens de marketplace | `apps/flow/src/app/api/cron/refresh-tokens/route.ts`, cron `0 5 * * *` | `CRON_SECRET` fail-closed (`!cronSecret || header divergente`) | Renovação de tokens |
| Sincronização de pedidos ML | `apps/flow/src/app/api/cron/sync-orders/route.ts`, cron `0 6 * * *` | `CRON_SECRET` fail-closed | Sync de pedidos e retry de estoque |
| Tarifas / frete ML | `apps/flow/src/app/api/cron/sync-ml-fees/route.ts` e `sync-ml-shipping/route.ts` | `CRON_SECRET` fail-closed | Custos e prazos |
| E-mail transacional | `api/notifications/send-email.ts` | `requireStaffAuth`; Template Mestre obrigatório | Brevo |

**Regra de propriedade:** evento de marketplace externo é do FLOW; evento da loja própria/checkout é do HUB/SITE server-side. Nunca duplicar o mesmo webhook em dois apps.

---

## 3. Invariantes de Integração

1. **Assinatura antes de parsear efeito:** valide HMAC/segredo sobre o **corpo bruto** (`rawBody`), com comparação em tempo constante (`timingSafeEqual` ou equivalente). JSON reserializado quebra assinatura.
2. **Fail-closed:** segredo ausente = requisição rejeitada (401/503). A única exceção é um bypass explícito por env, documentado e restrito a ambiente local (ex.: `MERCADOPAGO_WEBHOOK_ALLOW_UNSIGNED=true`), nunca default de produção.
3. **Idempotência obrigatória:** todo webhook grava/consulta uma chave estável (`webhook_events.event_id`, ex.: `mp-<eventType>-<resourceId>`); duplicata processada responde 200 sem reexecutar efeito financeiro.
4. **CRON_SECRET fail-closed:** `if (!cronSecret || authHeader !== 'Bearer ' + cronSecret) return 401`. Crons do FLOW já seguem esse padrão; `api/cron/abandoned-cart.ts` ainda é fail-open e deve ser corrigido.
5. **Ordem de efeito:** (a) validar assinatura → (b) deduplicar → (c) consultar estado real no provedor server-to-server → (d) persistir → (e) responder rápido. Efeitos longos vão para fila/worker.
6. **Segredos somente no servidor:** tokens de Mercado Pago, Melhor Envio, Focus NFe, Brevo e service role nunca entram em bundle, `localStorage`, URL pública ou variável `VITE_*`/`NEXT_PUBLIC_*`.
7. **Proxy endurecido:** `integrations-proxy` só aceita chamador privilegiado; nunca aceitar `total`, `price`, `payment_status` crus do cliente. Recalcular valores, frete, desconto e estoque no servidor.
8. **CORS mínimo:** não usar `Access-Control-Allow-Origin: *` em rota autenticada/financeira; restringir ao domínio oficial quando houver credenciais.
9. **Retry e timeout:** toda chamada externa tem timeout, tratamento de erro tipado e não mascara falha como sucesso. Falha de integração não vira "mock".
10. **Observabilidade:** log com correlation id, provedor, evento e resultado (sem PII/segredo); erro precisa ser rastreável.

---

## 4. Quando Usar

- Criar/alterar webhook, cron, OAuth, proxy ou Edge Function.
- Integrar novo provedor (pagamento, frete, fiscal, marketplace, e-mail).
- Investigar evento duplicado, pedido pago sem status, webhook rejeitado ou cron não executado.
- Revisar segurança de `api/`, `apps/flow/src/app/api/**` ou `apps/hub/supabase/functions/**`.
- Auditar `vercel.json` (rewrites, headers, crons) e contratos HUB → FLOW.

---

## 5. Fronteiras / O que NÃO Fazer

- **Não** criar webhook sem assinatura e sem idempotência.
- **Não** criar cron sem `CRON_SECRET` fail-closed.
- **Não** expor `SUPABASE_SERVICE_ROLE_KEY`, access token ou client secret no frontend.
- **Não** aceitar valores financeiros do cliente; recalcular no servidor.
- **Não** criar endpoint de execução SQL arbitrária (`sql-exec`) nem reativar `create-order` legado.
- **Não** duplicar webhook do FLOW no HUB/SITE (ou vice-versa).
- **Não** alterar `apps/flow` para "resolver" integração do HUB sem autorização.
- **Não** usar `unified_products.json`, `localStorage` ou KV JSONB como fonte de evento/estado comercial.
- **Não** responder 200 para erro interno silencioso; o provedor precisa saber que falhou para reenviar.
- **Não** colocar segredo em `vercel.json`, código, README ou migration.

---

## 6. Checklist Acionável

### 6.1 Entrada e autenticação
- [ ] A rota valida método (`POST`/`GET` conforme provedor) e rejeita o resto.
- [ ] Assinatura validada sobre corpo bruto, com segredo obrigatório e comparação constante.
- [ ] Chamadas humanas usam `requireStaff()`/`requireStaffAuth` (staff ativo) ou JWT válido; chamadas de máquina usam segredo dedicado.
- [ ] `integrations-proxy` rejeita chamador sem token, token inválido e perfil sem `MASTER`/`ADMIN`/`GERENTE` ativo/`is_master`.
- [ ] Nenhum token/segredo aparece em resposta, log, URL ou bundle.

### 6.2 Consistência e idempotência
- [ ] Existe chave de deduplicação persistida (`webhook_events` ou equivalente).
- [ ] Reprocessar o mesmo evento não duplica pedido, pagamento, nota, etiqueta ou e-mail.
- [ ] Status é confirmado no provedor (server-to-server), não confiado cegamente no payload.
- [ ] Valores, frete, desconto e estoque são recalculados/validados no servidor.
- [ ] Falha transitória tem retry/erro explícito; sucesso falso não é retornado.

### 6.3 Crons
- [ ] `CRON_SECRET` existe no ambiente e o handler nega quando ausente/divergente.
- [ ] Cron está declarado no `vercel.json` correto (`/` para `api/cron/*`, `apps/flow/vercel.json` para crons do FLOW).
- [ ] Execução é idempotente e não reprocessa o mesmo registro.
- [ ] Janela/limite de lote evita timeout e explosão de e-mail/API.

### 6.4 Roteamento e deploy
- [ ] Rewrites de `vercel.json` apontam para o handler real e não criam rota pública indevida.
- [ ] OAuth tem `state` validado e callback restrito a origem oficial.
- [ ] Edge Function implantada com JWT exigido quando aplicável; segredos configurados no Supabase.
- [ ] `apps/flow` não foi alterado sem autorização; contrato consumido pelo HUB existe e está tipado.
- [ ] Logs de teste mostram evento aceito, duplicata ignorada e assinatura inválida rejeitada.

### 6.5 Evidência
- [ ] Requisição de teste com assinatura válida → 2xx e efeito único.
- [ ] Requisição sem assinatura/assinatura inválida → 401/403, sem efeito.
- [ ] Reenvio do mesmo evento → 2xx idempotente, sem efeito duplicado.
- [ ] Cron sem header correto → 401; com header correto → execução registrada.
- [ ] `npx tsc --noEmit`/build do app alterado sem erro.

---

## 7. Arquivos de Referência

- `vercel.json` — builds, rewrites, headers e crons da API raiz.
- `api/_auth.ts` — `requireStaffAuth` (Bearer + Supabase Auth).
- `api/webhooks/melhor-envio.ts`, `api/webhooks/focus-nfe.ts`, `api/webhooks/outbound-test.ts`.
- `api/oauth/melhor-envio/{authorize,callback}.ts`.
- `api/payments/mercadopago.ts`, `api/fiscal/{emit,cancel,receipt}.ts`, `api/cron/abandoned-cart.ts`.
- `apps/hub/supabase/functions/{integrations-proxy,mercadopago-webhook}/index.ts`.
- `apps/hub/src/services/integrations/EdgeProxy.ts`.
- `apps/flow/vercel.json` e `apps/flow/src/app/api/{cron,webhooks,auth}/**`.
- `apps/flow/src/app/api/system/security-health/route.ts` — health de assinatura/integrações.
- `packages/core/src/notifications/masterTemplate.ts` — template único de e-mail.

**Subordinação:** qualquer decisão de mover evento entre FLOW/HUB/SITE, criar nova integração cross-app ou alterar contrato público deve ser validada pela `flow-master-architect` antes da implementação.
