---
name: tambli-workspace-design-system
description: >-
  Padronização visual mestre, auditoria de design, alinhamento de layout, tokens e regras visuais do Workspace Tambli para todas as 16 frentes operacionais. Use este skill para organizar, ajustar, padronizar e polir o design completo das frentes, telas, cards, navegações, docked tools e fluxos imersivos de acordo com as Regras Oficiais 45 e 46 do projeto.
---

# Tambli Workspace Design System — Skill Oficial

Este skill define o padrão de execução para organizar, auditar, ajustar e implementar o design completo das 16 frentes do Workspace Tambli.

---

## 1. Princípios Imutáveis do Design System (Regras Oficiais 45 e 46)

### A. Zero Sombras em Cards (Flat & Clean)
- **Proibido:** `box-shadow` pesado ou difuso atrás dos cards principais (`.pt-card-blue-hero`, `.pt-card-occupancy`, `.pt-white-card`, etc.).
- **Padrão Oficial:** Superfícies limpas com `box-shadow: none;` e borda nítida e sutil: `border: 1px solid rgba(226, 232, 240, 0.8)`. No card azul hero: `border: none;`.

### B. Proporção e Espaçamentos Generosos
- **Espaçamento padrão entre cards e colunas:** `--workspace-gap: 28px;` (`gap: 28px;`).
- **Largura máxima do container principal:** `max-width: 1580px; margin: 0 auto;`.
- **Raio de borda dos cards:** `border-radius: 24px` a `26px`.
- **Padding interno dos cards:** mínimo de `26px 28px` a `32px 36px`.

### C. Workspace Utility Dock (5 Ferramentas Universais)
A cápsula flutuante lateral pertence ao Workspace Master e nunca muda de ícones ou ordem entre as frentes:
1. 🔍 **Buscar** (`Search`): Busca contextual da frente ativa.
2. ↗ **Compartilhar** (`Share2`): Compartilha o canal público ativo (link da agenda, cobrança Pix, proposta, vitrine).
3. ⚡ **Central de Atividade** (`Zap`): Feed de eventos operacionais em tempo real da frente.
4. ☆ **Atalhos Rápidos** (`Star`): Ações frequentes do negócio.
5. 🛡 **Workspace & Segurança** (`Shield`): Controles de segurança, RLS, tenant e conta.

### D. Full-Screen Immersive Flow (7 Etapas Claras)
Fluxos de ação (como Novo Agendamento, Criar Cobrança ou Criar Proposta) utilizam o modelo de tela cheia limpo e progressivo:
1. **Identificação do sujeito** (ex: *Quem você vai atender?*)
2. **Seleção de item/serviço** (ex: *O que ela vai fazer?*)
3. **Atribuição/responsável** (ex: *Com quem será o atendimento?*)
4. **Data e horário / momento** (ex: *Quando será o atendimento?*)
5. **Forma de cobrança / financeiro** (ex: *Como deseja cobrar?*)
6. **Revisão final** (ex: *Está tudo certo?*)
7. **Sucesso com celebração** (ex: *Agendamento confirmado!* com WhatsApp, retorno à agenda e novo ciclo)

### E. Task-First & Progressive Disclosure (Regra Oficial 47)
- **Lema Oficial:** *"Simples para começar. Pronto para crescer."*
- **Menos Telas, Menos Texto:** Não criar páginas apenas porque existe uma tabela. Títulos curtos, humanos e orientados à decisão (*"Com quem?"*, *"Quando fica melhor?"*, *"Quanto quer receber?"*).
- **Progressive Disclosure:** 1 profissional vê uma tela extremamente simples e focada. Equipes e unidades revelam recursos avançados sem forçar o pequeno a operar uma tela de multinacional.
- **Ação > Cadastro:** Em vez de fluxos burocráticos de formulário, a interface sempre começa pela ação que gera valor imediato (+ Novo agendamento, Criar cobrança Pix, Criar proposta).

### F. Botão Primário Oficial do Workspace (`.pt-next-btn-start`)
- **Padrão Imutável:** Todas as ações principais das frentes e fluxos utilizam a mesma anatomia visual:
  - Fundo: `--tambli-primary: #1D5EFF;`
  - Texto: `#FFFFFF; font-weight: 800; font-size: 0.90rem` a `0.95rem;`
  - Borda: `border: none; border-radius: 12px;`
  - Ícone de ação: alinhado à esquerda (`size={15} fill="#fff"`)
  - Sombra sutil: `box-shadow: 0 4px 14px rgba(29, 94, 255, 0.3);`
  - Hover: `background: #154cdb; transform: translateY(-1px);`
- **Regra:** Nunca criar botões secundários improvisados com pílulas redondas aleatórias para ações principais do sistema. Reutilizar sempre a classe mestre `.pt-next-btn-start`.

### G. Responsividade Mestre — Mobile-First by Design (Regra Oficial 48)
O cliente opera pelo navegador (sem aplicativo nativo); a interface web deve entregar a melhor experiência Task-Oriented UX móvel da vida dele:
- **Desktop (1440px+):** Mostra contexto simultâneo (`Resumo + operação principal + informações contextuais`).
- **Tablet (768px–1024px):** Reorganiza contexto (`3 colunas → 2 colunas`, informações secundárias recolhem, preservando a ação principal).
- **Mobile (360px–430px):** Prioriza ação em **1 coluna** (`O que está acontecendo? O que preciso fazer? Qual é a próxima ação?`).
- **Fórmula Oficial de Adaptação:**
  > **Desktop mostra contexto · Tablet reorganiza contexto · Mobile prioriza ação.**
- **Regra de Ouro:**
  > **“Menos espaço = mais prioridade, não mais aperto.”**

---

## 2. Checklist de Auditoria e Ajuste Visual

Ao aplicar este skill em qualquer frente Tambli:

1. [ ] **Verificar a Topbar:** Seletor de frentes funcional e pills de navegação secundária específicas da frente ativa.
2. [ ] **Verificar o Utility Dock:** 5 botões universais (Buscar, Compartilhar, Atividade, Atalhos, Workspace) sem ícones de produtos individuais.
3. [ ] **Verificar Cards:** `box-shadow: none;`, `border-radius: 26px;`, padding interno generoso (`26px 28px`) e `gap: 28px;`.
4. [ ] **Verificar Botões de Ação:** Utilizar o padrão oficial `.pt-next-btn-start` com raio de `12px` e `font-weight: 800`.
5. [ ] **Verificar Tipografia:** Fonte nativa sans-serif refinada, pesos 800/700 para títulos e cinza `#64748B` para descrições.
6. [ ] **Verificar Princípio Task-First (Regra 47):** A tela inicial da frente entrega em menos de 3 segundos o que o usuário veio fazer?
7. [ ] **Verificar Responsividade (Regra 48):** Validado em Mobile (390px/360px), Tablet (768px) e Desktop (1440px+) sem scroll horizontal acidental e com ação prioritária evidente.
8. [ ] **Verificar Validação:** Executar `npm run build` em `apps/platform` para garantir zero erros de TypeScript e compilação do Vite.
