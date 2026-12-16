---
name: commerce-specialist
description: >-
  Especialista na experiência pública de compras do SITE Tambli (apps/site, porta
  5173) e checkout (apps/play, porta 5176). Cobre vitrine, PDP, rotas públicas,
  carrinho multi-vendedor, checkout seguro server-side, conta do cliente e
  identidade visual oficial do SITE.
---

# Commerce Specialist — Experiência do Comprador (`apps/site` & `apps/play`)

Use esta skill para qualquer tarefa em `apps/site` (porta oficial `5173`, `strictPort: true`) e no fluxo de checkout em `apps/play` (`5176`). O SITE apresenta conteúdo publicado e converte compradores; nunca contém lógica administrativa.

---

## 1. Regras de Roteamento Público (`apps/site/src/App.tsx`)

- **Ordem de rotas segura:** Nunca deixar uma rota genérica `/:slug` capturar rotas de 1 segmento antes de páginas publicadas pelo Page Builder (`DynamicPage`) ou segmentos (`SegmentPage`, ex.: `/ferramentas`, `/black-friday`). Produtos devem usar prefixos explícitos (`/produto/:sku`, `/produto/:cat/:slug`).
- **Páginas nativas protegidas do sistema:** Preservar integralmente `/conta`, `/pedidos`, `/itens-salvos`, `/sacola`, `/buscar-pedido`, `/login` e `/checkout`.
- **Sem URLs hardcoded de ambiente local:** Nunca deixar `http://localhost:5174` em componentes públicos (ex.: `StorefrontHome.tsx`, `NewsArticle.tsx`); usar variáveis de ambiente/configuração.

---

## 2. Catálogo, Carrinho e Checkout Seguro

1. **Catálogo de Produção:**
   - Consumir dados publicados do Supabase (`storefront_products`, ofertas ativas e `pages` publicadas).
   - Nunca priorizar o middleware dev-only `/api/unified-products` (`unified_products.json`) nem mesclar ofertas simuladas de `localStorage` (`marketplaceCoreService`).
2. **Carrinho Multi-Vendedor & Frete:**
   - Estruturar itens do carrinho com `product_id`, `offer_id` e `seller_id`, permitindo agrupamento por vendedor e cálculo de frete por origem.
3. **Checkout & Integridade Financeira (P0):**
   - O cliente envia apenas referências (`product_id`/`offer_id`, `quantity`, cupom, endereço).
   - Preços, descontos, frete, disponibilidade de estoque e `payment_status` são **sempre calculados e validados no servidor** (`create-order` / API segura).
   - **Proibido** manter fallback de boleto hardcoded (`checkout.ts`) ou pedidos mockados em `OrdersList.tsx`.
   - Devoluções solicitadas pelo comprador (`OrderReturnModal.tsx`) devem persistir no Supabase, nunca gerar `DEV-XXXXXX` em `localStorage`.

---

## 3. Identidade Visual do SITE

- O SITE segue o Design System Público oficial Tambli (padrão editorial/Apple: Top Announcement Ribbon, Global Header translúcido, Hero Tiles, Mosaico 2x2, PDP com Local Nav e storytelling, Rodapé de 5 colunas).
- **Não** misturar componentes administrativos do HUB no SITE.

---

## 4. Verificação Obrigatória

- Rodar `npx tsc --noEmit` em `apps/site` (e `apps/play` se alterado).
- Validar rotas públicas principais (`/`, `/produto/:sku`, `/sacola`, `/checkout`, `/conta`, `/pedidos`, páginas dinâmicas) e garantir ausência de fallbacks mockados em produção.
