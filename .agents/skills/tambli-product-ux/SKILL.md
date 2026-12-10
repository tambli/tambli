---
name: tambli-product-ux
description: >-
  Garante que todas as telas, recursos e fluxos do Workspace Tambli sejam Task-First, orientados ao resultado e com Progressive Disclosure. Use esta skill ao planejar e criar novas telas, fluxos de trabalho, arquitetura de informação, redução de carga cognitiva e eliminação de burocracias de SaaS/ERP tradicional.
---

# Tambli Product UX — Task-First & Progressive Disclosure

Este skill orienta a concepção e implementação de todas as experiências do **Tambli Workspace**. O Workspace existe para simplificar a vida de quem opera um negócio, permitindo que qualquer pessoa comece imediatamente sem treinamento e cresça de forma fluida.

---

## 1. Lema Oficial de Experiência
> **“Simples para começar. Pronto para crescer.”**

O sistema suporta desde o profissional autônomo trabalhando sozinho até operações com múltiplos colaboradores, equipes e unidades. Toda a complexidade necessária deve residir na **arquitetura**, nunca sendo jogada na interface antes de ser exigida.

---

## 2. Princípios Centrais de UX

### A. Task-Oriented UX (Foco na Tarefa)
- O usuário não entra no sistema para navegar em menus ou preencher formulários burocráticos; ele entra para **executar uma tarefa** (atender, cobrar, agendar, aprovar, enviar).
- O centro visual de cada frente deve ser a sua **operação principal**:
  - **Agenda:** O dia de hoje, horários, quem está atendendo e próximo cliente.
  - **Link:** Criar cobrança Pix/cartão e links ativos.
  - **Pedidos:** Fila operacional em andamento.
  - **Orçamentos:** Propostas pendentes de aprovação e envio rápido.

### B. Progressive Disclosure (Complexidade Sob Demanda)
- **1 profissional:** interface limpa, sem seletores de equipe ou filtros desnecessários.
- **3 profissionais:** o sistema revela naturalmente a barra de equipe e filtro de colaborador.
- **Múltiplas unidades/equipes:** módulos avançados tornam-se acessíveis sem desestruturar a visão básica.
- Não mostre um campo, filtro ou configuração se ele não for relevante para o momento atual.

### C. Contextual UX (Resolver no Contexto)
- Evite criar rotas, subpáginas ou telas intermediárias para ações rápidas.
- Ações como alterar status, iniciar atendimento, copiar link ou cancelar devem ser resolvidas diretamente no card ou na linha onde a informação reside.

### D. Baixa Carga Cognitiva & Texto Enxuto
- Não use explicações prolixas para compensar falhas de design.
- Prefira verbos diretos e imperativos:
  - **Agendar** (em vez de *Criar um novo agendamento*)
  - **Cobrar** (em vez de *Realizar cobrança do cliente*)
  - **Compartilhar** (em vez de *Opções de compartilhamento de link público*)
- Mensagens de feedback devem ser imediatas, visuais e discretas.

### E. Anti-SaaS / Anti-ERP Genérico
- Fuja da armadilha de transformar toda tela em um modelo genérico repetitivo ("4 cards numéricos no topo + 1 gráfico de linha + 1 tabela sem alma").
- Cada produto tem seu próprio ritmo e ferramentas operacionais especializadas.

---

## 3. As 4 Perguntas de Validação (Antes de Criar Qualquer Tela)

Antes de escrever qualquer linha de código ou layout, responda obrigatoriamente:
1. **O que o usuário veio fazer nesta tela?** (Qual é a tarefa número 1?)
2. **Qual é o caminho mais curto para concluir essa tarefa?** (Quantos cliques/toques?)
3. **Isso realmente precisa de outra página ou modal separado?** (Pode ser feito no próprio contexto?)
4. **Existe alguma informação secundária que pode permanecer oculta até ser necessária?**

---

## 4. Checklist de Entrega de UX
- [ ] A tela abre mostrando imediatamente a situação atual e a próxima ação necessária.
- [ ] Nenhum formulário longo ou burocrático foi colocado na tela principal.
- [ ] Ações primárias utilizam o botão oficial do Workspace (`.pt-next-btn-start`).
- [ ] Toda ação tem feedback claro e imediato.
