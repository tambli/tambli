---
name: frontend-design
version: "2.0"
tags: [frontend, design, ui, ux, accessibility, responsive, tambli]
description: >-
  Design and implement context-fit frontend interfaces with deliberate art direction, accessible interaction, responsive behavior, complete states, and rendered verification. Use when creating or substantially reworking pages, components, product workspaces, dashboards, marketing sites, editorial surfaces, commerce flows, or justified immersive experiences under Tambli Design System.
license: "MIT AND Apache-2.0"
---

# Frontend Design

> **Diretriz de Soberania Tambli:**
> Este skill atua como cérebro de produto e UX de alto nível. Suas decisões operacionais integram-se diretamente ao Workspace Master da Tambli (azul `#1D5EFF`, zero sombras em cards, botão primário oficial `.pt-next-btn-start` e Task-First UX).

---

Create interfaces that are fit for their users, tasks, content, product category, and technical constraints. "Best" means fitness for context, not adherence to one visual style.

Accessibility, functional correctness, valid implementation examples, and usable responsive behavior are hard gates. Do not approve a visually impressive result that creates keyboard traps, inaccessible controls, unreadable content, broken states, severe responsive defects, or unjustified performance costs.

---

## Operational Decision Rubric

Use these weights to compare viable design choices. They are an operational decision rubric, not a universal mathematical standard, and they never compensate for a hard-gate failure.

| Criterion | Weight |
|---|---:|
| User and task fit | 20% |
| Accessibility | 20% |
| Usability and information architecture | 15% |
| Visual coherence and appropriate distinctiveness | 15% |
| Responsive and adaptive behavior | 10% |
| Performance and resilience | 10% |
| Interaction and state completeness | 5% |
| Maintainability and verification | 5% |

When criteria conflict, protect the primary task and hard gates first. Record any deliberate compromise that remains.

---

## Compact Workflow

1. **Inspect** the existing product, project conventions, design system, components, content, and constraints.
2. **Identify** the target users, primary task, content type, product category, brand constraints, required platforms, and input modes.
3. **Select** one primary design mode. Add at most one secondary influence when it improves fit.
4. **Establish** a one-sentence visual thesis, a compact content or information plan, and an interaction thesis only when meaningful interaction or motion is needed.
5. **Reuse** the project's established design system and components before creating new ones.
6. **Design and implement** the complete state model and the real content hierarchy.
7. **Verify** the rendered result at representative widths (360px, 390px, 768px, 1024px, 1440px+) and with the relevant input methods (touch and mouse).
8. **Report** evidence and unresolved limitations honestly.

Keep planning proportional. A small component change may need a few explicit decisions, not a lengthy design document.

---

## Design Mode Router

Choose the mode from the product's purpose, not from a fashionable aesthetic.

### Product or Workspace (Padrão Tambli)
Use for applications, admin tools, and operational interfaces:
- Prefer utility-first copy and readable information density.
- Define clear workspace, navigation, and contextual regions.
- Keep colors and chrome restrained.
- Use cards only when grouping, containment, or interaction semantics justify them.
- Do not add a landing-page hero by default.

### Commerce or Service
Use for shopping, booking, applications, onboarding, and transactional services:
- Prioritize trust, clarity, and familiar category structure.
- Make discovery, pricing, steps, commitments, and primary actions explicit.
- Prevent errors and provide immediate recovery.
- Minimize distraction during critical flows.

### Immersive or Action Flow
Use when the request and product context justify an expressive, focused experience:
- Establish strong art direction and progressive enhancement.
- Apply animation and transitions selectively (no gratuitous motion).
- Preserve usable mobile, touch, and keyboard fallbacks.

---

## Universal Quality Rules

### Purpose, Hierarchy, and Content
- Make the page purpose and primary action clear.
- Preserve a logical reading order and familiar interaction patterns.
- Write content for the actual product surface; do not put prompt language or design commentary into the UI.
- Give each section or region a distinct job.
- Use progressive disclosure when complexity is necessary.
- Do not fabricate metrics, testimonials, claims, inventory, or user data.
- Make destructive actions reversible when possible and otherwise confirmable and recoverable.

### Visual Coherence and Distinctiveness
- Build one coherent system from typography, spacing, color, imagery, shape, and motion.
- Prefer useful distinctiveness over generic templates or decoration that competes with the task.
- Use visual complexity deliberately and remove elements that add no information, affordance, hierarchy, or atmosphere.
- Use cards only for meaningful grouping, containment, or interaction.
- Keep motion bounded, purposeful, and consistent with the physical feel of the system.
