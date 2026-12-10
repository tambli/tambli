# ==============================================================
# TAMBLI INTELLIGENCE ENGINE & MARKETPLACE ARCHITECTURE V1
# ESPECIFICAÇÃO MESTRE OFICIAL DO MOTOR DE MARKETPLACE
# ==============================================================
#
# LEMA ESTRATÉGICO:
# "Tambli = o marketplace que trabalha para o comprador E para quem vende."
#
# Para quem compra: "Descubra a melhor compra para você."
# Para quem vende:  "Descubra onde estão suas próximas vendas."
# Assinatura:        "Descubra. Escolha. Compre."
# ==============================================================

## 1. PRINCÍPIO SOBERANO DE GOVERNANÇA (FAIR RANKING)

1. **Separação Radical de Ações Comerciais vs. Selos de Mérito:**
   - O vendedor configura exclusivamente **condições comerciais**: preço, desconto, estoque destinado, campanhas, frete grátis, parcelamento e prazo declarado.
   - A Tambli concede **mérito de forma 100% algorítmica e auditável**: *Mais Vendido*, *Em Alta*, *#1 da Categoria*, *Preço Baixou*, *Reputação*, *Tambli Rápido* e *Recomendado*.
   - **NENHUM selo de mérito pode ser autodeclarado ou comprado pelo vendedor.**
2. **Patrocinado vs. Orgânico:**
   - Produtos impulsionados por publicidade são explicitamente identificados com o selo `Patrocinado`.
   - Anúncios pagos jamais recebem selos de mérito orgânicos de forma artificial.
3. **Neutralidade do Catálogo:**
   - Produtos de venda própria da Tambli concorrem no mesmo índice e sob as mesmíssimas regras algorítmicas de vendedores terceiros. Não há privilégio velado.

---

## 2. MODELO CANÔNICO DE DADOS: PRODUTO vs. OFERTA vs. VARIANTE

Para evitar duplicação predatória de buscas e permitir concorrência saudável, a modelagem canônica é segregada em 3 níveis:

```text
┌─────────────────────────────────────────────────────────────┐
│                 PRODUTO MESTRE (Catálogo)                   │
│   - EAN / GTIN / Marca / Modelo                             │
│   - Título canônico / Categoria / Ficha técnica global      │
│   - Galeria oficial de imagens                              │
└─────────────────────────────────────────────────────────────┘
                               │
               ┌───────────────┴───────────────┐
               ▼                               ▼
┌───────────────────────────────┐ ┌───────────────────────────────┐
│        VARIANTE (SKU)         │ │        VARIANTE (SKU)         │
│  - Cor: Preto                 │ │  - Cor: Titânio Natural       │
│  - Voltagem / Tamanho: 220V   │ │  - Voltagem / Tamanho: 110V   │
└───────────────────────────────┘ └───────────────────────────────┘
               │                               │
       ┌───────┴───────┐               ┌───────┴───────┐
       ▼               ▼               ▼               ▼
┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
│  OFERTA A   │ │  OFERTA B   │ │  OFERTA C   │ │  OFERTA D   │
│ Vendedor X  │ │ Vendedor Y  │ │ Vendedor X  │ │ Vendedor Z  │
│ R$ 299,00   │ │ R$ 285,00   │ │ R$ 310,00   │ │ R$ 289,00   │
│ Estoque: 20 │ │ Estoque: 5  │ │ Estoque: 12 │ │ Estoque: 50 │
└─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘
```

### Regras de Entidade:
* **Produto Mestre:** Pertence ao catálogo global Tambli. `PUBLICOU → ENTROU NO CATÁLOGO CENTRAL`.
* **Oferta:** Pertence ao vendedor específico (`preço`, `estoque`, `prazo de despacho`, `promoção`, `condição de frete`).
* **Catalog Matching Engine:** Agrupa ofertas com o mesmo GTIN/EAN, marca e modelo em uma única página de produto protagonista, oferecendo opção de *"Ver outras ofertas deste item"*.
* **Buy Box Engine (Oferta Principal):** Não elege simplesmente o menor preço bruto. A oferta campeã é determinada pelo menor **Custo Total + Melhor Experiência**:
  $$\text{Score Buy Box} = \text{Preço Final} + \text{Frete} + \text{Prazo de Entrega} + \text{Seller Score} + \text{Estoque Disponível}$$

---

## 3. CICLO DE VIDA DO ANÚNCIO & AUDITORIA DE CATÁLOGO

Todo anúncio transita obrigatoriamente pelos seguintes estados:

```text
DRAFT → UNDER_REVIEW → ACTIVE ⇄ PAUSED ⇄ OUT_OF_STOCK
                          │
                          ├─→ RESTRICTED (perda temporária de exposição)
                          ├─→ BLOCKED (suspensão por infração/pirataria)
                          └─→ ARCHIVED
```

* **Listing Quality Score (0 a 100):** Analisa título, fotos em alta resolução, completude da ficha técnica, dimensões e descrição. Anúncios com nota cadastral baixa perdem prioridade de busca até que o lojista saneie o cadastro.
* **Antifraude de Catálogo:** Bloqueio automático de *keyword stuffing* (títulos artificiais como "PROMOÇÃO IPHONE SAMSUNG BARATO") e discrepâncias aberrantes de preço (ex: produto de R$ 2.500 cadastrado por R$ 25).

---

## 4. OS 4 PILARES ESTRATÉGICOS DA TAMBLI

### Pilar 1: Descoberta Inteligente para o Comprador
O comprador não recebe uma lista cega de links patrocinados. Ele escolhe como deseja descobrir:
- **Melhor escolha:** Equilíbrio global de reputação, preço total e rapidez.
- **Menor preço:** Menor custo total desembolsado (produto + frete para o CEP informado).
- **Chega mais rápido:** Prioridade para produtos *Tambli Rápido* com entrega garantida.
- **Mais vendido:** Líderes de mercado comprovados por volume relativo da categoria.
- **Perto de você:** Sellers locais com rota expressa de entrega ou retirada.
- **Em alta:** Produtos com maior velocidade e aceleração nas últimas 24h.

### Pilar 2: Algoritmo Explicável para o Vendedor (Explicabilidade Total)
A Tambli nunca derruba ou pune um lojista silenciosamente. Toda alteração no algoritmo gera uma justificativa com diagnóstico acionável:
> **"Sua exposição caiu 21% esta semana."**  
> • 🔴 Atraso logístico: -12 pontos  
> • 🔴 Cancelamentos de iniciativa do vendedor: -9 pontos  
> • 🟢 Avaliações positivas: +7 pontos  
> • 🟡 Estoque em risco de ruptura  
>  
> **Como recuperar:** Despache os próximos pedidos dentro do prazo limite e regularize o estoque para restabelecer o multiplicador de exposição integral.

### Pilar 3: "Chance Tambli" (Exploration Engine para Novos Produtos)
Resolve o problema do vendedor novo sem histórico:
1. Produto novo com cadastro de qualidade e conta saudável recebe uma **cota controlada de tráfego** (ex: 500 impressões qualificadas).
2. O sistema monitora em tempo real: CTR → Favoritos → Adições ao Carrinho → Conversões.
3. Se a conversão for positiva, a exposição é ampliada organicamente (`↑`). Se começar a acelerar, torna-se elegível a `🔥 Em alta`. Se não responder bem, a exposição decai naturalmente (`↓`).

### Pilar 4: Hub como Copiloto Comercial & "Tambli Opportunity"
O Hub Tambli atua como consultor proativo de negócios:
- **Alertas Matinais:** *"Bom dia, sua loja tem 4 oportunidades hoje: Demanda por furadeiras 21V cresceu 38% na sua região; Seu produto X está 8% acima da faixa ideal de conversão."*
- **Previsão de Ruptura:** *"Mantendo o ritmo atual de 30 vendas/dia, seu estoque acaba em 1,3 dia. Ação recomendada: repor estoque."*
- **Tambli Opportunity (Demanda Reprimida):** Identifica buscas com alta intenção de compra sem vendedores competitivos ou com escassez de entrega rápida, avisando os lojistas do segmento para cadastrarem ou abastecerem o catálogo.

---

## 5. REGRAS FORMALIZADAS DOS SUBSISTEMAS DE INTELIGÊNCIA

### 5.1. Decaimento Temporal e Momentum de Vendas
* As vendas são ponderadas em janelas temporais decrescentes:
  $$\text{Janela: } 24\text{h} > 7\text{ dias} > 30\text{ dias} > 90\text{ dias} > \text{Histórico Acumulado}$$
* **`🔥 Em alta` vs `🏆 Mais vendido`:**
  - *Mais vendido* mede posição relativa de volume nos últimos 30 dias.
  - *Em alta* mede aceleração (momentum). Produto com 700 vendas históricas fazendo 80 vendas/dia ganha `🔥 Em alta`, superando produto antigo com 50.000 vendas estagnado em 3 vendas/dia.

### 5.2. Preço Baixou e Antifraude de Promoção
* Cálculo sobre a **mediana real dos últimos 30 dias** arquivada em tabela imutável `price_history`.
* Concessão de `📉 Preço baixou` somente se o preço atual for estritamente menor que 95% da mediana histórica.

### 5.3. Oferta Relâmpago (Flash Offer)
* Condicionada a 5 portões de elegibilidade:
  1. Seller Score >= 75
  2. Product Score >= 70
  3. Estoque físico disponível >= estoque promocional alocado
  4. Desconto real comprovado >= 10% sobre a mediana de 30 dias
  5. Duração máxima de 24 horas
* Ao expirar ou esgotar o estoque, o card retorna de forma autônoma ao preço e estado regular.

### 5.4. Logística e Selo "Tambli Rápido"
* O vendedor não pode autoatribuir entrega expressa. A Tambli audita o cumprimento de prazo real.
* Elegibilidade: **Pontualidade de entrega comprovada >= 95%** e lead time <= 2 dias úteis.

### 5.5. Classificação Semântica de Devoluções & Cancelamentos
* **Arrependimento em 7 dias (CDC):** Peso 0 (isenção do vendedor).
* **Avaria de transporte / embalagem:** Peso 25 (logística).
* **Defeito técnico / vício do produto:** Peso 60 (afeta Seller e Product Score).
* **Produto diferente do anúncio:** Peso 75 (discrepância cadastral grave).
* **Pirataria / falsificação:** Peso 100 com **congelamento preventivo imediato**.

### 5.6. Reputação com Capacidade de Recuperação
* Vendedores que corrigem falhas operacionais recuperam Seller Score progressivamente. Dados recentes têm peso maior que incidentes de 6 meses atrás.

---

## 6. MULTI-SELLER CART & SPLIT OPERACIONAL

Se o comprador incluir itens de 3 vendedores diferentes:
- **Para o cliente:** 1 carrinho único, 1 checkout seguro, 1 pagamento unificado.
- **Para o sistema:** Desmembramento automático em 3 subpedidos (`SellerOrder`), 3 reservas de estoque isoladas, 3 expedições/etiquetas e 3 repasses independentes no ledger financeiro.

---

## 7. ARQUITETURA ORIENTADA A EVENTOS (EVENT-DRIVEN PIPELINE)

O motor não realiza mutações manuais diretas. Ele reage a eventos imutáveis:

```text
EVENTOS DE DOMÍNIO:
  ├─ ORDER_PAID              → Soma volume, atualiza velocidade, audita ranking
  ├─ PRICE_CHANGED           → Registra price_history, valida desconto real
  ├─ STOCK_CHANGED           → Recalcula disponibilidade, emite alertas de ruptura
  ├─ ORDER_DISPATCHED        → Monitora tempo de despacho do lojista
  ├─ ORDER_DELIVERED         → Audita SLA real de entrega (meta 95%)
  ├─ RETURN_OPENED           → Classifica motivo e pondera risco
  ├─ PROMOTION_STARTED       → Valida elegibilidade e inicia contagem
  ├─ REVIEW_CREATED          → Atualiza Product Score e confiança
  └─ SEARCH_PERFORMED        → Alimenta demanda reprimida e intenção de busca
         │
         ▼
TAMBLI INTELLIGENCE ENGINE (Rules Engine Central)
         │
         ▼
ESTADO PUBLICADO DO CATÁLOGO & EXPOSIÇÃO (Dynamic Cards & Home)
```

---

## 8. STATUS DA IMPLEMENTAÇÃO NA BASE DE CÓDIGO

- [x] Contratos e Tipos Canônicos criados em `packages/core/src/marketplace/intelligence/types.ts`
- [x] `TambliSalesEngine` (milestones e momentum) em `salesEngine.ts`
- [x] `TambliReputationEngine` (Seller & Product Score com 5 tiers de exposição) em `reputationEngine.ts`
- [x] `TambliPricingEngine` (mediana 30d e preço baixou) em `pricingEngine.ts`
- [x] `TambliPromotionEngine` (validação de Oferta Relâmpago e countdown) em `promotionEngine.ts`
- [x] `TambliRankingEngine` (fórmula de 9 fatores e Best Seller por categoria) em `rankingEngine.ts`
- [x] `TambliLogisticsEngine` (SLA Tambli Rápido) em `logisticsEngine.ts`
- [x] `TambliRiskEngine` (classificação semântica de devoluções) em `riskEngine.ts`
- [x] `TambliIntelligenceService` (orquestrador de payload para cards dinâmicos e coleções da Home) em `intelligenceService.ts`
- [x] `TambliCustomerIntelligenceEngine` (personalização explicável, smart watchlist e controle do comprador) em `customerIntelligence.ts`
- [x] Suíte de Testes com 23 asserções automatizadas aprovadas em `test_intelligence.ts`
- [x] Exportação consolidada via `@teknix/core`

---

## 9. CUSTOMER INTELLIGENCE: "NÃO MOSTRAMOS MAIS. MOSTRAMOS MELHOR."

> **Lema Soberano da Personalização Tambli:**  
> *"Não mostramos mais. Mostramos melhor."*  
> *"Toda recomendação precisa ter um motivo. Toda notificação precisa ter um motivo. Todo destaque precisa ter um motivo."*  
> *"O algoritmo que aprende com você — e que você consegue ensinar."*

### 9.1. O Encontro dos Dois Cérebros
O marketplace tradicional bombardeia o comprador com repetição cega. Na Tambli, dois cérebros trabalham em simetria:
* **Marketplace Intelligence:** Audita o que está vendendo, ranking, preços reais, reputação e entrega.
* **Customer Intelligence:** Entende quem é o comprador, sua jornada de intenção e suas preferências consentidas.
* **Cruzamento:**
  $$\text{Customer Intelligence (Intenção + Salvos + Jornada)} \otimes \text{Marketplace Intelligence (Ranking + Preço + SLA)} \longrightarrow \text{Home Individualizada}$$

### 9.2. Rastreamento de Intenção vs. Repetição Cega
* **Jornada de Compra:** O sistema identifica se o cliente está `browsing` (pesquisando) ou `comparing` (comparando 2 ou 3 modelos).
* **Saber Quando Parar (`INTENT_COMPLETED`):** Comprou a furadeira? O sistema encerra a intenção daquele item imediatamente. A Tambli para de martelar furadeiras e passa a sugerir complementares úteis (brocas, maleta, bateria) ou simplesmente fica em repouso.
* **Feedback Ativo do Comprador:** Em cada sugestão, o comprador pode ensinar a Tambli:
  - `👍 Quero ver mais`
  - `👎 Não tenho interesse`
  - `✓ Já comprei` (encerra a intenção na hora)
  - `✕ Não mostrar novamente`
  - `🔕 Desativar esta categoria dos meus interesses`

### 9.3. ❤️ Salvar = Acompanhar (Smart Watchlist)
O coração na Tambli não é uma lista de favoritos morta e esquecida. Salvar significa **ativar acompanhamento de eventos**:
* `↓ Preço baixou:` Notifica se o item cair em relação ao valor salvo.
* `⚡ Entrou em oferta:` Notifica se o item salvo virar Oferta Relâmpago.
* `📦 Voltou ao estoque:` Avisa quando o produto esgotado for reposto.
* `🚚 Entrega rápida:` Avisa se o item tornou-se elegível ao *Tambli Rápido*.

### 9.4. Notificações com Motivo Real (Zero Spam Comercial)
A Tambli notifica **mudança de estado**, nunca propaganda vazia ("Compre na Tambli"):
1. **Transacional:** Pedido pago, despachado, a caminho, entregue, reembolso.
2. **Mudança de Intenção:** *"A Furadeira Bosch que você salvou baixou R$ 50"*; *"O notebook que você pesquisou voltou ao estoque"*.
3. **Descoberta Contextual:** *"Selecionado para você com base no seu interesse em ferramentas"*.
4. **Oportunidade Real:** *"Um item que você acompanhava entrou em Oferta Relâmpago"*.

### 9.5. Sessão Anônima com Fusão Suave (Merge)
* Visitante anônimo navega sob `anonymous_session_id`.
* Ao realizar login ou criar conta: `anonymous_session_id` $\to$ `merge` $\to$ `user_id`. O perfil não começa do zero após o cadastro.

### 9.6. "Meu Tambli" & Painel "Para Você"
A Home individualizada é limpa e objetiva:
> **"Olá, Alison. 3 coisas mudaram desde sua última visita:"**  
> • ↓ Preço caiu no produto salvo (de R$ 299 por R$ 249)  
> • ⚡ Entrou em oferta relâmpago  
> • 📦 Voltou ao estoque  
>  
> **Continue de onde parou:** (comparativo dos 2 itens que você estava analisando).  
> **Transparência de Interesses:** O cliente visualiza as categorias de maior afinidade e pode silenciar qualquer uma com um clique.

