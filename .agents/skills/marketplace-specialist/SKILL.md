---
name: marketplace-specialist
description: >-
  Especialista no Portal do Vendedor e ecossistema Marketplace Multivendedores
  (apps/marketplace, porta 5177). Garante isolamento multi-tenant via Supabase Auth
  + RLS por seller_id, persistência relacional real (sem localStorage/seeds),
  split de pagamento, reputação, envios e devoluções.
---

# Marketplace Specialist — Portal do Vendedor (`apps/marketplace`)

Use esta skill para qualquer tarefa em `apps/marketplace` (porta oficial `5177`, `strictPort: true`) e nos fluxos de vendedores compartilhados com `packages/core` e `apps/hub`.

---

## 1. Isolamento Multi-Tenant (Regra P0)

- **Identidade real obrigatória:** A sessão do vendedor deve vir exclusivamente do **Supabase Auth** (`auth.uid()`), mapeado no banco para `seller_id` (ex.: `marketplace_sellers.user_id = auth.uid()`).
- **Proibido confiar em `localStorage`:** Nunca usar `tmk_auth_seller` ou qualquer chave de `localStorage` como fonte primária de autenticação ou autorização em `MarketplaceAuthContext.tsx`.
- **RLS por `seller_id`:** Toda tabela do marketplace (`sellers`, `seller_offers`, `marketplace_orders`, `marketplace_order_nfe`, `marketplace_support_tickets`, `marketplace_questions`, `marketplace_offer_views`, repasses, devoluções) deve restringir leitura e escrita ao próprio `seller_id` do usuário autenticado (ou staff autorizado do HUB/FLOW).

---

## 2. Eliminação de Simulações e Persistência Real

Substituir gradualmente e nunca introduzir novos estados simulados:
- **Onboarding e aprovação:** Persistir status real no Supabase; aprovação no HUB deve refletir imediatamente na permissão de publicação do vendedor.
- **Pedidos, Etiquetas e Devoluções:** Nunca gerar códigos fictícios (`TMK...BR`, `REV...BR`) ou persistir em `INITIAL_ORDERS` / `tambli_mkp_returns_v1` (`localStorage`). Integrar com tabelas relacionais e transportadora real.
- **Financeiro e Split:** Todo pagamento de pedido multivendedor deve contemplar cálculo transparente de comissão (`application_fee` / split real no Mercado Pago) e ledger relacional de repasses — nunca `INITIAL_FINANCIALS` em memória.
- **Lojas Públicas (`/loja/:store`):** Consumir dados reais do vendedor e suas ofertas ativas no Supabase, nunca `INITIAL_SELLER` hardcoded.

---

## 3. Higiene de Rotas e UI do Portal do Vendedor

- **Navegação coerente:**
  - Logo e botão "Voltar" para vendedor autenticado devem apontar para `/painel` (nunca para a landing pública `/`).
  - Ação "Ir para comprar no Tambli" deve apontar para a URL configurada do `SITE` (`5173` em dev), nunca para `/`.
  - Eliminar links mortos (`href="#"`) e URLs hardcoded (`http://localhost:5178`).
- **Dados reais na Sidebar:** Nunca exibir contadores estáticos (`'3'`, `'2'`) ou identidade hardcoded (`SELLER_ACCOUNT` / `TEKNIX Oficial`) ignorando o vendedor logado.
- **Sem rotas duplicadas:** Consolidar `/vendas` vs `/pedidos`, `/metricas` vs `/desempenho` e `/configuracoes/*` vs query params `?tab=...`.

---

## 4. Verificação Obrigatória

- Rodar `npx tsc --noEmit` em `apps/marketplace`.
- Testar isolamento: garantir que um vendedor A não consegue ler ou mutar ofertas, pedidos, NF-e ou `payoutPixKey` do vendedor B.
