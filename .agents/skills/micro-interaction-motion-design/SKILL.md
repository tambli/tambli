---
name: micro-interaction-motion-design
description: >-
  Padrões de microinterações, transições e animações sutis de interface para o Workspace Tambli. Garante movimentos com física natural, alta performance (GPU-accelerated com transform e opacity), sem lentidão e sem excessos caricatos.
---

# Micro-Interaction Motion Design — Movimento e Feedback Físico

Este skill orienta a criação de microinterações vivas e fluidas no frontend da Tambli, transformando interações estáticas em experiências táteis de nível mundial.

> **Regra Tambli:** Movimento deve comunicar estado e guiar a atenção, nunca ser decorativo ou causar atrasos operacionais.

---

## 1. Princípios de Movimento
- **Durações Curtas e Ágeis:**
  - Microinterações rápidas (hover, clique, toggle): **120ms – 180ms**.
  - Entradas e aberturas de modais/drawers: **200ms – 280ms**.
  - Evite durações acima de 300ms em fluxos operacionais de trabalho diário.
- **Curvas de Aceleração Humanas:**
  - Prefira curvas bezier inspiradas em interfaces modernas:
    `cubic-bezier(0.16, 1, 0.3, 1)` (out-expo suave) ou `cubic-bezier(0.4, 0, 0.2, 1)`.
  - Nunca use `linear` para transições de elementos da interface.

---

## 2. Propriedades Aceleradas por Hardware (60 FPS)
- Anime **somente** propriedades que não geram reflow/layout recalculations:
  - `transform` (`translateX`, `translateY`, `scale`)
  - `opacity`
- Evite animar `width`, `height`, `margin` ou `top/left` diretamente durante o uso diário.
