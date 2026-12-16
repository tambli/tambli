---
name: qa-release-guardian
description: >-
  Guardião de qualidade e release do monorepo Tambli. Define "concluído" com
  evidência, exige typecheck/build/lint por app, valida rotas e RLS, proíbe mock
  ou localStorage em fluxo comercial e bloqueia publicação com gates de release,
  migrations e Edge Functions inconsistentes.
---

# QA & Release Guardian — Evidência Antes de "Pronto"

Skill de qualidade e liberação do monorepo Tambli (`/Volumes/ALYSON THIAGO/PROJETOS/APPS/TEKNIX`). Está **subordinada à `flow-master-architect`**. Ela não implementa produto: ela impede que uma entrega incompleta, simulada ou não verificada seja declarada concluída.

**Definição de pronto:** código compilando + comportamento real validado + evidência anexada + riscos declarados. Sem isso, o status é "em andamento", não "concluído".

---

## 1. Stack e Comandos Reais

| App | Porta | Build real | Lint |
| :--- | :--- | :--- | :--- |
| FLOW | `3000` | `pnpm --filter ./apps/flow build` (`next build --webpack`, Next 16.3.1) | `eslint` |
| HUB | `5174` | `pnpm --filter @tambli/hub build` (`tsc -b && vite build`) | `oxlint src` |
| SITE | `5173` | `pnpm --filter @tambli/site build` (sitemaps + `tsc -b` + vite + prerender SEO) | `oxlint` |
| MARKETPLACE | `5177` | `pnpm --filter @tambli/marketplace build` | `oxlint src` |
| PLAY | `5176` | `pnpm --filter @tambli/play build` | `oxlint src` |
| DEVELOPERS | `5178` | `pnpm --filter @tambli/developers build` | `oxlint src` |
| Monorepo | — | `pnpm build:all` (`turbo run build`) | `pnpm turbo run lint` |

- Gerenciador: `pnpm@9.15.0`; orquestração: Turborepo `^2.5.0`; workspaces em `pnpm-workspace.yaml`.
- `turbo.json` declara `build`, `dev`, `lint` e `typecheck` (este depende de `^build`).
- FLOW não tem script `typecheck`; use `npx tsc --noEmit` dentro de `apps/flow`.
- SITE depende de `scripts/generate-sitemaps.mjs` e `scripts/prerender-seo.mjs`; build quebrado nesses scripts reprova o release.

---

## 2. Proibições Absolutas em Fluxo Comercial

Nenhum destes pode existir em produção ou ser introduzido:

- **Mock/seed como fonte**: `INITIAL_ORDERS`, `INITIAL_FINANCIALS`, `INITIAL_SELLER`, arrays default de catálogo, contadores estáticos.
- **`localStorage` como fonte de verdade**: sessão de vendedor (`tmk_auth_seller`), pedidos, devoluções (`tambli_mkp_returns_v1`), ofertas, financeiro, preferências de Buy Box.
- **`unified_products.json` / middleware `/api/unified-products`**: dev-only; nunca fonte do SITE/HUB em produção.
- **KV JSONB `marketplace_store_state`**: não é Single Source of Truth de estado relacional crítico.
- **IDs fictícios**: `TMK...BR`, `REV...BR`, `DEV-XXXXXX`, `ORD-${Date.now()}` como pedido real.
- **Fallback de boleto/checkout hardcoded** ou pedido mockado em lista.
- **Valores financeiros aceitos do cliente** (`total`, `price`, `payment_status`) sem recálculo server-side.
- **Segredo em bundle** ou `service_role` no frontend.
- **Rota placeholder/redirect silencioso** apresentado como funcionalidade pronta.

**Regra:** DEMO só existe quando explicitamente configurado como DEMO e nunca no caminho de compra, pedido, pagamento ou repasse.

---

## 3. Gates de Qualidade (ordem obrigatória)

1. **Escopo e impacto:** qual app, quais consumidores, quais rotas, quais tabelas, quais integrações.
2. **Typecheck/build do app alterado** (e dos consumidores diretos).
3. **Lint** sem novos erros.
4. **Validação funcional real** com Supabase real (não mock), incluindo estados vazio, erro e sucesso.
5. **Rotas críticas** do domínio alterado.
6. **RLS/isolamento** quando houver dado por usuário/vendedor.
7. **Responsividade** `1440+`, `1024–1366`, `768`, `390`, `360` para UI.
8. **Regressão cruzada:** HUB não quebra SITE; SITE não quebra FLOW; MARKETPLACE não vaza dados.
9. **Release:** migrations, envs, Edge Functions e rollback documentados.

---

## 4. Matriz Mínima de Smoke Test por App

### SITE (`5173`)
- [ ] `/` carrega com conteúdo publicado real.
- [ ] `/produto/:sku` e `/produto/:cat/:slug` abrem PDP com oferta/estoque reais.
- [ ] `/sacola` mantém itens e agrupamento por vendedor.
- [ ] `/checkout` calcula total no servidor e conclui pedido real (sandbox quando aplicável).
- [ ] `/conta`, `/pedidos`, `/itens-salvos`, `/buscar-pedido`, `/login` preservados.
- [ ] Página dinâmica publicada abre; draft não vaza.
- [ ] Nenhuma chamada a `localhost:5174`/`localhost:3000` hardcoded em produção.

### HUB (`5174`)
- [ ] `/hub/produtos`, `/hub/pedidos`, `/hub/financeiro`, `/hub/marketplace/*` leem Supabase real.
- [ ] Criar/editar produto reflete no catálogo e não muda slug público sem ação explícita.
- [ ] Page Builder salva schema e publicação aparece no SITE; rascunho não aparece.
- [ ] Permissões: `MASTER`/`ADMIN` acessam; perfil sem permissão recebe negação.
- [ ] Nenhuma tela depende de `unified_products.json` ou `localStorage` para operar.

### MARKETPLACE (`5177`)
- [ ] Login via Supabase Auth; vendedor A não vê dados do vendedor B.
- [ ] Ofertas, pedidos, envios, devoluções e financeiro persistem no banco.
- [ ] Aprovação no HUB reflete permissão real de publicação.
- [ ] Nenhum código fictício de etiqueta/devolução é gerado.

### FLOW (`3000`)
- [ ] Rotas operacionais exigem staff ativo.
- [ ] Webhooks do Mercado Livre/TikTok/Shopee/Amazon/Magalu respondem ao desafio/assinatura.
- [ ] Crons exigem `CRON_SECRET`; nenhum executa sem header.
- [ ] Sync de pedidos/estoque não duplica efeito.

### PLAY (`5176`) e DEVELOPERS (`5178`)
- [ ] Checkout não duplica regra de negócio do core.
- [ ] Contratos/documentação consumidos são reais e tipados.

---

## 5. Testes Existentes no Repo (usar, não inventar)

O repositório **não possui uma suíte E2E Playwright versionada** para os 6 apps. Existe automação em Python (`services/browser/playwright_worker.py`) e scripts de verificação em `scripts/`:

- `scripts/test-rls-deep-audit.ts` — auditoria profunda de RLS (exige `SUPABASE_SERVICE_ROLE_KEY` e anon key).
- `scripts/test-required-suite-a-to-g.ts` — suíte obrigatória de serviços de catálogo/estoque.
- `scripts/audit-all-migrations.mjs` — checagem de tabelas/estruturas de migration.
- `scripts/test-table-permissions-matrix.ts`, `scripts/test-hub-real-operational-flow.ts`, `scripts/test-page-builder-full-suite.ts`, `scripts/test-multichannel-suite.ts`.
- `scripts/e2e-perto.mjs` / `scripts/e2e-perto-runner.mjs` — E2E do Tambli Perto com cleanup isolado por IDs capturados.
- `scripts/test-migration-023-validation.ts`.

**Regras de uso:**
- Script que exige service role roda **somente local/CI seguro**, nunca no navegador.
- Não usar `delete().neq()` nem limpeza global em teste.
- Se a cobertura não existir, declarar "validação manual" com rotas e passos — não afirmar "E2E completo".
- Novo teste deve ser determinístico, isolado e limpar apenas o que criou.

---

## 6. Quando Usar

- Antes de declarar qualquer tarefa concluída.
- Antes de release/deploy de HUB, SITE, MARKETPLACE, PLAY, DEVELOPERS, FLOW ou `api/`.
- Após alteração de schema, RLS, Edge Function, webhook, checkout ou catálogo.
- Ao revisar PR com mudança de dados, rota pública ou fluxo financeiro.
- Ao investigar regressão entre apps.

---

## 7. Fronteiras / O que NÃO Fazer

- **Não** declarar "concluído" sem comando executado e resultado.
- **Não** aceitar "funciona na minha máquina" como evidência.
- **Não** validar fluxo comercial com mock, seed, `localStorage` ou JSON dev-only.
- **Não** rodar build apenas no app alterado quando o contrato é consumido por outro app.
- **Não** marcar teste como passado sem executá-lo.
- **Não** esconder erro de typecheck/lint atrás de `any`, `@ts-ignore` ou exclusão de arquivo.
- **Não** aplicar migration destrutiva, editar migration aplicada ou resetar banco para "limpar" teste.
- **Não** fazer commit/push/deploy sem autorização explícita.
- **Não** alterar `apps/flow` para fazer o teste do HUB/SITE passar.
- **Não** substituir evidência por opinião ou screenshot sem contexto de rota/viewport.

---

## 8. Checklist de Release

### 8.1 Código
- [ ] `npx tsc --noEmit` (ou `tsc -b`) no(s) app(s) alterado(s) sem erro.
- [ ] Build do(s) app(s) alterado(s) concluído.
- [ ] Lint sem novos erros.
- [ ] Nenhum `any`/`@ts-ignore` novo usado para mascarar falha.
- [ ] Nenhum `console.log` de segredo/PII.

### 8.2 Dados e segurança
- [ ] Migrations novas são incrementais e revisadas.
- [ ] Cópias em `supabase/migrations/`, `apps/flow/supabase/migrations/` e `apps/hub/supabase/migrations/` não foram editadas fora de escopo.
- [ ] RLS habilitada e testada nas tabelas tocadas.
- [ ] Isolamento por `seller_id` validado com dois vendedores.
- [ ] Nenhum mock/localStorage/JSON dev-only no caminho comercial.
- [ ] Nenhum `service_role`/segredo exposto no bundle.
- [ ] `sql-exec` e `create-order` legado ausentes; `api/internal/migrate-fiscal.ts` permanece 410.

### 8.3 Integrações e deploy
- [ ] Webhooks com assinatura e idempotência.
- [ ] Crons com `CRON_SECRET` fail-closed e schedule no `vercel.json` correto.
- [ ] Edge Functions implantadas com segredos e JWT configurados.
- [ ] `vercel.json` sem rewrite órfão ou rota pública indevida.
- [ ] Variáveis de ambiente existentes no destino (sem imprimir valores).
- [ ] Plano de rollback descrito (reverter deploy, migration compensatória, feature flag).

### 8.4 Evidência anexada
- [ ] Comandos executados + saída resumida.
- [ ] Rotas testadas + resultado observado.
- [ ] Viewports testados (UI).
- [ ] Casos negativos: sem auth, sem permissão, assinatura inválida, duplicata.
- [ ] Arquivos alterados e impacto declarado.
- [ ] Riscos residuais e pendências explícitas.

---

## 9. Formato Obrigatório de Relatório

```text
STATUS: CONCLUÍDO | CONCLUÍDO COM RESSALVAS | NÃO CONCLUÍDO
ESCOPO: <app/rota/tabela/integração>
ALTERAÇÕES: <arquivos>
VERIFICAÇÃO:
  - typecheck/build: <comando> → <resultado>
  - lint: <comando> → <resultado>
  - funcional: <rota/caso> → <resultado>
  - segurança/RLS: <caso> → <resultado>
  - responsividade: <viewports> (se UI)
EVIDÊNCIA: <saída/log/print referenciado>
RISCOS/PENDÊNCIAS: <lista>
```

Se qualquer gate P0 da `security-guardian` falhar, o status máximo é **NÃO CONCLUÍDO**. Se um gate não se aplica, diga por quê — não omita.
