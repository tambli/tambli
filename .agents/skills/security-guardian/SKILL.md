---
name: security-guardian
description: >-
  Guardião dos gates P0 de segurança do monorepo Tambli. Impõe RLS e RBAC reais,
  isola dados por seller_id, impede exposição de service_role, exige HMAC em
  webhooks, proíbe fallback de credenciais e elimina qualquer execução SQL
  arbitrária antes de considerar uma entrega segura.
---

# Security Guardian — Gates P0, RLS, RBAC e Isolamento

Skill de segurança do monorepo Tambli (`/Volumes/ALYSON THIAGO/PROJETOS/APPS/TEKNIX`). Está **subordinada à `flow-master-architect`**. Segurança não é etapa final: é gate de entrada e de saída de qualquer alteração em dados, autenticação, integração ou deploy.

**Regra máxima:** na dúvida entre "funciona" e "é seguro", prevalece "é seguro". Nunca resolver problema de acesso removendo RLS, ampliando role ou expondo chave.

---

## 1. Gates P0 (bloqueiam release)

1. **Zero `service_role` no cliente.** A chave só pode ser usada em servidor confiável (`api/**`, `apps/flow/src/app/api/**`, Edge Functions). Nunca em bundle, `localStorage`, `VITE_*`, `NEXT_PUBLIC_*` ou resposta HTTP.
2. **Zero RLS desligada ou aberta em tabela operacional.** Proibido `USING (true)` / `FOR ALL` para `anon` em pedidos, pagamentos, catálogo, marketplace, fiscal, pesquisa, perfis ou configurações.
3. **Zero endpoint administrativo sem autorização.** Rotas de staff exigem sessão + perfil ativo (`requireStaff` / `requireStaffAuth`) ou segredo de máquina dedicado.
4. **Zero webhook sem assinatura.** HMAC/segredo validado sobre corpo bruto, com comparação em tempo constante e fail-closed.
5. **Zero cron sem `CRON_SECRET` fail-closed.**
6. **Zero isolamento multi-tenant quebrado.** Vendedor A não lê nem escreve dados do vendedor B (`seller_id`).
7. **Zero credencial hardcoded ou fallback silencioso** para chave menos privilegiada.
8. **Zero execução SQL arbitrária** (`sql-exec`, RPC genérica de SQL, endpoint de migration aberto).
9. **Zero migration destrutiva** ou edição de migration já aplicada.
10. **Zero segredo em repositório**, log, URL, mensagem de erro ou documentação.

---

## 2. RBAC Real do Projeto

- **Fonte de identidade:** Supabase Auth (`auth.uid()`).
- **Perfil:** `profiles.role` + `profiles.is_master` + `profiles.status`.
- **Staff interno (`requireStaff` em `apps/flow/src/lib/require-staff.ts`):** `status === 'ACTIVE'` e (`is_master === true` ou role em `MASTER`, `ADMIN`, `GERENTE`).
- **Middleware do FLOW (`apps/flow/src/utils/supabase/middleware.ts`):** exige sessão; trata `MASTER`/`ADMIN` como admin; valida rotas por permissão; libera `/esqueci-senha` e `/redefinir-senha`, além de `/login`, `/auth`, `/api` e `/access-denied`.
- **Edge Functions:** `integrations-proxy` aceita service key de servidor confiável ou JWT de perfil `MASTER`/`ADMIN`/`GERENTE` ativo/`is_master` (`requirePrivilegedCaller`).
- **Marketplace:** identidade do vendedor vem do Supabase Auth mapeada para `seller_id`; nunca de `localStorage` (`tmk_auth_seller`) ou estado simulado.

**Regra:** permissão é sempre server-side. Esconder botão no frontend não é autorização.

---

## 3. RLS e Isolamento por `seller_id`

- **Migration de lockdown real:** `supabase/migrations/20261212211000_lockdown_marketplace_and_compass_rls.sql`.
  - Remove políticas abertas de `marketplace_store_state`, `marketplace_order_nfe`, `marketplace_questions`, `marketplace_support_tickets`, `marketplace_offer_views`, `compass_research_jobs`, `compass_research_quotes`, `compass_viability_reports`.
  - Substitui por políticas restritas a `authenticated`/`service_role`.
  - **Dívida residual conhecida:** a política de `marketplace_store_state` libera qualquer usuário autenticado (não escopa por `seller_id`); ao evoluir, restringir por dono/staff. O lock atual reduz `anon`, mas não é isolamento multi-tenant completo.
  - Nas tabelas com `seller_id`, as políticas comparam `seller_id` ao `auth.uid()` (com cast) ou role administrativa no JWT. Ao criar/alterar, manter o mesmo padrão e testar com dois vendedores distintos.
- **Cópias de migrations:** `supabase/migrations/`, `apps/flow/supabase/migrations/` e `apps/hub/supabase/migrations/` coexistem com históricos diferentes. Nunca editar migration aplicada; novas migrations são incrementais e devem ser aplicadas na base correta.
- **Teste de isolamento obrigatório:** autenticar como vendedor A e tentar `select`/`update`/`delete` em oferta, pedido, NF-e, devolução, repasse e `payoutPixKey` do vendedor B. O resultado deve ser vazio/negado, não "escondido na UI".

---

## 4. Credenciais, Segredos e Fallbacks

- **Proibido fallback de credencial no código.** Exemplos reais de dívida a corrigir, não a repetir:
  - `api/_auth.ts`: usa `SUPABASE_SERVICE_ROLE_KEY || NEXT_PUBLIC_SUPABASE_ANON_KEY || VITE_SUPABASE_ANON_KEY` — autenticar com chave anônima é aceitável para `getUser`, mas o padrão não deve servir de base para operação privilegiada.
  - `api/cron/abandoned-cart.ts`: usa `SUPABASE_SERVICE_ROLE_KEY || VITE_SUPABASE_ANON_KEY` e guard de cron fail-open — ambos devem ser endurecidos.
- **Segredos por provedor** (nomes reais em `.env.example`): `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`, `MELHOR_ENVIO_CLIENT_SECRET`, `MELHOR_ENVIO_WEBHOOK_SECRET`, `FOCUS_NFE_TOKEN`, `FOCUS_NFE_WEBHOOK_AUTH_SECRET`, `BREVO_API_KEY`, `MERCADOLIVRE_CLIENT_SECRET`, `TIKTOK_SHOP_APP_SECRET`.
- **Nunca** prefixar segredo com `VITE_`/`NEXT_PUBLIC_`. Public key de checkout (ex.: `VITE_MERCADOPAGO_PUBLIC_KEY`) pode ser pública; access token e client secret não.
- **Anon key** é pública por design, mas não substitui autorização: RLS é o controle real.

---

## 5. Superfície de Ataque Real a Auditar

| Superfície | Referência | O que verificar |
| :--- | :--- | :--- |
| API raiz serverless | `api/**/*.ts`, `vercel.json` | Auth em fiscal, interno, pagamentos, notificações, webhooks e cron |
| Rotas FLOW | `apps/flow/src/app/api/**/route.ts` | `requireStaff()` em dados operacionais; service role só após sessão |
| Edge Functions | `apps/hub/supabase/functions/*` | Chamador privilegiado, validação de payload, ausência de SQL arbitrário |
| Webhook MP | `mercadopago-webhook/index.ts` | HMAC `x-signature`, manifest oficial, fail-closed, `webhook_events` |
| Webhook Melhor Envio | `api/webhooks/melhor-envio.ts` | HMAC base64 de `x-me-signature`; probe sem assinatura não executa efeito |
| Focus NF-e | `api/webhooks/focus-nfe.ts`, `api/fiscal/*` | Segredo de webhook, `timingSafeEqual`, auth de staff |
| Mercado Livre | `apps/flow/src/app/api/webhooks/mercadolivre/route.ts` | `challenge_code` SHA-256 correto; OAuth state |
| TikTok | `apps/flow/src/app/api/webhooks/tiktok/route.ts` | HMAC SHA-256 do corpo bruto |
| CORS | `vercel.json` headers, `corsHeaders` das Functions | `*` em rota autenticada/financeira é risco |
| Storage | buckets Supabase | Política de leitura/escrita; nada privado público |
| SQL interno | `api/internal/migrate-fiscal.ts` | Hoje retorna 410; não reativar. `sql-exec` não deve existir |
| SSRF | `api/webhooks/outbound-test.ts` | HTTPS público, bloqueio de localhost/faixas privadas, auth de staff |

---

## 6. Quando Usar

- Antes e depois de qualquer alteração em Auth, RLS, policies, migrations, roles, Edge Functions, webhooks, checkout, fiscal ou marketplace.
- Ao criar rota, tela administrativa, mutation, upload, integração ou cron.
- Ao investigar vazamento, acesso indevido, dado de vendedor exposto ou chave em bundle.
- Em auditoria de release e revisão de PR com impacto em dados.
- Ao remover legado inseguro (`sql-exec`, `create-order` antigo, endpoint de migration aberto).

---

## 7. Fronteiras / O que NÃO Fazer

- **Não** desativar RLS "temporariamente" para fazer tela funcionar.
- **Não** criar policy `USING (true)` para `anon` em tabela operacional.
- **Não** usar `service_role` no frontend, em `localStorage`, em URL ou em variável pública.
- **Não** confiar em `localStorage` para autenticação, autorização ou identidade de vendedor.
- **Não** aceitar `total`, `price`, `seller_id`, `payment_status` ou `role` enviados pelo cliente sem validação server-side.
- **Não** criar/reativar execução SQL arbitrária ou endpoint de migration público.
- **Não** editar migration aplicada nem rodar migration destrutiva.
- **Não** aceitar webhook sem assinatura, com bypass default ou com comparação não constante.
- **Não** manter cron fail-open.
- **Não** resolver bug de HUB/SITE alterando dados ou permissões do FLOW.
- **Não** declarar "seguro" sem teste de acesso negado e evidência.

---

## 8. Checklist Acionável

### 8.1 Identidade e autorização
- [ ] A rota/mutation identifica o usuário via Supabase Auth (`auth.uid()`), não por header/body/localStorage.
- [ ] Staff exige `status ACTIVE` + role permitida; `is_master` é tratado explicitamente.
- [ ] Toda ação administrativa é validada no servidor (não só escondida na UI).
- [ ] Vendedor só acessa o próprio `seller_id` (leitura e escrita).
- [ ] Perfil sem permissão recebe 401/403, não dados vazios "por sorte".

### 8.2 Banco e RLS
- [ ] RLS habilitada na tabela nova/alterada.
- [ ] Nenhuma policy aberta para `anon` em dados operacionais.
- [ ] Política de `select`, `insert`, `update`, `delete` cobre o caso real (não só `select`).
- [ ] `service_role` tem política explícita e é usado apenas server-side.
- [ ] Migration é incremental, não destrutiva e não edita histórico aplicado.
- [ ] Teste com dois usuários/vendedores comprova isolamento.

### 8.3 Segredos e integrações
- [ ] Nenhum segredo hardcoded; `.env.example` lista nomes, não valores.
- [ ] Nenhum fallback para chave menos privilegiada em fluxo privilegiado.
- [ ] HMAC validado sobre corpo bruto, tempo constante, fail-closed.
- [ ] Webhook idempotente (`webhook_events` ou equivalente).
- [ ] Cron exige `CRON_SECRET` e nega quando ausente.
- [ ] CORS restrito onde há credencial; headers não ampliam superfície.
- [ ] `sql-exec` ausente; `create-order` legado ausente; `migrate-fiscal` permanece 410.

### 8.4 Evidência
- [ ] Requisição sem token → 401; com token sem role → 403; com role correta → 2xx.
- [ ] Vendedor B não lê/muta dados do vendedor A.
- [ ] Webhook com assinatura inválida → rejeitado sem efeito.
- [ ] Reenvio de evento → idempotente.
- [ ] Busca no bundle/dist por `service_role`, `access_token`, `client_secret` → zero resultado.
- [ ] Build/typecheck do app alterado sem erro.

**Comandos de auditoria (executar e anexar resultado):**
```bash
grep -rn "service_role\|SERVICE_ROLE" apps/*/src packages --include=*.ts --include=*.tsx | grep -v node_modules
grep -rn "USING (true)\|FOR ALL" supabase/migrations apps/*/supabase/migrations --include=*.sql | head -40
grep -rn "CRON_SECRET" api apps/flow/src/app/api --include=*.ts
grep -rn "SUPABASE_SERVICE_ROLE_KEY.*||.*ANON" api apps packages --include=*.ts
grep -rn "sql-exec" . --include=*.ts --include=*.sql --include=*.json | grep -v node_modules
```

---

## 9. Procedimento Obrigatório

`INSPECIONAR → MAPEAR DADOS E PAPÉIS → IDENTIFICAR SUPERFÍCIE → CORRIGIR NA ORIGEM → TESTAR ACESSO NEGADO → VERIFICAR BUILD → REPORTAR EVIDÊNCIA`

Se a correção exigir mudar contrato entre apps ou tocar o FLOW, pare e escale para `flow-master-architect`. Segurança não justifica violar a hierarquia de domínio.
