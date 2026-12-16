# ==============================================================
# Tambli — REGRAS OFICIAIS DE ARQUITETURA DO MONOREPO
# ==============================================================
#
# ESTE DOCUMENTO É REGRA PERMANENTE DO PROJETO.
#
# TODA IA, DESENVOLVEDOR OU AGENTE DE CÓDIGO DEVE RESPEITAR
# ESTAS REGRAS ANTES DE ALTERAR QUALQUER PARTE DO SISTEMA.
# ==============================================================


# 1. ESTRUTURA OFICIAL

O monorepo Tambli possui três aplicações principais:

apps/
├── flow/
├── hub/
└── site/

Cada aplicação possui uma responsabilidade própria.

NÃO misturar responsabilidades entre elas.


# 2. FLOW

apps/flow/

O FLOW é o sistema interno de operação dos marketplaces.

Responsabilidades principais:

- Mercado Livre;
- Shopee;
- outros marketplaces;
- sincronização de catálogo;
- sincronização de vendas;
- operações de marketplace;
- estoque operacional relacionado aos marketplaces;
- pedidos de marketplace;
- integrações de marketplace;
- monitoramento de marketplace;
- processos internos do marketplace.

REGRA ABSOLUTA:

apps/flow/ NÃO deve ser alterado sem autorização explícita.

Não redesenhar.

Não migrar.

Não reestruturar.

Não substituir funcionalidades existentes.

Não criar dependências novas desnecessárias.

Não alterar dados do FLOW para solucionar problemas do HUB ou SITE.

O FLOW é considerado um sistema existente e funcional.


# 3. HUB

apps/hub/

O HUB é o centro administrativo da loja própria Tambli.

O HUB NÃO é o FLOW.

O HUB NÃO é o SITE público.

Responsabilidades:

- produtos da loja;
- catálogo da loja;
- segmentos;
- categorias;
- subcategorias;
- clientes;
- pedidos da loja;
- vendas da loja;
- checkout;
- pagamentos;
- frete;
- Correios;
- transportadoras;
- marketing;
- promoções;
- campanhas;
- mídia;
- páginas;
- temas;
- templates;
- headers;
- menus;
- footers;
- SEO;
- configurações da loja;
- usuários;
- colaboradores;
- permissões;
- integrações;
- relatórios;
- Page Builder;
- gerenciamento das publicações do SITE.


# 4. SITE

apps/site/

O SITE é a experiência pública da Tambli.

Ele é destinado ao cliente final.

Responsabilidades:

- Home;
- segmentos;
- categorias;
- produtos;
- páginas institucionais;
- páginas promocionais;
- páginas de campanha;
- checkout público;
- conta do cliente;
- conteúdo publicado pelo HUB.

O SITE deve consumir conteúdo publicado.

O SITE NÃO deve funcionar como painel administrativo.

O SITE NÃO deve possuir ferramentas administrativas internas.

O SITE NÃO deve alterar diretamente dados administrativos.

O SITE deve renderizar o estado publicado.


# 5. RELAÇÃO ENTRE OS SISTEMAS

A arquitetura conceitual oficial é:

FLOW
↓
operação de marketplaces

HUB
↓
administração da loja própria
↓
Page Builder
↓
publicação

SITE
↓
experiência pública


# 6. REGRA FUNDAMENTAL

HUB ADMINISTRA.

SITE APRESENTA.

FLOW OPERA MARKETPLACES.

Nunca inverter essas responsabilidades.


# 7. PAGE BUILDER

O Page Builder pertence ao HUB.

O editor é uma ferramenta administrativa.

O conteúdo produzido pelo editor é publicado no SITE.

Fluxo:

HUB
→ Páginas
→ Editar
→ Page Builder
→ Salvar
→ Publicar
→ SITE


# 8. EDITOR E RENDERER

O editor e o renderer público devem compartilhar o mesmo modelo de dados/schema.

Arquitetura:

Page Builder
↓
Page Schema
↓
Supabase
↓
Published Version
↓
SITE Renderer

Não criar um editor que gere um formato e um SITE que utilize outro formato.

O schema da página é a fonte de verdade da apresentação.


# 9. PÁGINAS

Toda página possui:

- ID;
- nome;
- slug;
- URL;
- tipo;
- status;
- template;
- tema;
- schema;
- SEO;
- publicação;
- timestamps.

Uma página pode ser:

- Home;
- Segmento;
- Categoria;
- Produto;
- Landing Page;
- Campanha;
- Institucional;
- Contato;
- Página personalizada;
- outros tipos futuros.


# 10. URL PÚBLICA

Cada página possui uma URL pública própria.

Exemplo:

/ferramentas
/ferramentas/furadeiras
/produto/parafusadeira-x
/black-friday

A URL pública NÃO é a URL do editor.

Editor:

/editor/page/[id]

Público:

/[futuro-slug]

Editar uma página não deve criar uma nova URL.

Publicar não deve mudar automaticamente o slug.

A URL original deve permanecer estável.


# 11. GERENCIADOR DE PÁGINAS

O HUB deve possuir:

HUB
→ Páginas

A listagem deve mostrar todas as páginas.

Cada página deve possuir:

- Editar;
- Visualizar;
- Pré-visualizar;
- Duplicar;
- Publicar;
- Despublicar;
- Copiar URL;
- Excluir.

Clicar em EDITAR deve abrir o editor da página correta.


# 12. ISOLAMENTO DE PÁGINAS

Cada página possui schema independente.

Editar:

Página A

não pode modificar:

Página B.

Componentes locais são independentes.

Somente componentes globais podem compartilhar alterações.


# 13. GLOBAL COMPONENTS

Componentes podem ser:

LOCAL

ou

GLOBAL.

Global:

alteração em uma instância atualiza todas as instâncias vinculadas.

Local:

alteração somente naquela página.

Também deve existir:

CONVERTER GLOBAL → LOCAL


# 14. THEMES

Temas são globais.

Um tema pode controlar:

- fontes;
- cores;
- espaçamento;
- tipografia;
- botões;
- radius;
- sombras;
- design tokens;
- comportamento visual.

Páginas podem usar:

- tema global;
- tema específico;
- overrides locais.

Override local tem prioridade sobre configuração global.


# 15. TEMPLATES

Templates são estruturas reutilizáveis.

Podem existir templates para:

- Home;
- Produto;
- Categoria;
- Segmento;
- Landing;
- Campanha;
- Institucional;
- Checkout;
- outros.

Template não é página.

Template é um modelo para criação/reutilização.


# 16. DESIGN SYSTEM

O projeto deve possuir um Design System centralizado.

Separar:

DESIGN SYSTEM INTERNO
e
DESIGN SYSTEM PÚBLICO.

## HUB

O HUB utiliza o design interno administrativo:

- clean;
- branco;
- objetivo;
- leve;
- profissional;
- mesma tipografia;
- mesmos botões;
- mesmos inputs;
- mesmos cards;
- mesmos espaçamentos.

## SITE

O SITE utiliza a identidade visual padrão oficial Tambli (1:1 padrão Apple):

- Top Announcement Ribbon no topo;
- Global Header translúcido com navegação e flyout da sacola;
- Hero Tiles de grande impacto com botões "Saber mais" e "Comprar/Pedido antecipado";
- Mosaico de Promos 2x2 com cards de produto e acabamento limpo;
- Galeria de Entretenimento dinâmica com carrossel e controles;
- Páginas de Produto com Local Nav fixo, Marquee Hero com gradiente, Highlights interativos, seletor visual de cores, capítulos de storytelling (Performance, Display, IA, Conectividade) e vantagens de compra;
- Rodapé Oficial com Diretório de 5 colunas, notas de rodapé legais e copyright;
- Páginas Nativas e Protegidas do Sistema (1:1 Apple Store Oficial):
  * Conta do Cliente (`/conta`);
  * Histórico de Pedidos (`/pedidos`);
  * Itens Salvos (`/itens-salvos`);
  * Sacola de Compras (`/sacola`);
  * Localizador / Busca de Pedidos (`/buscar-pedido`);
  * Iniciar Sessão IDMS em 2 etapas (`/login`);
  * Checkout (`/checkout`).
- editorial, premium, fundo branco/f5f5f7, grandes imagens, produto protagonista.

REGRA PERMANENTE: ESTA IDENTIDADE VISUAL E AS PÁGINAS DO SISTEMA SÃO O PADRÃO OFICIAL DEFINITIVO E NÃO DEVEM SER ALTERADAS OU MODIFICADAS SEM ORDEM EXPLÍCITA.

Não misturar os dois sistemas.


# 17. BIBLIOTECA DO PAGE BUILDER

A biblioteca deve ser baseada em:

- elementos;
- presets;
- blocos;
- seções;
- templates;
- globais;
- efeitos.

Ao arrastar um preset:

ele já deve possuir:

- layout;
- tipografia;
- espaçamento;
- responsividade;
- estilo;
- comportamento.

Preset NÃO significa bloqueado.

Tudo deve continuar editável.


# 18. RESPONSIVIDADE

Todo elemento criado no Page Builder deve possuir suporte a:

- Desktop;
- Tablet;
- Mobile.

Os componentes devem nascer responsivos.

O editor deve permitir selecionar o viewport.

Exemplo:

Desktop
Tablet
Mobile

Mudanças específicas por viewport devem ser possíveis.

Não exigir reconstrução do elemento para cada dispositivo.


# 19. DADOS

Quando possível, utilizar dados reais do banco.

Não criar conteúdo fictício para substituir dados reais do sistema.

Conteúdo DEMO só pode existir quando explicitamente configurado como DEMO.


# 20. DADOS DINÂMICOS

O Page Builder deve suportar dados dinâmicos.

Exemplo:

{{product.name}}
{{product.price}}
{{product.image}}
{{product.description}}
{{product.specifications}}

Isso permite reutilizar os mesmos componentes em diferentes produtos.


# 21. LOOP / COLLECTION

Componentes repetitivos devem suportar dados dinâmicos.

Exemplo:

Product Card

pode renderizar:

Produto A
Produto B
Produto C
Produto D

com filtros, ordenação e limite.


# 22. BANCO DE DADOS

Não alterar tabelas do FLOW para solucionar problemas do HUB ou SITE.

Sempre preferir:

- novas tabelas;
- novas relações;
- novas views;
- novas estruturas isoladas;

quando apropriado.

Antes de ALTER TABLE em qualquer estrutura existente:

AUDITAR DEPENDÊNCIAS.

Verificar:

- FLOW;
- HUB;
- SITE;
- queries;
- RLS;
- serviços;
- triggers;
- integrações.


# 23. MIGRATIONS

Não criar migrations desnecessariamente.

Antes de criar uma migration:

1. verificar se a estrutura já existe;
2. verificar migrations anteriores;
3. verificar dependências;
4. verificar RLS;
5. verificar impacto no FLOW.

Nunca apagar ou sobrescrever migration existente.

Novas migrations devem ser incrementais.


# 24. RLS E SEGURANÇA

A segurança do Supabase deve permanecer ativa.

Nunca resolver problema removendo RLS permanentemente.

Usuários administrativos:

HUB

Usuários públicos:

SITE

Visitantes não devem acessar:

- drafts;
- dados administrativos;
- clientes;
- pedidos privados;
- configurações.


# 25. DEMO MODE

O projeto pode possuir um modo:

DEMO_MODE=true

Durante desenvolvimento:

acesso pode ser mais permissivo.

Porém:

DEMO_MODE NÃO deve destruir a arquitetura de segurança.

Quando o sistema entrar em produção:

DEMO_MODE deve ser desativado.

O usuário demo deve ser removível.


# 26. AUTENTICAÇÃO

Não criar sistemas de autenticação duplicados.

Utilizar a arquitetura oficial de autenticação do projeto.

FLOW, HUB e SITE devem compartilhar identidade quando necessário, mas manter seus próprios escopos de autorização.


# 27. PERMISSÕES

Permissões devem ser separadas por responsabilidade.

Exemplo:

MASTER
ADMIN
EDITOR
CATALOG
MARKETING
FINANCE
SUPPORT

A permissão deve controlar o que o usuário pode acessar no HUB.

Não duplicar sistemas de permissões existentes sem necessidade.


# 28. PRODUTOS

O produto pode ter:

- dados operacionais;
- dados de custo;
- dados da loja;
- dados de apresentação.

Não misturar automaticamente:

CUSTO

com

PREÇO DE VENDA.

Dados de marketplace e dados da loja própria devem possuir separação adequada.


# 29. FLOW → HUB

Futuramente pode existir sincronização.

Exemplo conceitual:

FLOW
↓
catálogo compartilhado
↓
HUB
↓
SITE

Mas essa integração deve ser explícita.

Não fazer alterações mágicas ou silenciosas.

Antes de sincronizar qualquer campo:

documentar origem e destino.


# 30. HUB → SITE

O HUB publica.

O SITE consome.

Fluxo:

HUB
→ Draft
→ Preview
→ Published
→ SITE

O SITE deve mostrar somente estado publicado para visitantes.


# 31. CACHE E PUBLICAÇÃO

Publicação deve atualizar o estado público.

Quando necessário:

- invalidar cache;
- atualizar snapshot;
- atualizar versão;
- garantir consistência do renderer.


# 32. CÓDIGO COMPARTILHADO

Conforme o projeto crescer, utilizar packages compartilhados.

Estrutura recomendada:

packages/
├── ui/
├── types/
├── auth/
├── database/
├── design-system/
└── page-builder/

Não copiar o mesmo código entre:

FLOW
HUB
SITE

quando ele puder ser compartilhado de maneira segura.


# 33. PAGE BUILDER PACKAGE

O motor do Page Builder deve ser reutilizável.

Idealmente conter:

- schema;
- tipos;
- renderer;
- presets;
- components;
- responsive engine;
- utilities.

HUB utiliza o editor.

SITE utiliza o renderer.


# 34. NÃO CRIAR DUPLICAÇÃO

Antes de criar um novo:

- componente;
- serviço;
- hook;
- tipo;
- utilitário;

verificar se já existe.

Evitar:

ProductCard1
ProductCard2
ProductCard3

quando existe um sistema de variantes.


# 35. UI

Toda interface administrativa nova deve reutilizar o Design System do HUB.

Não criar uma tela com aparência completamente diferente.

Mesmo:

Produtos
Clientes
Vendas
Marketing
Checkout
Configurações

devem parecer parte da mesma aplicação.


# 36. SITE

Toda página pública deve reutilizar o Design System público.

Não criar páginas públicas com estilos desconectados entre si.


# 37. TESTES

Antes de considerar uma alteração concluída:

- lint;
- build;
- testes funcionais;
- verificar rotas;
- verificar responsive;
- verificar persistência;
- verificar RLS quando aplicável.

Alterações no HUB devem ser testadas sem quebrar:

SITE
FLOW.


# 38. REGRA DE IMPACTO

Antes de alterar qualquer arquivo:

identificar:

1. aplicação;
2. dependências;
3. consumidores;
4. banco;
5. rotas;
6. APIs.

Nunca modificar por tentativa e erro.


# 39. REGRA PARA IA

Toda IA que trabalhar neste projeto deve seguir este procedimento:

1. INSPECIONAR
2. ENTENDER
3. IDENTIFICAR IMPACTO
4. IMPLEMENTAR
5. TESTAR
6. VERIFICAR BUILD
7. INFORMAR ALTERAÇÕES

Não começar alterando arquivos sem entender a arquitetura.


# 40. REGRA DE NÃO DESTRUIÇÃO

Nunca:

- apagar funcionalidades existentes sem autorização;
- substituir arquivos inteiros desnecessariamente;
- resetar banco;
- apagar dados;
- remover RLS;
- alterar FLOW para corrigir HUB;
- alterar SITE para corrigir FLOW;
- criar duplicação de sistemas.


# 41. REGRA DE DOMÍNIO

Cada sistema possui domínio conceitual próprio.

FLOW:
Marketplace.

HUB:
Loja própria + administração.

SITE:
Cliente final.

Essa separação deve ser mantida permanentemente.


# 42. OBJETIVO FINAL

A arquitetura Tambli deve evoluir para:

FLOW
=
sistema de operação de marketplaces

HUB
=
sistema administrativo completo da loja própria

SITE
=
loja pública

PAGE BUILDER
=
motor visual de criação e publicação

DESIGN SYSTEM
=
linguagem visual compartilhada de cada contexto

DATABASE
=
fonte de dados com responsabilidades bem definidas


# 43. REGRA MÁXIMA

ANTES DE FAZER UMA ALTERAÇÃO, SEMPRE PERGUNTAR:

"Esta funcionalidade pertence ao FLOW, HUB ou SITE?"

Se pertence ao FLOW:
não implementar no HUB.

Se pertence ao HUB:
não colocar a lógica administrativa no SITE.

Se pertence ao SITE:
não colocar lógica administrativa no SITE.

Se for compartilhado:
considerar package compartilhado.


# ==============================================================
# REGRA PERMANENTE 44 — PORTAS DE DESENVOLVIMENTO (OFICIAL)
# ==============================================================

ESTA É UMA REGRA ABSOLUTA E IMUTÁVEL.

NENHUMA IA, AGENTE, DESENVOLVEDOR OU FERRAMENTA PODE ALTERAR
AS PORTAS ABAIXO SEM ORDEM EXPLÍCITA E DIRETA DO PROPRIETÁRIO.

## Mapeamento oficial de domínios e portas:

| Domínio | Função | Ambiente Local / Porta |
| :--- | :--- | :--- |
| **teknixbrasil.com.br** | Site oficial / e-commerce da Tambli | `http://localhost:5173` |
| **api.teknixbrasil.com.br** | API central — concentra as APIs e integrações do ecossistema | `http://localhost:3000/api` |
| **auth.teknixbrasil.com.br** | Autenticação — login, sessão, tokens, 2FA e recuperação de acesso | `http://localhost:5173/login` |
| **flow.teknixbrasil.com.br** | Tambli Flow — operação de marketplaces, pedidos, vendas, estoque etc. | `http://localhost:3000` |
| **hub.teknixbrasil.com.br** | Tambli Hub — administração e gerenciamento da loja/site | `http://localhost:5174` |
| **mail.teknixbrasil.com.br** | Serviço de e-mails transacionais e comunicações | `localhost` |
| **play.teknixbrasil.com.br** | Tambli Play — checkout e fluxo de pagamento | `http://localhost:5173/checkout` |
| **security.teknixbrasil.com.br** | Central de Segurança — segurança da conta e do ecossistema | `http://localhost:3000/api/security` |

## Regras das portas:

1. O SITE SEMPRE roda na porta 5173.
   - vite.config.ts do SITE deve conter: port: 5173, strictPort: true
   - NUNCA remover strictPort do SITE.

2. O HUB SEMPRE roda na porta 5174.
   - vite.config.ts do HUB deve conter: port: 5174, strictPort: true
   - NUNCA remover strictPort do HUB.

3. O FLOW roda na porta 3000 (padrão Next.js).

4. Todas as URLs públicas do projeto são baseadas em:
   http://localhost:5173/[rota]

5. Exemplos de rotas oficiais:
   http://localhost:5173/                     → Home
   http://localhost:5173/checkout             → Checkout
   http://localhost:5173/sacola               → Sacola
   http://localhost:5173/conta                → Conta do Cliente
   http://localhost:5173/pedidos              → Histórico de Pedidos
   http://localhost:5173/login                → Login
   http://localhost:5173/produto/:sku         → Produto (por SKU/ID)
   http://localhost:5173/produto/:cat/:slug   → Produto (por categoria/slug)
   http://localhost:5173/ferramentas          → Segmento Ferramentas
   http://localhost:5173/mac                  → Segmento Mac

6. O HUB (administração) fica em:
   http://localhost:5174/

## NUNCA faça:
- Mudar port: 5173 para qualquer outro valor no site/vite.config.ts
- Remover strictPort: true do site/vite.config.ts
- Redirecionar rotas do SITE para outra porta
- Criar um segundo servidor do SITE em porta diferente

# ==============================================================
# REGRA OFICIAL 45 — WORKSPACE DESIGN SYSTEM TAMBLI (16 FRENTES)
# ==============================================================

ESTA É UMA REGRA PERMANENTE DO PROJETO TAMBLI.

O layout construído no Workspace é o PADRÃO VISUAL MESTRE de todo o Workspace Tambli (não apenas Tambli Empresas).

NÃO CRIE UM DESIGN DIFERENTE PARA CADA PRODUTO.

Este layout define a estrutura visual, comportamento, proporções e experiência global do Workspace.

Todas as 16 frentes utilizam o mesmo padrão:
1. Tambli Agenda
2. Tambli Link
3. Tambli Orçamentos
4. Tambli Loja
5. Tambli Pedidos
6. Tambli Cardápio
7. Tambli Catálogo
8. Tambli Encomendas
9. Tambli Recorrência
10. Tambli Reservas
11. Tambli Locação
12. Tambli Eventos
13. Tambli Fidelidade
14. Tambli Compras
15. Tambli Perto
16. Tambli Empresas

## 1. O QUE DEVE SER GLOBAL
O Workspace Mestre deve controlar e reutilizar:
Header, navegação superior, seletor de produto, menu lateral/flutuante, largura máxima, grid, background, espaçamentos, tipografia, cores, bordas, radius, sombras, cards, botões, inputs, selects, tabelas, gráficos, tooltips, dropdowns, estados vazios, skeletons, notificações, modais, full-screen flows, transições, microinterações e responsividade.

Nunca espalhar valores visuais hardcoded pelos produtos. Utilizar sempre tokens globais do Design System:
- `--tambli-primary`
- `--workspace-background`
- `--workspace-surface`
- `--workspace-radius`
- `--workspace-shadow`
- `--workspace-gap`
- `--workspace-content-width`

## 2. O QUE CADA PRODUTO PODE MUDAR
Cada frente possui sua própria experiência e define:
conteúdo, título, navegação contextual, métricas, ações, cards, gráficos, tabelas, ferramentas, dados, estados e componentes especializados.

FÓRMULA: MESMO DESIGN SYSTEM + MESMO WORKSPACE SHELL + EXPERIÊNCIA ESPECIALIZADA POR PRODUTO.
- Agenda: construída ao redor de agenda do dia, horários, profissionais e atendimentos.
- Link: construído ao redor de criar cobrança, links e pagamentos.
- Pedidos: construído ao redor de fila operacional de pedidos.
- Reservas: construído ao redor de calendário e ocupação de recursos.
- Compras: construído ao redor de busca e análise de viabilidade de produto.

NUNCA transformar em template genérico ("4 cards + gráfico + tabela" repetidos). O conteúdo é contextual à tarefa principal.

## 3. EXPERIÊNCIAS DE AÇÃO (IMMERSIVE FLOW)
Ações importantes (Novo agendamento, Criar cobrança, Criar orçamento, etc.) não abrem formulários simples: utilizam o padrão Full-Screen Immersive Flow (focado, sem mostrar "Passo 1 de 6", revelando apenas a próxima decisão necessária).

## 4. REGRA FINAL
O Workspace é a casa. Cada frente é uma experiência dentro dessa casa.
Consistência sem engessamento.

# ==============================================================
# REGRA OFICIAL 46 — WORKSPACE UTILITY DOCK (5 FERRAMENTAS FIXAS)
# ==============================================================

ESTA É UMA REGRA PERMANENTE DO PROJETO TAMBLI.

A barra flutuante lateral (Cápsula Flutuante) pertence ao **Workspace Master**, não a nenhuma frente isolada.
Portanto, os 5 botões da cápsula são **ferramentas universais e imutáveis**.

NUNCA transformar os botões da cápsula em ícones ou menus de produtos (ex: "Agenda", "Loja", "Pedidos", "Link").
O seletor de produtos e frentes já cumpre esse papel na navegação superior.

## Regra do Utility Dock:
**O ícone nunca muda → a função nunca muda → apenas o conteúdo interno entende qual frente está ativa.**

| Posição | Ícone | Função Fixa | Tooltip | Comportamento Contextual por Frente |
|---|---|---|---|---|
| **1** | 🔍 (`Search`) | **Buscar** | Buscar | Busca contextual (clientes/atendimentos na Agenda, cobranças no Link, propostas em Orçamentos, produtos em Loja/Catálogo) |
| **2** | ↗ (`Share2`) | **Compartilhar** | Compartilhar | Compartilha o canal público ativo (agenda pública, link de pagamento, proposta comercial, vitrine da loja, QR Code) |
| **3** | ⚡ (`Zap`) | **Central de Atividade** | Atividade | Feed de eventos e atividade em tempo real da frente (atendimentos confirmados, pagamentos recebidos, propostas aprovadas) |
| **4** | ☆ (`Star`) | **Atalhos Rápidos** | Atalhos | Ações frequentes contextuais da frente (+ Novo agendamento, Bloquear horário, Criar cobrança Pix, Nova proposta, Modo escuro) |
| **5** | 🛡 (`Shield`) | **Workspace & Segurança** | Workspace | Controles do Workspace, status de criptografia, conformidade RLS, IDMS e tenant |

O Utility Dock é global e imutável nas 16 frentes Tambli:
Agenda, Link, Orçamentos, Loja, Pedidos, Cardápio, Catálogo, Encomendas, Recorrência, Reservas, Locação, Eventos, Fidelidade, Compras, Perto e Empresas.

# ==============================================================
# REGRA OFICIAL 47 — PRINCÍPIO GLOBAL DE UX: TASK-FIRST WORKSPACE
# (PROGRESSIVE DISCLOSURE & CONTEXTUAL UX)
# ==============================================================

ESTA É UMA REGRA PERMANENTE DO PROJETO TAMBLI.

Todas as frentes do Tambli Workspace devem seguir uma arquitetura de experiência
**Task-First / Task-Oriented UX**, com **Progressive Disclosure** e **Contextual UX**.

Lema Oficial de Produto:
> **“Simples para começar. Pronto para crescer.”**

## 1. OBJETIVO
Cada frente Tambli deve ser simples o suficiente para uma pessoa que trabalha sozinha abrir o sistema e conseguir operar seu negócio sem treinamento, sem conhecer termos técnicos e sem precisar navegar por dezenas de páginas.

Isso **NÃO significa construir produtos limitados**.
O mesmo sistema suporta naturalmente:
- profissional autônomo / pessoa trabalhando sozinha;
- pequeno negócio;
- negócio com colaboradores / vários profissionais;
- empresa com equipes e múltiplas unidades;
- crescimento contínuo da operação.

A complexidade deve existir na **arquitetura**, mas nunca ser jogada na interface antes de ser necessária.

## 2. PRINCÍPIO CENTRAL
**Comece simples. Revele complexidade conforme ela se torna necessária.**
- 1 profissional: experiência extremamente enxuta e direta ao ponto.
- 3 profissionais: revelam-se filtros e monitor da equipe.
- Equipes e unidades: revelam-se controles de gestão, permissões e governança.

## 3. TASK-FIRST (AÇÃO > CADASTRO)
Nunca organizar a experiência ao redor de banco de dados ou cadastros frios (`Cadastros → Clientes → Novo → Formulário`).
Organize ao redor das coisas que o usuário quer realizar:
- Agenda: **+ Novo agendamento** → *Quem vamos atender?*
- Link: **Criar cobrança Pix / Cartão** → *Quanto quer receber?*
- Orçamentos: **Criar proposta** → *Para quem é a proposta?*
- Loja / Catálogo: **Adicionar produto** / **Fila de pedidos**
- Eventos: **Criar evento** / **Check-in da portaria**

## 4. MENOS TELAS & MENOS TEXTO
- Não criar páginas apenas porque existe uma entidade no banco.
- Resolver a ação no contexto atual (Full-Screen Immersive Flows, Context Sheets, Utility Surfaces).
- Títulos curtos, humanos e orientados à decisão (*"Com quem?"*, *"Quando fica melhor?"*, *"Quanto quer receber?"*).

## 5. TESTE DE SIMPLICIDADE DE PRODUTO
1. *"Uma pessoa que trabalha sozinha consegue entender o que fazer aqui em poucos segundos?"*
2. *"Se esse negócio crescer, a arquitetura consegue revelar mais capacidade sem reconstruirmos o produto?"*

# ==============================================================
# REGRA OFICIAL 48 — REGRA GLOBAL DE RESPONSIVIDADE TAMBLI
# (MOBILE-FIRST & RESPONSIVE BY DESIGN)
# ==============================================================

ESTA É UMA REGRA PERMANENTE DO PROJETO TAMBLI.

Todo o Tambli Workspace deve ser **Mobile-First e Responsive by Design**, mantendo a mesma identidade visual do desktop.
O cliente acessa pelo navegador (sem aplicativo nativo); a interface web deve entregar a melhor experiência Task-Oriented UX móvel da sua vida, provando que não precisa de aplicativo e consegue resolver tudo pelo navegador.

## 1. OBJETIVO
Em qualquer tamanho de tela, a experiência deve continuar:
**simples · rápida · limpa · objetiva · sem excesso de texto**

Não apenas diminuir componentes do desktop.
**Reorganizar a experiência de acordo com o espaço disponível.**

## 2. ADAPTAÇÃO POR DISPOSITIVO
- **Desktop (1440px+):** Mostra contexto simultâneo (`Resumo + operação principal + informações contextuais`).
- **Tablet (768px–1024px):** Reorganiza contexto (`3 colunas → 2 colunas`, informações secundárias recolhem, preservando a ação principal).
- **Mobile (360px–430px):** Prioriza ação em **1 coluna** (`O que está acontecendo? O que preciso fazer? Qual é a próxima ação?`). Informações secundárias ficam sob demanda.

FÓRMULA REGRA DE ADAPTAÇÃO:
> **Desktop mostra contexto.**
> **Tablet reorganiza contexto.**
> **Mobile prioriza ação.**

## 3. PRIORIDADE DE CONTEÚDO
Não tentar mostrar tudo no celular:
**Essencial → Contextual → Secundário → Avançado**
Quanto menor a tela, maior deve ser a prioridade do essencial.

## 4. TEXTO
Não criar explicações maiores para compensar telas pequenas:
- Preferir: **Agendar** (em vez de *Criar um novo agendamento*)
- Preferir: **Cobrar** (em vez de *Realizar cobrança do cliente*)
- Preferir: **Compartilhar** (em vez de explicações longas)

## 5. COMPONENTES
Cards, tabelas, timelines, gráficos e controles possuem comportamento responsivo próprio:
- Proibido texto espremido ou botões minúsculos;
- Proibido scroll horizontal acidental de tela inteira;
- Proibido tabelas desktop comprimidas no celular (transforme a apresentação para cards de lista no mobile);
- Proibido excesso de elementos simultâneos.

## 6. AÇÕES & FLUXOS IMERSIVOS
- A ação principal da tela permanece sempre fácil de alcançar (com botão de ação destacado ou fixo no mobile quando apropriado).
- Full-Screen Flows: desktop tem experiência ampla e imersiva; mobile tem experiência 100% full-screen com **uma decisão por vez**.

## 7. TESTE OBRIGATÓRIO
Toda frente deve ser validada nos seguintes formatos:
- `Desktop 1440+`
- `Notebook 1024–1366`
- `Tablet 768`
- `Mobile 390`
- `Mobile pequeno 360`

## 8. REGRA FINAL
> **“Menos espaço = mais prioridade, não mais aperto.”**
Preserve a identidade Tambli, reduza ruído, reorganize conteúdo e mantenha a ação principal evidente.

# ==============================================================
# REGRA OFICIAL 49 — ARQUITETURA DE INTELIGÊNCIA EM CASCATA &
# DIRETRIZES DE DESENVOLVIMENTO COM IA (CONTEXT7, BROWSER USE & APIS)
# ==============================================================

ESTA É UMA REGRA PERMANENTE DO PROJETO TAMBLI.

Toda IA, desenvolvedor ou agente deve seguir rigorosamente as regras abaixo
para desenvolvimento de código e orquestração de recursos externos.

## 1. REGRA FUNDAMENTAL DE DESENVOLVIMENTO COM IA
- **Biblioteca / framework / API externa → Context7**
  Nunca invente métodos, parâmetros ou APIs desatualizadas.
  Antes de implementar integrações (Supabase, Next.js, React, Vercel, Stripe, Mercado Pago, etc.):
  1. Identifique a biblioteca e versão instalada no `package.json` ou `pyproject.toml`.
  2. Consulte a documentação atualizada via **Context7** (`npx ctx7 docs <lib> <query>`).
  3. Implemente respeitando a assinatura oficial exata da versão.
  4. Teste a compilação e corrija pontualmente sem reescrever módulos alheios.
- **Navegação e automação de sites externos → Browser Use**
  Utilize quando o site não possui API pública viável e exige interpretação de tela.
- **Banco de Dados, Autenticação e Dados Críticos → Supabase / API Oficial**
  Estoque, pedidos, pagamentos, faturamento e dados fiscais nunca dependem de scraping.

## 2. REGRA DE OURO DA CASCATA DE CUSTO & EFICIÊNCIA
Browser Use não deve ser usado para tudo. O sistema segue uma cascata rigorosa
para manter a plataforma ágil, econômica e resiliente:

```text
TEM API OFICIAL?
      ↓
     SIM ─────────────→ API Oficial (Rest / GraphQL / SDK)
      ↓
     NÃO
      ↓
Dá para obter por busca estruturada?
      ↓
     SIM ─────────────→ Exa / Tavily (Rápido, leve, sem abrir browser)
      ↓
     NÃO
      ↓
Dá para extrair direto da página?
      ↓
     SIM ─────────────→ Firecrawl (Converte URL em Markdown/JSON limpo)
      ↓
     NÃO
      ↓
Precisa navegar, clicar e interpretar UI complexa?
      ↓
     SIM ─────────────→ Browser Use (Agente autônomo com visão)

Processo fixo, previsível e repetitivo?
      ↓
     SIM ─────────────→ Playwright determinístico (Sem gastar tokens de LLM)
```

## 3. ARQUITETURA MODULAR DE SERVIÇOS (`services/`)
Nenhum provedor de IA fica acoplado ao core da aplicação. A pasta `services/` é modular e agnóstica:
- `services/ai/`: orquestração de LLMs (OpenAI, Gemini, Anthropic) e observabilidade (Langfuse);
- `services/browser/`: automação com `browser-use/` e scripts determinísticos `playwright/`;
- `services/search/`: busca estruturada com `tavily/` e `exa/`;
- `services/crawler/`: extração web de alta performance com `firecrawl/`;
- `services/workers/`: filas assíncronas, retries e background jobs.

## 4. OBSERVABILIDADE & RESILIÊNCIA
- Toda requisição em segundo plano de IA deve possuir fallback estruturado;
- Monitoramento de erros via Sentry;
- Observabilidade de custo, latência e tokens via Langfuse.

# ==============================================================
# FIM DAS REGRAS OFICIAIS
# ==============================================================



# ==============================================================
# REGRA OFICIAL 49 — TEMPLATE MESTRE DE E-MAILS TAMBLI (SSOT)
# ==============================================================
# Todo e-mail disparado por qualquer módulo, serviço, integração ou
# automação da Tambli DEVE consumir exclusivamente o Template Mestre
# oficial em `packages/core/src/notifications/masterTemplate.ts`
# (baseado 1:1 no HTML aprovado `tambli-email-v2.html`).
#
# - Proibido criar layouts próprios ou sobrescrever cores/fonte/logo/rodapé.
# - Paleta fixa: #2454E8, #3479FF, #FFFFFF, #F0F1F3, #B8F66A, #CEFB33,
#   #000000, #555555, #666666, #F4F4F4, #FBFBFD, #EBEBED.
# - Fonte fixa: Poppins. Largura: 600px. Rodapé externo: TAMBLI • Comércio LTDA (CNPJ 38.068.360/0001-06).


# ==============================================================
# REGRA OFICIAL 50 — BANCO DE DADOS ENXUTO (ZERO SQL DESNECESSÁRIO)
# ==============================================================
# REGRA PERMANENTE DO BACKEND E SUPABASE:
#
# Tudo o que existe no banco de dados (tabelas, colunas, views,
# funções RPC, triggers, índices e migrations SQL) DEVE ser
# estritamente necessário e ativamente utilizado pelo FLOW, HUB ou SITE.
#
# - PROIBIDO criar tabelas, colunas ou SQLs "por precaução",
#   legados, duplicados ou sem consumidor real no código.
# - Antes de executar qualquer SQL no Supabase, auditar se cada
#   estrutura é realmente usada para o sistema funcionar.
# - Manter o backend leve, rápido, limpo e sem peso morto.


# ==============================================================
# REGRA PERMANENTE — TRAVA DE PUBLICAÇÃO (MARKETPLACE & DEVELOPERS)
# ==============================================================

ESTA REGRA É PERMANENTE ATÉ ORDEM EXPLÍCITA DO PROPRIETÁRIO PARA LIBERAÇÃO.

1. As aplicações abaixo estão **TRAVADAS E ISOLADAS** e **NÃO DEVEM SER PUBLICADAS/DEPLOYADAS EM PRODUÇÃO**:
   - `apps/marketplace` (Portal do Vendedor — porta `5177`)
   - `apps/developers` (Tambli Developers — porta `5178`)

2. O escopo autorizado para publicação em produção (Fase Loja Própria) é exclusivamente:
   - `apps/site` (porta `5173`)
   - `apps/hub` (porta `5174`)
   - `apps/flow` (porta `3000`)

3. Nenhuma IA, agente ou script de deploy pode publicar `apps/marketplace` ou `apps/developers` sem autorização explícita do proprietário. Referência técnica: `release-scope.json`.
