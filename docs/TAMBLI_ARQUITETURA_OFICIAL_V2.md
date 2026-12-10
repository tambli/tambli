# ==============================================================
# TAMBLI — ARQUITETURA OFICIAL DO ECOSSISTEMA (V2)
# ==============================================================
#
# VERSÃO: 2.0
# STATUS: DOCUMENTO DEFINITIVO E PERMANENTE
# SUBSTITUI: Definições parciais anteriores sobre HUB e FLOW
#
# TODA IA, DESENVOLVEDOR OU AGENTE DE CÓDIGO DEVE RESPEITAR
# ESTAS DEFINIÇÕES ANTES DE ALTERAR QUALQUER PARTE DO SISTEMA.
# ==============================================================

## VISÃO GERAL

```
                        TAMBLI
                           │
                ┌──────────┴──────────┐
                │     CORE TAMBLI     │
                │ identidade • conta  │
                │ empresa • auth      │
                │ permissões • dados  │
                └──────────┬──────────┘
                           │
         ┌─────────────────┼─────────────────────┐
         │                 │                     │
       SITE           MARKETPLACE             PLATFORM
      Público          Vendedores          Serviços Tambli
         │                 │                     │
         └─────────────────┼─────────────────────┘
                           ↓
                          HUB
                   Administração Tambli


       FLOW
       └── SISTEMA INTERNO E SEPARADO
            │
            ├── Mercado Livre
            ├── Shopee
            ├── Magalu
            ├── TikTok Shop
            └── outros canais
```

---

## 1. SITE — apps/site

URL Pública: tambli.com.br | local: http://localhost:5173

O Site é a experiência pública da Tambli destinada ao comprador final.

Onde compradores:
- pesquisam produtos;
- acessam categorias e segmentos;
- veem anúncios de vendedores;
- acessam páginas públicas dos vendedores;
- compram, pagam e acompanham pedidos;
- solicitam ajuda, devolução e reembolso;
- gerenciam sua conta de comprador.

Regras:
- Os produtos publicados pelos vendedores no Marketplace aparecem no Site quando aprovados e ativos.
- O Site renderiza somente o estado publicado. Não acessa drafts administrativos.
- O Site NÃO possui ferramentas administrativas.
- O Site NÃO altera dados administrativos diretamente.
- O Site NÃO é painel de vendedor.

---

## 2. MARKETPLACE — apps/marketplace

URL: marketplace.tambli.com.br | local: http://localhost:5177

O Marketplace é a Central do Vendedor Tambli.

Utilizado pelos lojistas e vendedores que querem vender dentro da Tambli.

Navegação principal:

  Início · Produtos · Vendas · Entregas · Financeiro · Reputação · Crescer · Minha Página · Configurações

Responsabilidades:
- cadastro de produtos e ofertas;
- gestão de pedidos recebidos;
- geração de etiquetas de envio;
- acompanhamento de entregas;
- recebimento de pagamentos;
- acompanhamento de devoluções e reembolsos;
- reputação do vendedor;
- central financeira (recebimentos, próximos pagamentos, extrato, taxas, transferências);
- página pública do vendedor.

Regras absolutas:
- O Marketplace NÃO tem relação operacional com o Flow.
- Um vendedor Tambli NÃO ganha acesso ao Flow por possuir conta Marketplace.
- Marketplace é para vendedores de terceiros — não para a operação interna da Tambli.
- O Marketplace NÃO deve aparecer como canal do Flow.

---

## 3. PLATFORM — apps/platform

URL: subdomínios como agenda.tambli.com.br, link.tambli.com.br, loja.tambli.com.br etc.

A Platform contém os outros serviços/produtos comerciais da Tambli para empresas e profissionais.

Produtos ativos:
  Tambli Agenda        → agenda.tambli.com.br
  Tambli Link          → link.tambli.com.br
  Tambli Loja          → loja.tambli.com.br
  Tambli Orçamentos    → orcamentos.tambli.com.br
  Tambli Cardápio      → cardapio.tambli.com.br
  Tambli Catálogo      → catalogo.tambli.com.br
  Tambli Pedidos       → pedidos.tambli.com.br
  Tambli Encomendas    → encomendas.tambli.com.br
  Tambli Recorrência   → recorrencia.tambli.com.br
  Tambli Reservas      → reservas.tambli.com.br
  Tambli Locação       → locacao.tambli.com.br
  Tambli Eventos       → eventos.tambli.com.br
  Tambli Fidelidade    → fidelidade.tambli.com.br
  Tambli Perto         → perto.tambli.com.br
  Tambli Empresas      → empresas.tambli.com.br
  Tambli Compras       → compras.tambli.com.br

Regras:
- Uma empresa pode contratar um ou vários desses produtos.
- Todos usam a mesma identidade/empresa compartilhada do Core Tambli.
- O acesso a um subdomínio NÃO concede acesso a produto não contratado.
- A Platform NÃO é o Marketplace e NÃO é o Flow.

---

## 4. HUB — apps/hub

URL: hub.tambli.com.br | local: http://localhost:5174

O Hub é o backoffice principal da própria Tambli — usado exclusivamente pela equipe interna.

O Hub administra SITE + MARKETPLACE + PLATFORM.

Não administra somente o Site. O Hub precisa responder:
  Quem é esse cliente?
  O que ele contratou?
  Ele vende no Marketplace?
  Quais produtos publicou?
  Quanto vendeu?
  Quais serviços Tambli possui?
  Quanto paga?
  Existem problemas, bloqueios ou pendências?
  O que aconteceu na conta?

### Visão 360 por empresa

Ao abrir uma empresa no Hub:

  EMPRESA
  Loja Exemplo LTDA

  Tabs disponíveis:
  ├── Visão Geral
  ├── Conta
  ├── Marketplace          ← se a empresa for vendedor
  ├── Produtos Tambli      ← serviços Platform contratados
  ├── Financeiro
  ├── Atendimento
  ├── Segurança
  └── Atividade

### Tab: Marketplace

O administrador Tambli consulta:
- produtos publicados pelo vendedor;
- vendas, pedidos, entregas;
- etiquetas, devoluções, reembolsos;
- reclamações, reputação;
- saldo, recebíveis, taxas;
- página pública;
- situação do vendedor (ativo, suspenso, bloqueado).

### Tab: Produtos Tambli

Quais serviços da Platform aquela empresa possui:

  Tambli Agenda       Ativo
  Tambli Link         Ativo
  Tambli Loja         Não contratado
  Tambli Perto PRO    Ativo
  Tambli Cardápio     Não contratado

Mostrar: plano, status, data de contratação, cobrança, permissões e ativação.

Regras:
- Hub NÃO é o Marketplace (não é usado pelo vendedor para gerir suas vendas).
- Hub NÃO é o Site (não é experiência pública).
- Hub NÃO administra o Flow (Flow é separado).
- O Hub consulta a mesma fonte de verdade do backend — não duplicar dados.
- Toda ação importante deve gerar histórico de auditoria.

---

## 5. FLOW — apps/flow — EXCEÇÃO À ARQUITETURA

URL: flow.tambli.com.br | local: http://localhost:3000

O Flow é um sistema interno e separado utilizado pela própria Tambli para administrar suas vendas em marketplaces externos.

  TAMBLI
    ↓
  FLOW
    ├── catálogo próprio
    ├── estoque próprio
    ├── preços por canal
    ├── anúncios
    ├── pedidos
    ├── expedição
    ├── fiscal
    ├── integrações
    ├── sincronização
    └── erros dos canais
           ↓
       MARKETPLACES EXTERNOS
       ├── Mercado Livre
       ├── Shopee
       ├── Magalu
       ├── TikTok Shop
       └── outros canais

O Flow NÃO é:
- produto para lojistas;
- Central do Vendedor Tambli;
- administrador de vendedores terceiros;
- módulo da Platform;
- visível nos produtos contratados por clientes;
- relacionado ao apps/marketplace.

Exemplo prático:
  Loja ABC vende um produto dentro da Tambli   → MARKETPLACE
  A própria Tambli anuncia uma furadeira no ML → FLOW

São operações completamente diferentes.

---

## 6. REGRA DE INTEGRAÇÃO — EVENTOS DE AUDITORIA

site, marketplace e platform fazem parte do ecossistema que o Hub administra.

O Hub deve consultar a mesma fonte de verdade/backend sempre que possível.

As ações importantes devem gerar histórico/auditoria:

  seller.created
  seller.suspended
  product.published
  product.rejected
  order.paid
  order.cancelled
  shipment.generated
  shipment.posted
  return.requested
  refund.completed
  subscription.activated
  subscription.cancelled
  subscription.plan_changed
  kyc.submitted
  kyc.approved
  kyc.rejected

O Flow permanece isolado dessa lógica de cliente/lojista.

---

## 7. FRASE DEFINITIVA DA ARQUITETURA

  Hub  = administra quem usa e vende dentro do ecossistema Tambli.
  Flow = administra a própria Tambli vendendo fora da Tambli.

---

## 8. REGRA DE NÃO REFATORAÇÃO DESTRUTIVA

- Não fazer refatoração destrutiva sem autorização explícita.
- Primeiro alinhar responsabilidades, rotas e navegação.
- Reutilizar Core e estruturas existentes quando fizer sentido.
- Preservar tudo que já está funcionando.

---

## 9. ESTRUTURA DE APPS DO MONOREPO

  apps/
  ├── flow/          → sistema interno (Tambli → canais externos)
  ├── hub/           → backoffice Tambli (administra Site + Marketplace + Platform)
  ├── marketplace/   → Central do Vendedor (vendedores de terceiros)
  ├── platform/      → produtos modulares (Agenda, Link, Loja, Perto, etc.)
  ├── play/          → checkout universal
  └── site/          → experiência pública (comprador final)

---

## 10. PORTAS DE DESENVOLVIMENTO (REGRA 44 — IMUTÁVEL)

  App         | URL Local               | Porta
  site        | http://localhost:5173   | 5173
  hub         | http://localhost:5174   | 5174
  flow        | http://localhost:3000   | 3000
  marketplace | http://localhost:5177   | 5177

Portas 5173 (site) e 5174 (hub) são absolutas e imutáveis.

---

Última revisão: 2026-10-04 | Versão: 2.0
Este documento é a referência definitiva. Em caso de conflito, este documento prevalece.
