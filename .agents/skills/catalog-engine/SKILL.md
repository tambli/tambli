---
name: catalog-engine
description: >-
  Especialista no motor de catálogo central do Tambli (packages/core e Supabase).
  Unifica Single Source of Truth de produtos canônicos (MasterCatalogProduct),
  validação EAN/GTIN, Product Matching, múltiplas ofertas por produto (SellerOffer),
  Buy Box e separação entre histórico do produto e reputação do vendedor.
---

# Catalog Engine — Catálogo Central, Matching e Buy Box

Use esta skill para projetar, corrigir ou evoluir o catálogo unificado do ecossistema Tambli em `packages/core/src/marketplace/*`, `apps/hub`, `apps/marketplace` e `apps/site`.

---

## 1. Eliminação de Fontes Fragmentadas (Single Source of Truth)

Atualmente o catálogo sofre com fragmentação entre `unified_products.json` (dev-only), `localStorage` (`marketplaceCoreService`), KV `marketplace_store_state` (`sellersAdminStore`), `store_products` (HUB) e `products` (FLOW).
- **Regra obrigatória:** Toda leitura e escrita de catálogo em produção deve convergir para tabelas relacionais no Supabase com contrato tipado em `@tambli/types` / `@tambli/core`.
- **Nunca** adicionar novos produtos canônicos hardcoded em arrays default (`mc-parafusadeira-20v`, etc.) nem depender de `vitePluginUnifiedProducts` para produção.

---

## 2. Arquitetura do Catálogo Central

1. **Produto Canônico (`MasterCatalogProduct`):**
   - Representa a entidade única do item (título normalizado, marca, categoria, especificações técnicas, mídia canônica, `ean`/`gtin` único).
   - Separado de dados operacionais internos (custo, estoque de marketplace externo do FLOW).
2. **Validação EAN / GTIN & Product Matching:**
   - Validar formato e dígito verificador EAN-13 / GTIN-14 antes de cadastrar ou vincular.
   - Deduplicação real no backend (índice único em `ean`/`gtin` + matching assistido por marca/modelo/atributos), substituindo busca ingênua `includes(q)` no frontend.
3. **Múltiplas Ofertas por Produto (`SellerOffer`):**
   - Um produto canônico aceita **N ofertas** de vendedores distintos (incluindo a loja própria Tambli como seller 1P).
   - **Corrigir padrão quebrado:** Nunca usar `.find(o => o.product_id === product.id)` retornando apenas a primeira oferta; retornar todas as ofertas elegíveis ordenadas pelo motor de Buy Box.

---

## 3. Motor de Buy Box e Ranking

- **Buy Box real:** Selecionar a oferta vencedora na PDP com base em critérios objetivos e auditáveis:
  - Preço total entregue (preço + frete),
  - Prazo de entrega / fulfillment,
  - Estoque disponível confirmado,
  - Reputação real do vendedor (taxa de cancelamento, atraso, reclamações).
- **Separação Produto vs. Vendedor:**
  - Avaliações e histórico de vendas do **produto** pertencem ao `MasterCatalogProduct`.
  - Reputação e SLA pertencem ao **vendedor**.
  - **Proibido** retornar métricas hardcoded (`salesCount: 142`, `rating: 4.9`) em `toSellerProduct()` ou `rankingEngine.ts`.

---

## 4. Verificação Obrigatória

- Rodar `npx tsc --noEmit` nos apps consumidores (`apps/site`, `apps/hub`, `apps/marketplace`).
- Validar que uma PDP com múltiplas ofertas exibe a oferta vencedora do Buy Box e lista as demais ofertas disponíveis com `seller_id` e `offer_id` distintos.
