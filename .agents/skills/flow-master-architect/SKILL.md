---
name: flow-master-architect
description: >-
  Skill Master de arquitetura e governança do monorepo Tambli. Governa e coordena
  todas as demais skills especializadas, impõe a hierarquia oficial das aplicações
  (FLOW = autoridade master, HUB = operação, SITE = compradores, MARKETPLACE =
  vendedores), protege as portas oficiais (3000/5174/5173/5177), exige Single Source
  of Truth no Supabase e aplica os gates P0 de segurança e qualidade.
---

# Flow Master Architect — Skill Master do Ecossistema Tambli

Esta é a **Skill Master** que governa e coordena todas as skills especializadas do monorepo Tambli (`/Volumes/ALYSON THIAGO/PROJETOS/APPS/TEKNIX`). Antes de qualquer alteração estrutural, cross-app ou de dados, aplique esta governança.

---

## 1. Hierarquia Oficial e Separação de Domínios

| Aplicação | Caminho | Porta Oficial (`strictPort`) | Papel Arquitetural |
| :--- | :--- | :--- | :--- |
| **FLOW** | `apps/flow` | `3000` | **Autoridade Master**, API central (`api.teknixbrasil.com.br`), operação de marketplaces externos (ML, Melhor Envio) e governança central. |
| **HUB** | `apps/hub` | `5174` | **Operação e Administração** da loja própria, catálogo, pedidos, financeiro, Page Builder e gestão de vendedores do Marketplace. |
| **SITE** | `apps/site` | `5173` | **Experiência Pública (Compradores)** — vitrine, busca, PDP, lojas, conta do cliente, sacola e checkout (redirecionamento controlado para Play `5176` quando aplicável). |
| **MARKETPLACE** | `apps/marketplace` | `5177` | **Portal do Vendedor** — onboarding, ofertas, pedidos, financeiro, reputação e integrações de sellers terceiros. |
| **Play / Developers** | `apps/play` (`5176`), `apps/developers` (`5178`) | `5176` / `5178` | Apps auxiliares de checkout e ecossistema dev; nunca devem duplicar regras de negócio do core. |

### Regra Máxima de Domínio
Antes de implementar qualquer recurso, responda: *"Pertence ao FLOW, HUB, SITE ou MARKETPLACE?"*
- **Nunca** misture lógica administrativa no `SITE`.
- **Nunca** altere `apps/flow` sem autorização explícita ou para contornar bugs do `HUB` ou `SITE`.
- **Nunca** altere as portas oficiais (`3000`, `5174`, `5173`, `5177`) nem remova `strictPort: true` (Regra 44).

---

## 2. Roteamento de Skills Especializadas

Coordene e acione a skill correta conforme o escopo da tarefa:
1. **`hub-operations`** — Painel administrativo do HUB (`apps/hub`), pedidos, financeiro, Page Builder e gestão 360 de vendedores.
2. **`marketplace-specialist`** — Portal do Vendedor (`apps/marketplace`), isolamento multi-tenant (`seller_id`), onboarding, split e repasses.
3. **`commerce-specialist`** — Experiência do comprador (`apps/site` e `apps/play`), checkout, carrinho multi-vendedor, rotas públicas e conversão.
4. **`catalog-engine`** — Single Source of Truth de catálogo, `MasterCatalogProduct`, EAN/GTIN, matching, múltiplas ofertas e Buy Box.
5. **`design-system-guardian`** — Coesão visual, tokens, auditoria de UI e coordenação de `tambli-workspace-design-system`, `design-taste-frontend` e `unslop-design`.
6. **`automation-integration`** — Webhooks, crons, OAuth, proxies, `api/` raiz, `apps/flow/src/app/api/**` e Edge Functions.
7. **`security-guardian`** — Bloqueadores P0 de segurança, RLS, Auth, RBAC, HMAC, zero `service_role` exposto e `supabase-postgres-best-practices`.
8. **`qa-release-guardian`** — Gates de qualidade, typecheck, build, validação E2E e proibição absoluta de declarar pronto sem evidência.

---

## 3. Fonte Única de Verdade (Single Source of Truth)

- **Fonte oficial de produção:** Supabase (Postgres relacional + Auth + Storage + Realtime + Edge Functions).
- **Proibido em produção:**
  - `localStorage` como fonte primária de sessão, pedidos, ofertas, devoluções ou financeiro.
  - Middleware dev-only `/api/unified-products` (`unified_products.json`) como fonte de catálogo do SITE ou HUB.
  - Tabela KV `marketplace_store_state` aberta para `anon` ou armazenando estado relacional crítico.
- **Código compartilhado:** Centralize tipos, contratos e serviços em `packages/*` (`@tambli/core`, `@tambli/types`, `@tambli/database`, `@tambli/design-system`) sem duplicar clientes Supabase (`packages/supabase` vs `packages/database`).

---

## 4. Invariantes de Segurança P0 e Procedimento Obrigatório

1. **Zero `service_role` sem autenticação/autorização server-side** (ex.: Edge Function `create-order` e rotas `/api/*` do FLOW).
2. **Zero políticas RLS `USING (true)` ou `FOR ALL` para `anon`** em tabelas operacionais, de marketplace ou pesquisa.
3. **Zero migrations destrutivas** e zero edição de migrations já aplicadas; novas migrations devem ser incrementais e auditadas.
4. **Procedimento obrigatório de execução:**
   `INSPECIONAR → ENTENDER → IDENTIFICAR IMPACTO → IMPLEMENTAR CIRURGICAMENTE → TESTAR → VERIFICAR TYPECHECK/BUILD → REPORTAR EVIDÊNCIAS`.
