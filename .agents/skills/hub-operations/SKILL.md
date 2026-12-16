---
name: hub-operations
description: >-
  Especialista em operação administrativa no HUB Tambli (apps/hub, porta 5174).
  Cobre gestão de produtos, pedidos, financeiro, fiscal, Page Builder, publicações
  do SITE e painel 360 de vendedores do Marketplace, sempre sobre Supabase real e
  sem dependências dev-only.
---

# Hub Operations — Operação Administrativa (`apps/hub`)

Use esta skill para qualquer tarefa em `apps/hub` (porta oficial `5174`, `strictPort: true`). O HUB administra a loja própria, as publicações do SITE e a governança operacional dos vendedores do Marketplace.

---

## 1. Responsabilidades Oficiais do HUB

- **Catálogo & Estoque da Loja Própria:** `/hub/produtos`, `/hub/categorias`, `/hub/avisos-estoque`, `/hub/destaques`, `/hub/tabelas-de-precos`.
- **Pedidos, Envios & Clientes:** `/hub/pedidos`, `/hub/envios`, `/hub/clientes`.
- **Financeiro & Fiscal:** `/hub/financeiro`, `/hub/pagamentos`, `/hub/notas-fiscais`.
- **Promoções, Blog & Ads:** `/hub/descontos`, `/hub/cupons`, `/hub/promocoes`, `/hub/blog`, `/hub/ads`.
- **Gestão de Marketplace (Admin):** `/hub/marketplace/*` e Visão 360 do Vendedor (`/hub/marketplace/vendedor/:id`).
- **Page Builder & Publicação:** Schema unificado salvo no Supabase (`pages`) e consumido em modo publicado pelo `SITE` (`apps/site`).
- **Governança & Colaboradores:** `/hub/governanca`, `/hub/usuarios`, `/hub/configuracoes`, `/hub/integracoes`.

---

## 2. Regras Técnicas e Causa Raiz no HUB

1. **Fonte de Dados Real:**
   - Leia e grave diretamente nas tabelas relacionais do Supabase (`products`, `store_categories`, `store_orders`, `pages`, tabelas relacionais de marketplace).
   - **Não** dependa de `/api/unified-products` (`unified_products.json`), `localStorage` (`sellersAdminStore`) ou dados mockados em `SettingsHub.tsx`.
2. **Contrato HUB ↔ FLOW:**
   - O proxy `/api/*` do HUB aponta para `http://localhost:3000` (FLOW). Antes de consumir um endpoint do FLOW (ex.: `focus-nfe`, `mercadopago`, `/api/admin/collaborators/invite`), valide que a rota existe, exige autenticação de staff e retorna contrato tipado.
3. **Edge Functions do HUB (`apps/hub/supabase/functions/*`):**
   - `create-order`: nunca aceitar `total`, `price` ou `payment_status` crus do cliente; recalcular tudo server-side e validar estoque.
   - `mercadopago-webhook`: validar assinatura HMAC (`x-signature`) e manter idempotência.
   - `sql-exec`: proibida em produção; nunca criar ou manter endpoints de execução SQL arbitrária.
4. **Page Builder & Rotas:**
   - Editar uma página nunca altera seu `slug` público automaticamente.
   - Rascunhos (`draft`) nunca devem vazar para visitantes públicos no `SITE`.
   - Evite deixar rotas placeholder (`/hub/assinaturas`) ou redirects silenciosos sem decisão explícita de produto.
5. **Isolamento de Domínio:**
   - O HUB não opera marketplaces externos diretamente (domínio do FLOW) nem renderiza a vitrine pública (domínio do SITE).
   - Mantenha a separação entre **custo operacional** e **preço de venda da loja**.

---

## 3. Verificação Obrigatória

- Rodar `npx tsc --noEmit` em `apps/hub` após alterações.
- Validar que não há chamadas a `localhost:5174` ou `localhost:3000` hardcoded em código de produção.
- Conferir RLS e permissões RBAC (`MASTER`, `ADMIN`, `EDITOR`, `CATALOG`, `MARKETING`, `FINANCE`, `SUPPORT`) para qualquer nova tela ou mutation.
