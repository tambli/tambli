# TAMBLI — MÓDULO COMPRAS
## ESPECIFICAÇÃO GLOBAL DO PRODUTO

> **Princípio Tambli:** o usuário não precisa entender o sistema. O sistema precisa entender o que o usuário quer fazer e entregar o caminho mais curto possível.

==================================================
1. ONDE O MÓDULO DEVE FICAR
==================================================

Compras faz parte da plataforma modular principal da Tambli (`apps/platform`).

Compras NÃO é:
- um novo sistema;
- um novo monorepo;
- uma nova autenticação;
- uma nova plataforma;
- um e-commerce separado.

Compras é um MÓDULO da platform.

A arquitetura da Tambli segue:
1 conta → 1 empresa/tenant → 1 plataforma → vários módulos opcionais.

==================================================
2. DOMÍNIO E ROTAS
==================================================

Usar o mesmo domínio/subdomínio da platform.
NÃO criar `compras.tambli...` como produto isolado.
Estrutura de rotas dentro da Platform:
- `/compras` — Home / Busca Universal
- `/compras/analisar` — Análise de viabilidade de produto
- `/compras/fornecedores` — Fornecedores (com modelo Freemium)
- `/compras/oportunidades` — Radar de Compra / Oportunidades
- `/compras/historico` — Histórico de análises

==================================================
3. OBJETIVO DO COMPRAS
==================================================

Central para ajudar pequenos comerciantes e vendedores a:
DESCOBRIR O QUE COMPRAR + SABER SE VALE A PENA + ENCONTRAR ONDE COMPRAR.

Antes de comprar mercadoria para tentar vender no Mercado Livre, Shopee, loja própria ou qualquer outro canal, o comerciante consulta a Tambli. A Tambli transforma informações complexas em decisões simples.

==================================================
4. PRINCÍPIO GLOBAL DE UX
==================================================

CLAREZA + SIMPLICIDADE + TUDO MASTIGADO.
Conceito: CLICOU → RESOLVEU → PRONTO.
Sem termos excessivamente técnicos (como margem de contribuição) quando não necessários.

==================================================
5. ENTRADA PRINCIPAL
==================================================

Uma única barra inteligente:
"Digite um produto, cole um link ou informe o código de barras..."
Aceita:
1. Nome do produto
2. URL de anúncio/produto (Mercado Livre, Shopee, etc.)
3. EAN/GTIN/código de barras
4. SKU quando aplicável

==================================================
6. PRODUCT SEARCH ENGINE & CONNECTORS
==================================================

Arquitetura multi-fontes:
INPUT → Product Resolver → Connectors (Mercado Livre, Magalu, Shopee, Amazon, Google Shopping, Tambli, Fornecedores) → Product Matching (EAN/GTIN, marca/modelo, atributos, match_confidence) → Price Normalizer → Viabilidade Tambli → Resposta simples.

Conclusão mastigada:
🟢 Boa margem estimada
🟡 Margem apertada
🔴 Provável prejuízo
"Para atingir sua meta, tente comprar por até R$ X."

==================================================
7. FORNECEDORES & MODELO FREEMIUM
==================================================

- Lista de fornecedores verificados com contato, atacado e pedido mínimo.
- Grátis: número limitado de análises e visualização de fornecedores selecionados.
- Pro: fornecedores adicionais (🔒 PRO), contatos de WhatsApp, tabelas de atacado, Radar avançado.
- Oferta própria Tambli quando houver em estoque.

==================================================
8. RADAR & HISTÓRICO
==================================================

- Radar de Oportunidades para vendedores que buscam o que comprar.
- Histórico completo de produtos consultados para decisões futuras.
