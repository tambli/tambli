# Mapeamento do Mercado Livre — arquitetura, catálogo, reputação, sinais, pagamentos e devolução

**Mapeado em:** 12/12/2026
**Escopo:** fontes públicas e legítimas apenas (documentação oficial de developers, central de ajuda, central de vendedores, blog de engenharia e palestras públicas).
**Fora de escopo:** acesso a sistemas internos, painéis privados, servidores ou código proprietário do Mercado Livre; cópia de código de terceiros.

## Convenção de confiança

Cada afirmação relevante é marcada com um destes rótulos:

- **[O] Observado** — está escrito explicitamente em fonte pública citada.
- **[D] Derivado** — consequência direta de fatos observados; não está escrito literalmente.
- **[I] Inferido** — interpretação razoável, mas não confirmada pela fonte.
- **[?] Desconhecido** — não há fonte pública suficiente; precisa de confirmação pelo titular do processo.

> Nota sobre termos: "RP" foi assumido como **reputação do vendedor** e "nota" como **avaliação/feedback da venda**. Como você não chegou a explicar, cobri também **nota fiscal** na seção de pagamentos. Se os termos tinham outro significado, me avise e eu corrijo. **[?]**

---

## 1. Modelo mental em 30 segundos

O Mercado Livre não é um "site com carrinho": é uma plataforma de **quatro negócios acoplados** rodando sobre uma infraestrutura comum. **[O]**

| Negócio | Papel no fluxo |
|---|---|
| **Marketplace** | Catálogo, anúncios, busca, pedidos (`orders`), reputação, pós-venda |
| **Mercado Pago** | Processamento, saldo, repasse, antecipação, reembolsos |
| **Mercado Envios / Full** | Logística de ida e volta, centros de distribuição, devoluções revisadas |
| **Afiliados e Criadores** | Revenda por indicação (links), comissões por categoria |

O "sinal para o software das pessoas" é o sistema de **notificações (webhooks)** da API pública: o Mercado Livre faz um `POST` curto para uma URL de callback do integrador, e o integrador faz o `GET` do recurso para buscar o estado real. **[O]**

Fluxo resumido:

```text
Anúncio/Catálogo → Compra → Order → Pagamento (Mercado Pago) → Envio (Mercado Envios/Full)
                                                                  ↓
                         Reputação ← Feedback/Reclamação ← Pós-venda/Devolução
                                                                  ↓
                         Webhooks (orders_v2, payments, items, claims, …) → software de terceiros
```

---

## 2. Catálogo próprio

### 2.1 O que é o catálogo **[O]**

O Mercado Livre mantém um **catálogo de produtos** separado dos anúncios tradicionais de marketplace. Um produto de catálogo tem um `catalog_product_id` e representa a "ficha técnica canônica" de um produto, com atributos padronizados. Vendedores podem publicar **dentro** dessa ficha em vez de criar um anúncio próprio.

Formas de publicar no catálogo: **[O]**

1. **Publicação direta** — usar um `catalog_product_id` de produto ativo (ou inativo que atenda aos padrões de qualidade).
2. **Opt-in a partir de um item tradicional** — após validar elegibilidade e conferir que a ficha técnica corresponde exatamente ao que é anunciado, `POST /items/catalog_listings`.
3. **Auto-optin** — criação automática de itens.

Corpo do opt-in (exemplo oficial): **[O]**

```http
POST https://api.mercadolibre.com/items/catalog_listings
Authorization: Bearer $ACCESS_TOKEN

{
  "item_id": "MLM1477978125",
  "variation_id": 174997747229,
  "catalog_product_id": "MLM15996654"
}
```

### 2.2 Estrutura hierárquica **[O]**

- **Categorias**: árvore hierárquica ("árvore de categorias"), com `id` e `name`. É possível fazer dump completo da hierarquia via API.
- **Site**: cada país tem seu prefixo — `MLB` (Brasil), `MLA` (Argentina), `MLM` (México), `MLC` (Chile), etc.
- **Domínio**: agrupamento superior da categoria (ex.: `MLA-CELLPHONES`, "Celulares").
- **Preditor de categorias**: `GET /sites/$SITE_ID/domain_discovery/search?q=$TITULO` sugere categoria + atributos a partir do título (`limit` de 1 a 8, padrão 4).

Exemplo de resposta do preditor: **[O]**

```json
[
  {
    "domain_id": "MLA-CELLPHONES",
    "domain_name": "Celulares",
    "category_id": "MLA1055",
    "category_name": "Celulares y Smartphones",
    "attributes": [
      { "id": "BRAND", "value_id": "9344", "value_name": "Apple" },
      { "id": "LINE", "value_id": "58993", "value_name": "iPhone" }
    ]
  }
]
```

**Regra de parada da árvore** **[O]**: quando `children_categories` retorna `[]`, a categoria atual é a categoria final a ser usada em `category_id`.

### 2.3 Atributos **[O]**

`GET /categories/$CATEGORY_ID/attributes` devolve os atributos da categoria. Campos importantes:

- `id` (ex.: `BRAND`, `COLOR`, `HEADPHONE_FORMAT`)
- `name`, `value_type` (`string`, `number`, `list`, `number_unit`)
- `values[]` com `id` e `name`
- `tags` — comportamentos especiais:
  - `required: true` → obrigatório
  - `allow_variations: true` → pode ser usado em `attribute_combinations`
  - `variation_attribute: true` → atributo específico da variação
  - `catalog_listing_required: true` → exigido em publicação de catálogo
  - `hidden`, `fixed`
- `attribute_group_id` / `attribute_group_name` (ex.: `MAIN` "Atributos Principales", `FIND` "Ficha técnica")
- `hierarchy`, `relevance`, `value_max_length`, `allowed_units`, `default_unit`

Para imóveis há também `GET /categories/$CATEGORY_ID/technical_specs/input`.

### 2.4 Variações **[O]**

- Variações ficam em `variations[]` dentro do item (`GET /items/$ITEM_ID?attributes=variations`).
- Cada variação tem `id`, `attribute_combinations[]`, `price`, `available_quantity`, `sold_quantity`, `picture_ids`, `seller_custom_field`, `catalog_product_id`.
- Atributos que podem variar são identificados pela tag `allow_variations`; atributos próprios da variante (ex.: EAN) pela tag `variation_attribute`.
- Se a categoria permite variações mas nenhum atributo é `required`, variações são opcionais.
- **Limite**: desde 14/12/2022, máximo de **100 variações** por categoria; **250** para Moda, Acessórios para celulares e Autopartes. Todas as variações existentes podem ser editadas.
- **Catálogo não aceita criação de variações** dentro da ficha: cada variante vira uma publicação de catálogo separada. A informação da variação (ex.: cor) aparece como atributo do produto de catálogo. **[O]**

### 2.5 Implicação de design **[D]**

O catálogo é uma camada de **normalização de identidade de produto** acima dos anúncios. O par de chaves que importa para integração é `(catalog_product_id, variation_id)`. Um integrador que trata "produto" como o anúncio (`item_id`) perde a correspondência entre vendedores que vendem o mesmo produto canônico.

---

## 3. Reputação e notas / avaliações

### 3.1 O que é medido **[O]**

A reputação do vendedor é dinâmica, atualizada diariamente, e vai de **vermelho (pior) a verde (melhor)**, passando por laranja/amarelo; vendedores sem volume ficam em **cinza**. Variáveis: **[O]**

1. **Reclamações** (`claims`)
2. **Vendas canceladas pelo vendedor**
3. **Envios incorretos** (atraso no despacho e/ou envio do depósito errado)

Fórmula documentada para reclamações: **[O]**

```text
claims_rate = vendas com reclamações / vendas totais
```

Para **MercadoLíder** entra uma quarta variável: **mediações** (meta: menos de 1% das vendas em mediação). **[O]**

### 3.2 Período de medição **[O]**

- A reputação começa a existir após as **primeiras 10 vendas concluídas** (nos últimos 365 dias).
- Com **101 ou mais vendas concluídas nos últimos 60 dias** → medição sobre **60 dias**.
- Com menos de 101 → medição sobre **365 dias**.
- O período é retroativo e recalculado diariamente.

> Há conteúdo mais antigo na central de ajuda que ainda cita "60 vendas" como corte e limites de 3% para reclamações. A documentação para desenvolvedores (atualizada em 11/08/2025) e a nota de mudança usam 101 vendas e 2%. **[O]** Use os valores abaixo, mais recentes.

### 3.3 Limites por cor **[O]**

| Variável | Verde | Amarelo | Laranja | Vermelho |
|---|---|---|---|---|
| Reclamações (qualquer período) | até 2% | 2% a 4,5% | 4,5% a 8% | > 8% |
| Canceladas pelo vendedor — 60 dias | até 1,5% | 1,5% a 3,5% | 3,5% a 4% | > 4% |
| Canceladas pelo vendedor — 365 dias | até 2,5% | 2,5% a 5,5% | 5,5% a 6,5% | > 6,5% |
| Envios incorretos — 60 dias | até 10% | 10% a 18% | 18% a 22% | > 22% |
| Envios incorretos — 365 dias | até 13% | 13% a 23,5% | 23,5% a 28,5% | > 28,5% |

**MercadoLíder** (limites mais apertados) **[O]**: reclamações ≤ 1%, cancelamentos ≤ 0,5%, envios incorretos ≤ 6%.

**Exceções** **[O]**:
- Reclamações resolvidas em até **48 horas úteis** deixam de afetar a reputação — mas continuam contando na experiência de compra do anúncio.
- Não entram vendas de usuários inabilitados, fraudulentos, com todos os pagamentos recusados ou inválidas.
- Arrependimento do comprador não conta como reclamação para reputação.
- Vendas de Imóveis não afetam a reputação; autopeças considera reclamações por compatibilidade incorreta.

### 3.4 Programas de proteção **[O]**

- **Programa Decola**: vendedor novo, antes das 10 vendas, deixa valor em garantia e ganha cor verde-claro.
- **Reputação Protegida / Benefício de Reputação**: depósito em garantia por até 60 dias para aparecer verde enquanto corrige o atendimento. Valores reportados por fonte secundária: 3% do faturamento de 60 dias se vermelho/laranja, 2% amarelo, 1% verde, mínimo R$ 250, máximo R$ 25.000. **[I]** (valor exato não confirmado na documentação oficial consultada).

### 3.5 "Nota" como avaliação / feedback **[O]**

O sistema de avaliação aparece na API como `feedback` dentro da `order`:

- `feedback.status`
- `feedback.sale.rating`, `feedback.sale.fulfilled`
- `feedback.purchase.rating`, `feedback.purchase.fulfilled`

Filtros disponíveis em `GET /orders/search`: `feedback.status`, `feedback.sale.rating`, `feedback.purchase.rating`, etc. **[O]**

O campo `expiration_date` da order é o prazo limite para o usuário qualificar; após essa data o feedback fica visível, os pagamentos são emitidos e os encargos criados. **[O]**

Há o tópico de notificação **`orders feedback`** para mudanças nesses feedbacks. **[O]**

**Distinção importante** **[D]**: reputação (cor do vendedor) e nota/feedback (avaliação da venda) são **sistemas不同的** — a reputação é calculada a partir de reclamações/cancelamentos/envios, enquanto o feedback é a qualificação explícita do comprador. Uma pode mudar sem a outra.

### 3.6 Efeito econômico da reputação **[O]**

A cor muda o custo do envio. Exemplo documentado por fonte secundária: pacote de até 0,3 kg em venda de R$ 149 via Full/Coleta/Agências — vendedor verde paga R$ 16,95; laranja/vermelho paga R$ 33,90 (o dobro). **[I]** (exemplo de fonte secundária; a existência de três tabelas por cor é oficial).

Envios Flex exigem reputação amarela ou verde. Product Ads exige no mínimo amarela (salvo Programa Decola). Campanhas de desconto do vendedor exigem verde. **[I]** (fonte secundária).

---

## 4. O "sinal" para o software das pessoas — notificações/webhooks

### 4.1 Mecanismo **[O]**

1. O integrador cria uma aplicação no **gerenciador de aplicativos**.
2. Configura uma **URL pública de callback** (ex.: `https://myapp.com/notifications`).
3. Seleciona os **tópicos** desejados.
4. O vendedor autoriza via **OAuth**; o integrador recebe `access_token` e chama a API em nome dele. Nunca se pede senha. **[O]**
5. Quando ocorre um evento, o Mercado Livre envia `HTTP POST` para a callback com um aviso **curto** (normalmente só `resource` + `topic`).
6. O integrador responde **HTTP 200 rapidamente (meta: até 500 ms)**, enfileira o aviso e faz o `GET` do recurso depois, de forma assíncrona. **[O]**

Payload típico: **[O]**

```json
{
  "resource": "/orders/2195160686",
  "user_id": 468424240,
  "topic": "orders_v2",
  "application_id": 5503910054141466,
  "attempts": 1,
  "sent": "2019-10-30T16:19:20.129Z",
  "received": "2019-10-30T16:19:20.106Z"
}
```

O handler então consulta `GET https://api.mercadolibre.com/orders/2195160686`. **[O]**

### 4.2 Tópicos principais **[O]**

| Tópico | O que sinaliza | Recurso a consultar |
|---|---|---|
| `orders_v2` | Criação/alteração de vendas confirmadas (**recomendado**) | `/orders/$ORDER_ID` |
| `orders feedback` | Criação/alteração de avaliações das vendas | `/orders/$ORDER_ID` |
| `payments` | Criação/mudança de status de pagamento | `/collections/$PAYMENT_ID` |
| `items` | Qualquer mudança em item publicado (inclui preço) **[I]** | `/items/$ITEM_ID` (ou `/sale_price`) |
| `questions` | Perguntas e respostas | `/questions/$QUESTION_ID` |
| `messages` | Subtópicos `created` e `read` | `/messages/$RESOURCE` |
| `shipments` | Criação e mudanças de envio | recurso de shipments |
| `post_purchase` / `claims` | Reclamações abertas | `/post-purchase/v1/claims/$CLAIM_ID` |
| `claims_actions` | Ação executada em reclamação existente | mesmo recurso |
| `vis_leads`, `leads-credits` | Somente imóveis/veículos/serviços | — |

### 4.3 Regras operacionais críticas **[O]**

- **Nova tentativa por 1 hora**; depois disso a notificação é descartada.
- **`missed_feeds`** recupera notificações perdidas com histórico de **até 2 dias**. Para o tópico `items`, é obrigatório informar `site_id` (ex.: `MLB`); sem isso, HTTP 400.
- **Desde 15/06/2026**, aplicações com mais de **80% de erros** ou alta intermitência têm as notificações **desativadas**. Para reativar, editar a aplicação com nova URL e garantir recebimento bem-sucedido; usar `missed_feeds` para recuperar eventos.
- O alcance é **global**: o integrador recebe notificações de **todos os vendedores que autorizaram o app**, sem filtro por usuário na origem. Dimensionar infraestrutura para o volume.
- Timestamps em **UTC**.
- **Tolerar** novas tentativas, eventos repetidos e recebimento fora de ordem; registrar identificadores e resultado de cada evento.

### 4.4 Tradução para o nosso sistema **[D]**

O contrato que precisamos reproduzir é: **webhook magro + fila + consulta de estado + deduplicação + reconciliação**. O erro clássico é processar a lógica de negócio dentro do handler do webhook. O payload não contém o estado — contém apenas o ponteiro para ele.

---

## 5. Stack tecnológica e escala

### 5.1 Evolução **[O]**

| Período | Estado |
|---|---|
| Fim dos anos 1990 | Monolito **Java**; páginas geradas em banco com **PL/SQL / Oracle OAS** |
| Anos 2000 | Plataforma própria "in-house" em Java; Oracle + experimentos NoSQL; search engine próprio |
| Meados dos anos 2000 | Transição para **microsserviços** por unidade de negócio |
| Anos 2010 | **Go** entra para resolver escalabilidade do legado Grails/Groovy |
| 2024 | Plataforma interna **Fury** com ~24.000 microsserviços |
| 2026 | Fury com 30.000–35.000 microsserviços; observabilidade em ClickHouse Cloud |

### 5.2 Linguagens e plataforma **[O]**

- **Stacks oficiais internas**: **Java, Go, Python, Node.js, Android, iOS**. **[O]**
- **Go e Java** são as "línguas francas" da infraestrutura. **[O]**
- Cada app/microsserviço vive em seu próprio repositório GitHub, com templates, imagem Docker e pipeline de deploy padronizados. **[O]**
- **Fury** é a Internal Developer Platform (IDP): templates, SDKs, CLIs, Backstage, pipelines, política de segurança, segredos via Vault, deploy com estratégias blue/green e canary, Argo, Kubernetes, multicloud (GCP e AWS apenas onde há valor claro). **[O]**
- Cerca de **80–85% da tecnologia** da companhia roda no Fury. **[I]** (fontes secundárias divergem: 80% e 85%).
- Histórico: o time de API central constrói as maiores APIs em Go, com "8–10 milhões de requisições por minuto" por API e mais de "20 milhões de requisições por minuto" em misses críticos; um serviço Go roda 70.000 requisições por máquina com 20 MB de RAM; aproximadamente metade do tráfego já era Go. **[O]**
- **Observabilidade**: plataforma "O11y events" sobre **ClickHouse Cloud**, com consultas de trace **75x mais rápidas**, compressão de até 89%, escalando de 7 milhões de spans/minuto para 400 milhões. **[O]**
- Go toolkit próprio (Mercado Pago): roteador baseado em **Gin**, middlewares customizados, clientes HTTP com retry/backoff/timeout, circuit breaker, métricas e traces. **[O]**

### 5.3 Números de escala — divergência explícita **[?]**

| Métrica | Fonte | Valor |
|---|---|---|
| Microsserviços | Platform Engineering (2024) | 24.000 |
| Microsserviços | QCon SF 2024 | 30.000 |
| Microsserviços | ClickHouse blog (2026) | 35.000 |
| Requisições | QCon SF 2024 | 25 milhões/segundo |
| Requisições | ClickHouse blog (2026) | mais de 15 bilhões/segundo |
| Usuários | ClickHouse blog (2026) | 126 milhões de compradores únicos no 1º tri/2026 |
| Pagamentos | ClickHouse blog (2026) | US$ 87 bilhões processados no 1º tri/2026 |
| Deploy | ClickHouse blog (2026) | 10.000 deploys e 7.000 PRs por dia |

Os dois números de requisições diferem em três ordens de grandeza. Não os reconciliei — provavelmente medem camadas diferentes (edge vs. spans internos) ou o texto foi publicado com erro. **[?]** Não usar esses números em dimensionamento sem confirmar a definição da métrica.

### 5.4 O que isso significa para nós **[D]**

Não dá para "reproduzir a arquitetura deles" em escala. O que é transferível é o **padrão**: microsserviços pequenos, plataforma interna com templates e guardrails, webhook-assisted integration (não polling), fila para desacoplar callback de processamento, e observabilidade por trace com IDs de negócio (payment_id, order_id).

---

## 6. Revenda / afiliados

### 6.1 Programa de Afiliados e Criadores **[O]**

- Afiliado = pessoa física ou jurídica que divulga produtos por **links gerados pelo site** e recebe pagamento pelo uso de seu direito de imagem.
- Criador = produtor de conteúdo para marcas; exige **mais de 10.000 seguidores** em Instagram/TikTok e aprovação; ganha por 1.000 visualizações em campanhas.
- Produtos elegíveis: **novos e ativos**, de vendedores com reputação **amarela ou verde** (a página do programa diz amarela/verde; a FAQ generalista diz verde — divergência menor **[?]**).

### 6.2 Ciclo de uma venda de afiliado **[O]**

| Etapa | Regra |
|---|---|
| 1. Link | afiliado gera link especial no painel/barra/gerador |
| 2. Divulgação | apenas mídias cadastradas no perfil valem |
| 3. Clique | janela de atribuição de **24 horas** corridas |
| 4. Compra | **direta** (mesmo produto/categoria) ou **indireta** (outro produto) |
| 5. Validação | vendas do mês aprovadas até o último dia do mês seguinte; janela de revisão de 60 dias por cancelamento/devolução |
| 6. Pagamento | em até **60 dias** após aprovação, na conta **Mercado Pago** do afiliado |

**Mínimo de pagamento** **[O]**: R$ 30 acumulados, considerando transações válidas de **pelo menos 3 pessoas usuárias distintas**. Saldo abaixo disso fica para o período seguinte.

### 6.3 Comissões por categoria (afiliados generalistas) **[O]**

| Categorias | Venda direta | Venda indireta |
|---|---|---|
| Beleza e Cuidado Pessoal; Calçados, Roupas e Bolsas; Esportes e Fitness | 16% | 8% |
| Acessórios para Veículos; Bebês; Brinquedos e Hobbies; Casa, Móveis e Decoração; Construção; Ferramentas; Games; Joias e Relógios; Livros/Revistas/Comics; demais | 12% | 6% |
| Câmeras; Celulares e Telefones; Eletrodomésticos; Eletrônicos/Áudio/Vídeo; Informática | 5% | 2,5% |
| Alimentos e Bebidas | 0% | 0% |

**Cálculo** **[O]**: incide sobre vendas **líquidas de tarifas, taxas administrativas e taxas de cartão**; vale a porcentagem **vigente no momento da venda**; há retenção de IR para CPF, e para CNPJ não é preciso emitir nota fiscal das comissões.

**Anulam o ganho** **[O]**: cancelamento/devolução dentro dos 60 dias; conta vinculada (mesmo celular, mesma rede, mesmo endereço de entrega); pagamento não aprovado; produto fora do programa; mídia não cadastrada.

**Restrição de mídia** **[I]**: anúncio em buscador (Google Ads, Google Shopping, Bing Ads, YouTube Ads) não conta; só redes sociais e mídias cadastradas.

### 6.4 Diferença conceitual **[D]**

"Revenda" no Mercado Livre tem **dois sentidos distintos** e não se confundem:

1. **Afiliado** — não compra o produto; apenas indica e recebe comissão da plataforma/anunciante.
2. **Vendedor** — compra/estoque e revende, assumindo tarifa de venda, custo de envio e risco de devolução.

O fluxo de dinheiro é diferente nos dois casos (comissão vs. repasse de venda). Mapeei ambos.

---

## 7. Pagamentos — como o dinheiro chega

### 7.1 Tapagem **[O]**

Todo vendedor do Mercado Livre oferece **Mercado Pago** automaticamente e sem custo. Meios de pagamento: cartão de crédito, boleto e saldo Mercado Pago. O pagamento é creditado na conta Mercado Pago e liberado conforme prazo configurado pelo vendedor.

**Antecipação** **[O]**: o vendedor escolhe receber na hora, em 14 dias ou em 30 dias; prazos menores têm tarifa de processamento maior. Configuração em "Taxas e parcelas" → "Configurar tarifas de processamento".

### 7.2 Tarifas de venda (Brasil, 2026) **[O]**

| | Clássico | Premium |
|---|---|---|
| Tarifa de venda por categoria | 10% a 14% | 15% a 19% |
| Parcelamento sem juros | não | até 12x (depende do preço e do meio de pagamento) |

- Criar anúncio é grátis; paga-se ao concluir a venda.
- Categorias selecionadas com preço entre **R$ 150 e R$ 700** pagam tarifa menor (0–3 p.p. no Clássico; 2–5 p.p. no Premium). **[I]** (faixa de desconto de fonte secundária).
- Supermercado tem tarifas próprias; kits pagam a mesma tarifa dos produtos vendidos separadamente.
- A tarifa pode reunir intermediação do Mercado Livre + processamento do Mercado Pago + taxa de antecipação.
- **Desde 02/03/2026**, abaixo do limite de frete grátis obrigatório, o **custo fixo por unidade** só incide em **Envios Flex** e **envio próprio**; Full, Coleta e Agência não pagam esse custo fixo, mas passaram a pagar o custo de envio em toda venda. **[O]**
- Tabela do Flex **[I]** (fonte secundária): até R$ 19 → R$ 6,25; R$ 19–48,99 → R$ 6,65; R$ 49–78,99 → R$ 7,75; ≥ R$ 79 → sem taxa fixa.

### 7.3 Prazos de liberação do dinheiro ao vendedor **[O]**

**Envios do Mercado Livre:**

| Reputação | Produto | Disponível em |
|---|---|---|
| Com reputação | Novo | 8 dias |
| Com reputação | Usado | 12 dias |
| Sem reputação | Novo | 12 dias |
| Sem reputação | Usado | 12 dias |

**Mercado Shops:** com reputação, novo 2 dias / usado 6 dias; sem reputação, 6 dias. **[O]**

**Envio próprio — MercadoLíder:**

| Aviso de entrega | Disponível em |
|---|---|
| Informou entrega + comprador confirmou | Imediatamente |
| Informou entrega + comprador não confirmou | 11 dias |
| Não informou entrega | 28 dias |

**Envio próprio — não MercadoLíder:** 5 dias / 29 dias / 29 dias, respectivamente. **[O]**

**Nota fiscal** **[O]**: para faturar, `GET /orders/$ORDER_ID` devolve `billing_info_id`; com ele, `GET /orders/billing-info/$SITE_ID/$BILLING_INFO.ID?order.id=$ORDER_ID` retorna os dados fiscais do comprador. Há também relatórios de pagamentos por período (`expiration_date`, `sort_by`, `order_by`, `offset`, `limit`).

**O que fica de fora do repasse exibido no anúncio** **[O]**: publicidade Mercado Ads, custos de operar com Full e tarifa de manutenção de "Minha página" — aparecem só no faturamento mensal.

---

## 8. Devolução — como o produto volta e o dinheiro volta

### 8.1 Prazos para o comprador pedir devolução **[O]**

| Tipo | Prazo |
|---|---|
| Produto novo | 30 dias corridos após recebimento |
| Produto usado | 14 dias corridos |
| Alimentos e bebidas (pessoas e pets) | 6 dias corridos |

Há categorias excluídas do Programa de Compra Garantida e categorias com condições específicas. **[O]**

### 8.2 Condições **[O]**

- **Arrependimento / produto diferente do pedido**: perfeito estado, sem marcas de uso, acessórios/manuais/etiquetas, embalagem original; dispositivos eletrônicos sem senhas e sem dados pessoais.
- **Problema / incompleto**: deve estar como descrito na reclamação, com todos os acessórios.
- Se não cumprir: o produto pode ser reenviado ao comprador, descontado parte do reembolso ou cobrado o valor no cartão/conta Mercado Pago (apenas se houve reembolso imediato).

### 8.3 Processo **[O]**

1. Comprador clica em "Devolver grátis" no status da compra.
2. Escolhe levar a uma agência ou pedir coleta no endereço.
3. Posta em até **5 dias úteis** com a etiqueta/código fornecido.
4. Reembolso começa quando a agência avisa a postagem; em alguns casos espera a chegada e revisão.
5. Revisão: **até 3 dias úteis** no centro de distribuição (ou 5 em campanhas). **[O]**
6. Liberação do dinheiro após aprovação.

**Quem paga a devolução** **[I]** (fonte secundária, consistente com a central de ajuda):

| Motivo | Frete de volta | Afeta reputação? |
|---|---|---|
| Produto diferente do anúncio | vendedor | pode afetar |
| Defeito ou incompleto | vendedor | pode afetar |
| Arrependimento | grátis para o vendedor | não |
| Produto certo que não serviu | grátis para o vendedor | não |

**Regra oficial** **[O]**: se o comprador cancela/devolve, o vendedor deve aceitar a devolução nos prazos e **cobrir os custos, incluindo o uso do Serviço de Envios**; o Mercado Livre pode debitar essas despesas da conta Mercado Pago do vendedor e fornecer etiqueta ao comprador.

### 8.4 Revisão no Full — cinco desfechos **[O]**

1. **Pronto para revender** — mesmo produto, boas condições; volta ao estoque em poucas horas.
2. **Precisa de recondicionamento** — chegou aberto ou diferente do original; fica disponível para retirada.
3. **Com nova embalagem** — caixa danificada; reembalado antes de enviar ao vendedor.
4. **Reportado como danificado/defeito** — validado que não foi responsabilidade do comprador; enviado ao vendedor para decidir.
5. **Protegido contra fraude** — não atende às políticas ou não corresponde ao enviado; **vendedor recebe o valor da venda e o Mercado Livre fica com o produto**.

Fora do Full, a devolução vai ao endereço do vendedor, que tem **3 dias úteis** após receber para reportar problema com foto/vídeo. São feitas **duas tentativas de entrega**; se falharem, o pacote pode ir para doação, reciclagem, venda ou descarte. **[O]**

### 8.5 Mediação e reembolso parcial **[O]**

- Reclamações são encerradas por **inatividade após 48 h**. Se o vendedor não responder, o Mercado Livre reembolsa o comprador e a reputação é afetada.
- **Mediação** registra acordo e mantém o dinheiro protegido quando a solução leva mais de 48 h (troca, revisão técnica, envio de itens faltantes, retirada com logística própria).
- **Reembolso parcial**: resolver em até 48 h evita afetar a reputação, evita pagar frete de devolução e **cancela as tarifas de venda proporcionais ao valor reembolsado** (ex.: reembolso de 50% → cancela 50% das tarifas).
- Produto grande/pesado: vendedor retira no endereço do comprador em **10 a 20 dias corridos**, arcando com a coleta.

### 8.6 Reembolso ao comprador por meio de pagamento **[O]**

| Como pagou | Onde recebe | Prazo |
|---|---|---|
| Dinheiro no Mercado Pago | Mercado Pago | Imediato |
| Boleto | Mercado Pago ou conta indicada | Imediato / 1–8 dias |
| Cartão de crédito/débito → Mercado Pago | Mercado Pago | Imediato |
| Pix | conta de origem | Imediato |
| PayPal | PayPal | Imediato |
| Cartão de crédito/débito → cartão | fatura/cartão | 2–9 dias (depende do banco) |

---

## 9. Fluxo ponta a ponta (sequência para implementação)

```text
1. INTEGRAÇÃO
   App OAuth → token do vendedor → assinar tópicos → callback HTTPS

2. CATÁLOGO
   GET /sites/MLB/categories → GET /categories/{id}/attributes
   → domain_discovery/search(q) → definir category_id
   → (opcional) catalog_product_id + POST /items/catalog_listings

3. ANÚNCIO
   POST /items (com variações em attribute_combinations)
   → notificação "items" → GET /items/{id}

4. VENDA
   Comprador finaliza checkout → notificação "orders_v2"
   → GET /orders/{id} (order_items, sale_fee, payments, shipping, feedback)
   → notificação "payments" → GET /collections/{payment_id}

5. LOGÍSTICA
   Envio via Full/Coleta/Agência/Flex → notificação "shipments"
   → prazo de liberação do dinheiro (8/12 dias ou tabela do envio próprio)

6. PÓS-VENDA
   Pergunta → "questions" → GET /questions/{id} → POST /answers
   Mensagem → "messages" (created/read) → POST /messages/packs/...
   Reclamação → "post_purchase" (claims / claims_actions) → revisar em 48 h
   Devolução → etiqueta → 5 dias úteis → revisão 3 dias úteis → reembolso

7. REPUTAÇÃO
   claims_rate + canceladas + envios incorretos → cor (verde→vermelho)
   → feedback (rating) aparece via "orders feedback"
   → cor altera custo de envio e elegibilidade (Flex/Ads/MercadoLíder)

8. REVENDA (separado)
   Afiliado gera link → clique → janela 24 h → venda direta/indireta
   → validação até fim do mês seguinte → pagamento em até 60 dias no Mercado Pago

9. CONCILIAÇÃO
   /missed_feeds (2 dias) + /orders/search + /payments reports + billing-info
```

---

## 10. Fontes consultadas

**Oficiais — developers.mercadolivre.com.br**
- [Atributos](https://developers.mercadolivre.com.br/devcenter/atributos)
- [Categorização de produtos](https://developers.mercadolivre.com.br/devcenter/categorizacao-de-produtos)
- [Publicar no catálogo](https://developers.mercadolivre.com.br/devcenter/publicacao-no-catalogo)
- [Variações](https://developers.mercadolivre.com.br/devcenter/variacoes)
- [Notificações](https://developers.mercadolivre.com.br/pt_br/produto-receba-notificacoes)
- [Desenvolvimento in-house / webhooks](https://developers.mercadolivre.com.br/pt_br/registre-o-seu-aplicativo/desenvolvimento-in-house)
- [Gerenciar orders](https://developers.mercadolivre.com.br/pt_br/como-comecar/gerenciamento-de-vendas)
- [Pedidos e opiniões](https://developers.mercadolivre.com.br/pt_br/gerenciamento-de-pagamentos/pedidos-e-opinioes)
- [Reputação de vendedores](https://developers.mercadolivre.com.br/pt_br/produto-sincronizacao-de-publicacoes/reputacao-de-vendedores)
- [Custos por vender](https://developers.mercadolivre.com.br/pt_br/comissao-por-vender)
- [Dados para emissão de Nota Fiscal](https://developers.mercadolivre.com.br/pt_br/gerenciamento-de-pagamentos/faturamento)
- [Relatórios de pagamentos](https://developers.mercadolivre.com.br/devcenter/pagamentos)

**Oficiais — central de ajuda / vendedores**
- [O que é e como funciona a reputação](https://www.mercadolivre.com.br/ajuda/866)
- [Vamos mudar a forma como calculamos sua reputação](https://vendedores.mercadolivre.com.br/nota/vamos-mudar-a-forma-como-calculamos-sua-reputacao)
- [Quanto custa vender um produto](https://www.mercadolivre.com.br/ajuda/Como-vender_870)
- [Quando poderei usar o dinheiro](https://www.mercadolivre.com.br/ajuda/quando-poderei-usar-o-dinheiro_275)
- [Como receber pelas minhas vendas](https://www.mercadolivre.com.br/ajuda/823)
- [Políticas de devolução](https://www.mercadolivre.com.br/ajuda/como-devolver-um-produto_16914)
- [Quando e onde recebo o dinheiro da devolução](https://www.mercadolivre.com.br/ajuda/como-devolver-um-produto_5266)
- [Como o Mercado Livre revisa as devoluções do Full](https://www.mercadolivre.com.br/ajuda/19200)
- [Devoluções revisadas pelo Mercado Livre](https://vendedores.mercadolivre.com.br/aprender/nota/como-as-devolucoes-com-revisao-de-mercado-livre-funcionam)
- [Gerenciar reclamações após a entrega](https://vendedores.mercadolivre.com.br/aprender/nota/como-gerenciar-reclamacoes-apos-a-entrega)
- [Reembolsos parciais](https://vendedores.mercadolivre.com.br/aprender/nota/economize-ao-resolver-reclamacoes-com-reembolsos-parciais)
- [Termos e condições de Envios](https://www.mercadolivre.com.br/ajuda/1004)
- [Como calcular ganhos em Afiliados e Criadores](https://www.mercadolivre.com.br/ajuda/Como-calcular-seus-ganhos-em-Afiliados-e-Criadores_31219)
- [Termos do Programa de Afiliados e Criadores](https://www.mercadolivre.com.br/ajuda/30228)
- [Porcentagem de ganhos por produto](https://www.mercadolivre.com.br/ajuda/porcentagem-pagamento-produto_27913)
- [Termos e condições gerais — Mercado Pago](https://www.mercadolivre.com.br/ajuda/Termos-e-condicoes-gerais_299)

**Engenharia / escala**
- [Go at MercadoLibre (go.dev)](https://go.googlesource.com/website/+/5d3d845a1c81b1a1fe977ff131bc1d681ff14a28/go.dev/_content/solutions/mercadolibre.md)
- [Mercado Libre Internal Developer Platform — Fury](https://platformengineering.org/blog/unveiling-the-secrets-of-a-successful-journey-mercado-libres-internal-developer-platform)
- [QCon SF 2024 — 30.000 microsserviços, 25M RPS](https://qconsf.com/presentation/nov2024/scaling-innovation-noops-how-mercado-libre-manages-30000-microservices-and-25)
- [Mercado Libre Go toolkit (Medium)](https://medium.com/mercadolibre-tech/for-devs-by-devs-67a395a03c3f)
- [Code Ecosystem (Medium)](https://medium.com/mercadolibre-tech/code-ecosystem-improving-the-development-experience-bf5c68a23898)
- [Observabilidade no ClickHouse Cloud](https://clickhouse.com/blog/mercado-libre-observability-on-clickhouse-cloud)
- [Entrevista com o CTO Daniel Rabinovich](https://www.ecommercebrasil.com.br/artigos/entrevista-com-daniel-rabinovich-chief-technology-officer-cto-do-mercadolivre)

**Secundárias (usadas só onde marcado [I])**
- Vend.AÍ, Nacao Digital, LOJEXA, YAV, Terazi, Milewa, Ecomafill, Arthur Ferrazo, HelmBrain, DEV Community, Getup Cloud.

---

## 11. Lacunas e próximos passos

1. **[?] Confirme "RP" e "nota"** — assumi reputação e avaliação; pode ser outro significado.
2. **[OK] Projeto destino** — documento colocado em `docs/MAPEAMENTO-MERCADO-LIVRE.md` do monorepo **Tambli/TEKNIX** (`/Volumes/ALYSON THIAGO/PROJETOS/APPS/TEKNIX`), ao lado das especificações de arquitetura. Integração prevista com `apps/flow` (operação de marketplaces).
3. **[?] Divergência de RPS** (25 mi/s vs 15 bi/s) e de contagem de microsserviços (24k/30k/35k). Precisa definir métrica antes de usar em dimensionamento.
4. **[?] Valores de taxa fixa do Flex e limites de desconto por categoria** vêm de fontes secundárias; conferir no painel oficial com um vendedor autorizado.
5. **[?] Não mapeado por ser interno**: algoritmo de ranking de busca, motor de recomendação, detalhes de antifraude, esquema de banco de dados, contratos internos entre microsserviços, regras exatas de cálculo da cor além dos percentuais publicados. Isso só seria acessível com autorização formal — e, mesmo assim, eu documentaria, não copiaria.
6. **Próximo passo sugerido**: transformar as seções 4, 7 e 8 em contratos do nosso sistema (tópicos de webhook, estados de order/payment/refund e reconciliação), e escrever testes de integração com mocks baseados nos payloads oficiais acima.
