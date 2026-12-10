---
name: design-taste-frontend
description: >-
  Critérios de bom gosto e acabamento refinado para código frontend (HTML, CSS e React). Evita a estética genérica de 'sistema feito por IA', garantindo alinhamentos perfeitos, proporções elegantes, microestados e atenção aos detalhes sob a identidade Tambli.
---

# Design Taste Frontend — Acabamento e Refinamento de Código

Este skill instrui o agente a produzir interfaces refinadas, com código CSS e React limpo, evitando qualquer sensação de "template genérico de IA".

> **Alinhamento Tambli:** Sempre aplique estes critérios mantendo o Workspace Master e os tokens oficiais da Tambli intactos.

---

## 1. Eliminação de Vícios de "Design de IA"
- ❌ **Evitar:** Gradientes caóticos em todo lugar, sombras borradas cinzas gigantes e bordas duras de `1px solid black`.
- ❌ **Evitar:** Cores saturadas aleatórias (roxo com verde-limão).
- ✔ **Aplicar:** Cores com propósito funcional (Azul `#1D5EFF` para ação/foco, Verde suave para status ativo, Cinzas frios `#64748B` / `#0F172A` para tipografia).
- ✔ **Aplicar:** Bordas semi-translúcidas elegantes (`rgba(226, 232, 240, 0.8)`).
- ✔ **Aplicar:** Alinhamentos óticos precisos (ícones centralizados verticalmente em relação a rótulos de texto).

---

## 2. Microestados de Componentes
Todo elemento interativo deve ter comportamento táctil suave:
- **Hover:** Transições rápidas e orgânicas (`transition: all 160ms cubic-bezier(0.16, 1, 0.3, 1)`), sutil elevação ou clareamento.
- **Active / Pressed:** `transform: translateY(1px) scale(0.98)` para sensação física de clique.
- **Focus:** Anéis de foco acessíveis e harmônicos (`outline: 2px solid rgba(29, 94, 255, 0.4); outline-offset: 2px;`).
