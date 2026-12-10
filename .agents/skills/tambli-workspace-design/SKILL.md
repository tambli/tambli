---
name: tambli-workspace-design
description: >-
  Protege e aplica o layout mestre aprovado do Workspace Tambli nas 16 frentes operacionais. Use esta skill para implementar headers, Product Switcher, Utility Dock com 5 ferramentas fixas, grids, cards flat sem sombras, azul oficial #1D5EFF, tipografia, inputs e botões primários .pt-next-btn-start, conforme as Regras 45 e 46.
---

# Tambli Workspace Design — Workspace Master & Design Tokens

Este skill protege e aplica o padrão visual mestre do **Workspace Tambli**. O layout construído no Workspace é a estrutura visual, comportamento, proporções e experiência global de **todas as 16 frentes**, e não apenas de uma frente isolada.

---

## 1. Princípio de Unidade Visual (Regras Oficiais 45 e 46)

> **O Workspace é a casa. Cada frente é uma experiência especializada dentro dessa casa.**

NÃO crie um design diferente para cada frente. Reutilize a mesma carcaça e design tokens:
- **Agenda** deve parecer Agenda.
- **Link** deve parecer Link.
- **Orçamentos** deve parecer Orçamentos.
- **Loja** deve parecer Loja.
- **Mas todos devem parecer Tambli.**

---

## 2. O que é Global e Imutável

### A. Elementos do Workspace Shell
- **Header superior:** navegação contextual, avatar, seletor de tenant/perfil.
- **Product Switcher:** alternador entre as 16 frentes do ecossistema Tambli.
- **Utility Dock (Cápsula Flutuante Lateral):** barra fixa com 5 ferramentas universais:
  1. 🔍 **Buscar** (`Search`): Busca contextual da frente.
  2. ↗ **Compartilhar** (`Share2`): Compartilha o canal público ativo (link de agendamento, link Pix, proposta comercial, vitrine).
  3. ⚡ **Central de Atividade** (`Zap`): Feed de eventos em tempo real da frente ativa.
  4. ☆ **Atalhos Rápidos** (`Star`): Ações frequentes do negócio.
  5. 🛡 **Workspace & Segurança** (`Shield`): Controles de segurança, criptografia, IDMS e tenant.

*Regra do Dock: O ícone nunca muda · a função nunca muda · apenas o conteúdo interno entende qual frente está ativa.*

### B. Tokens Visuais Oficiais
```css
/* Layout & Grid */
--workspace-content-width: 1580px;
--workspace-gap: 28px;
--workspace-radius: 26px;

/* Cores Oficiais */
--tambli-primary: #1D5EFF;
--tambli-primary-hover: #154cdb;
--tambli-text-primary: #0F172A;
--tambli-text-secondary: #64748B;
--tambli-border-light: rgba(226, 232, 240, 0.8);
--tambli-bg-page: #F8FAFC;
--tambli-surface-white: #FFFFFF;
```

### C. Zero Sombras em Cards (Flat & Clean)
- **Proibido:** Sombras pesadas ou difusas sob os cards (`box-shadow: none;` é a regra).
- **Cards brancos:** fundo `#FFFFFF`, borda `1px solid rgba(226, 232, 240, 0.8)`, raio de `26px`, padding generoso de `26px 28px`.
- **Card Hero Azul:** fundo `#1D5EFF`, cor `#FFFFFF`, sem borda (`border: none;`), raio de `26px`, padding `32px 36px`.

### D. Botão Primário Oficial do Workspace
Todas as frentes utilizam o botão primário padrão `.pt-next-btn-start`:
```html
<button type="button" class="pt-next-btn-start">
  <svg class="lucide lucide-play" ... fill="#fff"><path .../></svg>
  <span>Ação principal</span>
</button>
```
```css
.pt-next-btn-start {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  background: #1D5EFF;
  color: #fff;
  border: none;
  border-radius: 12px;
  font-size: 0.95rem;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 4px 14px rgba(29, 94, 255, 0.3);
  transition: all 180ms ease;
}
.pt-next-btn-start:hover {
  background: #154cdb;
  transform: translateY(-1px);
}
```
*Proibido criar botões primários em pílula (`border-radius: 9999px`) ou com gradientes aleatórios.*

---

## 3. O que Cada Frente Pode Especializar
- Títulos e subtítulos contextuais.
- Indicadores e métricas próprias da operação.
- Lista ou quadro principal (ex: grade horária na Agenda; fila de pedidos em Pedidos; catálogo na Loja).
- Componentes especializados específicos de cada nicho de negócio.
