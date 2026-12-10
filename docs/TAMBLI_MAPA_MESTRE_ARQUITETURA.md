# TAMBLI — MAPA MESTRE DA ARQUITETURA E DOS PRODUTOS

## OBJETIVO DESTE DOCUMENTO

Este documento é a referência oficial e permanente de arquitetura de todo o ecossistema Tambli.
Todas as próximas fases de implementação (banco, infraestrutura, backend e frontend) devem seguir este mapa estritamente.

==================================================
1. VISÃO DA TAMBLI
==================================================

Tambli é um ecossistema de comércio e gestão para negócios.
Não é somente um Marketplace, uma loja virtual, um sistema de agenda ou um sistema financeiro.
A Tambli possui diferentes portas de entrada para diferentes necessidades:
- Um barbeiro pode entrar pela Agenda.
- Uma empresa de locação pode entrar pela Locação.
- Uma confeiteira pode entrar por Encomendas.
- Uma loja pode entrar pela Loja.
- Uma pessoa que precisa cobrar um cliente pode entrar pelo Link.
- Um vendedor pode entrar pelo Marketplace.

Mesmo existindo várias portas de entrada, a Tambli compartilha uma fundação comum:
- identidade;
- negócios;
- membros;
- clientes;
- permissões;
- pagamentos;
- financeiro;
- notificações;
- auditoria;
- dados compartilháveis;
- infraestrutura.

Produto comercial não significa necessariamente sistema técnico completamente separado.

==================================================
2. MONOREPO
==================================================

A Tambli utiliza UM MONOREPO.

Apps existentes:
- apps/site
- apps/hub
- apps/flow
- apps/platform

Fronteiras previstas:
- apps/marketplace
- apps/public
- apps/play

Não criar apps separados para Agenda, Link, Loja, Orçamentos, Locação.
Esses produtos são experiências modulares servidas principalmente por: `apps/platform`.

==================================================
3. APPS / SISTEMAS PRINCIPAIS
==================================================

### apps/site
- MARKETPLACE PÚBLICO da Tambli (`tambli.com.br`).
- Destinado ao consumidor final: descobrir e comprar produtos vendidos no Marketplace Tambli.
- NÃO é painel de vendedor, NÃO é Platform, NÃO é painel administrativo interno.

### apps/hub
- Backoffice INTERNO da própria Tambli.
- Usado exclusivamente pela equipe Tambli para governança, negócios, contas, módulos, solicitações, aprovações, KYC, suporte, moderação, bloqueios, auditoria, financeiro da plataforma e configurações globais.
- O comerciante NÃO administra seu negócio pelo Hub.

### apps/flow
- Sistema de OPERAÇÃO MULTICANAL.
- Centraliza operações de canais externos e internos (Mercado Livre, Shopee, Magalu, TikTok Shop, Tambli e outros).
- Permanece uma frente própria e produto independente.

### apps/platform
- Motor técnico dos PRODUTOS MODULARES para empresas e profissionais.
- "Platform" é nome técnico interno. Não existe subdomínio platform.tambli.com.br obrigatório para o usuário final.
- Subdomínios (agenda.tambli.com.br, link.tambli.com.br, loja.tambli.com.br, orcamentos.tambli.com.br, locacao.tambli.com.br) apontam para apps/platform.
- A experiência muda conforme: hostname + negócio ativo + produtos ativos + permissões.

### apps/marketplace (Fronteira futura)
- CENTRAL DO VENDEDOR DO MARKETPLACE (`marketplace.tambli.com.br`).
- Separada de Platform.
- Cuida de onboarding de seller, catálogo marketplace, ofertas, SKU, preço, estoque, pedidos, logística, devoluções, financeiro, repasses, reputação, Seller API.
- Diferença: site (tambli.com.br) = comprador; marketplace.tambli.com.br = vendedor.

### apps/public (Fronteira futura)
- Renderer multi-tenant das experiências públicas dos negócios (agendamento público, loja pública, cardápio, catálogo, orçamento, reserva, encomenda, evento, domínio próprio).
- Platform = empresário administra; Public = cliente do empresário visualiza/interage.
- Public NÃO é painel administrativo.

### apps/play (Fronteira futura)
- Checkout universal Tambli (`play.tambli.com.br`).
- Convergência de pagamento para todos os produtos (Agenda, Link, Loja, Orçamento, Encomenda, Reserva, Locação, Evento, Marketplace).
- Play é CHECKOUT com sessão criada no backend. Play NÃO é Link de Pagamento.

==================================================
4. COMO FUNCIONA A PLATFORM MODULAR
==================================================

- Não exibir painel com 15 produtos para todos os clientes.
- `primary_experience` = experiência padrão do negócio (ex: agenda).
- `hostname` = contexto solicitado naquele acesso (ex: link.tambli.com.br).
- Se o produto solicitado via hostname estiver ativo no negócio, a Platform abre contextualizada nele, sem alterar permanentemente a primary_experience.

==================================================
5. PRODUTO NÃO CONTRATADO
==================================================

- Acessar um subdomínio NÃO concede acesso a produto não contratado.
- Se o módulo não estiver ativo, a interface exibe apresentação/ativação, sem liberar operação real. Autorização depende de produto ativo e permissões.

==================================================
6. LOGIN — REGRA OFICIAL
==================================================

- Base de login compartilhada entre os produtos da Platform.
- Uma mesma identidade Tambli, um mesmo mecanismo de autenticação.
- Contexto visual e textual adaptado ao produto solicitado (ex: agenda.tambli.com.br/login vs link.tambli.com.br/login).
- Identifica PESSOA (auth.users), NÃO negócio.

==================================================
7. LOGIN IDENTIFICA PESSOA, NÃO NEGÓCIO
==================================================

- Fluxo: auth.users → business_members → negócios permitidos → active_business.
- Um usuário pode participar de vários negócios com papéis diferentes.
- Um negócio pode ter vários usuários (proprietário, sócio, gerente, colaborador).
- Nunca assumir email = business.

==================================================
8. PRODUTOS OFICIAIS DA PLATFORM
==================================================

1. **AGENDA (`agenda.tambli.com.br`)**: Serviços com horário, profissionais, unidades, recursos físicos individuais, disponibilidade anti-double-booking, calendário, holds, appointments. Comercial, não clínico.
2. **LINK DE PAGAMENTO (`link.tambli.com.br`)**: Cobrança simples compartilhável (única ou reutilizável). Cria a cobrança e direciona para o Play.
3. **ORÇAMENTOS (`orcamentos.tambli.com.br`)**: Propostas comerciais (itens, produtos, serviços, desconto, validade, aprovação/rejeição pelo cliente, sinal/integral via Play).
4. **LOJA (`loja.tambli.com.br`)**: Loja própria direta do lojista (produtos, variações, estoque, carrinho, cupons, templates). Separada de Marketplace.
5. **CARDÁPIO DIGITAL (`cardapio.tambli.com.br`)**: Modo do Commerce/Loja para alimentação/delivery.
6. **CATÁLOGO ONLINE (`catalogo.tambli.com.br`)**: Modo do Commerce/Loja para exibição e consulta.
7. **PEDIDOS (`pedidos.tambli.com.br`)**: Gestão operacional simples de pedidos (WhatsApp, balcão, balcão, etc.), compartilhando a engine de Orders.
8. **ENCOMENDAS (`encomendas.tambli.com.br`)**: Produção sob demanda com data futura, personalização, capacidade e sinal configurável.
9. **RECORRÊNCIA (`recorrencia.tambli.com.br`)**: Gestão de cobrança recorrente, contratos/planos, vencimentos, régua de cobrança e histórico.
10. **RESERVAS (`reservas.tambli.com.br`)**: Reserva de recursos/espaços/quadras por período. Foco em recurso/espaço + disponibilidade.
11. **LOCAÇÃO (`locacao.tambli.com.br`)**: Aluguel de ativos físicos de clientes com períodos, caução, retirada, devolução, danos/inspeção.
12. **EVENTOS (`eventos.tambli.com.br`)**: Eventos com lotes, ingressos, participantes, QR ticket, check-in e cobrança via Play.
13. **FIDELIDADE (`fidelidade.tambli.com.br`)**: Pontos, cashback, recompensas e regras. Funciona independentemente de ter loja.

==================================================
9. PLAY — CHECKOUT UNIVERSAL
==================================================

- `play.tambli.com.br`
- Backend cria sessão de checkout canônica (`checkout_session`).
- Frontend nunca define valor final de forma arbitrária.
- Todos os produtos convergem para o Play quando precisam cobrar.

==================================================
10. CORE COMPARTILHADO
==================================================

- Contém: businesses, members, locations, customers, permissions, payments, financial, notifications, audit, media, checkout, catalog, orders, availability, inventory.
- Evita redundância técnica sem sobrecarregar o Core com regras ultra-específicas de cada nicho.

==================================================
11. REGRAS DE ESCOPO E NÃO INVENÇÃO
==================================================

- Não inventar bancos/tabelas/features além do especificado.
- Não transformar produtos comerciais em fintechs ou hospitais.
- Preservar o propósito de cada produto com foco em execução incremental e segura.
