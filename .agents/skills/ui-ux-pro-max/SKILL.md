---
name: ui-ux-pro-max
description: >-
  UI/UX Pro Max design intelligence for web and mobile: searchable local guidelines with styles, color palettes, font pairings, product types, UX guidelines, icons, motion presets, and chart types across major stacks. Use when designing, building, or reviewing UI: pages, components, color schemes, typography, layout, accessibility, animation, or data visualization under Tambli Design System.
slug: ui-ux-pro-max
version: 1.2.0
displayName: ui-ux-pro-max
---

# UI/UX Pro Max — Design Intelligence

> **Diretriz de Soberania Tambli:**
> Toda diretriz, paleta e padrão deste skill é um repertório de inteligência de produto e acabamento. No Workspace Tambli, a identidade visual mestra (azul `#1D5EFF`, cards sem sombras, botão primário `.pt-next-btn-start`, Utility Dock e Task-First UX) permanece como autoridade soberana.

---

## When to Apply

Use this Skill when the task involves **UI structure, visual design decisions, interaction patterns, or user experience quality control**: designing new pages, creating/refactoring UI components, choosing color/typography/spacing/layout systems, reviewing UI for UX/accessibility/consistency, implementing navigation/animation/responsive behavior, or improving perceived quality and usability.

Skip it for pure backend logic, API/database design, non-visual performance work, infrastructure/DevOps, or non-visual scripts — unless the task changes how something **looks, feels, moves, or is interacted with**.

---

## Rule Categories by Priority

Follow priority 1→10 to decide which category to focus on first:

| Priority | Category | Impact | Domain | Key Checks (Must Have) | Anti-Patterns (Avoid) |
|---|---|---|---|---|---|
| **1** | **Accessibility** | CRITICAL | `ux` | Contrast 4.5:1, Alt text, Keyboard nav, Aria-labels | Removing focus rings, Icon-only buttons without labels |
| **2** | **Touch & Interaction** | CRITICAL | `ux` | Min size 44×44px, 8px+ spacing, Loading feedback | Reliance on hover only, Instant state changes (0ms) |
| **3** | **Performance** | HIGH | `ux` | WebP/AVIF, Lazy loading, Reserve space (CLS < 0.1) | Layout thrashing, Cumulative Layout Shift |
| **4** | **Style Selection** | HIGH | `style`, `product` | Match product type, Consistency, SVG icons (no emoji) | Mixing flat & skeuomorphic randomly, Emoji as icons |
| **5** | **Layout & Responsive** | HIGH | `ux` | Mobile-first breakpoints, Viewport meta, No horizontal scroll | Horizontal scroll, Fixed px container widths, Disable zoom |
| **6** | **Typography & Color** | MEDIUM | `typography`, `color` | Base 16px, Line-height 1.5, Semantic color tokens | Text < 12px body, Gray-on-gray, Raw hex in components |
| **7** | **Animation** | MEDIUM | `ux`, `gsap` | Duration 150–300ms, Motion conveys meaning, Spatial continuity | Decorative-only animation, Animating width/height, No reduced-motion |
| **8** | **Forms & Feedback** | MEDIUM | `ux` | Visible labels, Error near field, Helper text, Progressive disclosure | Placeholder-only label, Errors only at top, Overwhelm upfront |
| **9** | **Navigation Patterns** | HIGH | `ux` | Predictable back, Bottom nav ≤5, Deep linking | Overloaded nav, Broken back behavior, No deep links |
| **10** | **Charts & Data** | LOW | `chart` | Legends, Tooltips, Accessible colors | Relying on color alone to convey meaning |

---

## Core Detailed Guidelines

### 1. Touch & Mobile Ergonomics
- Target sizes must be at least 44×44 CSS pixels on touch viewports.
- Spacing between clickable targets must be at least 8px to prevent accidental taps.
- Provide immediate visual feedback on touch/click (`active` state with scale or background shift).
- Critical actions must be easily reachable with one hand (thumb zone).

### 2. Layout & Responsive Principles
- Desktop shows context; Tablet reorganizes; Mobile prioritizes action.
- Layouts must adapt smoothly from 360px up to 1440px+ without horizontal overflow.
- Avoid multi-column table crushing on mobile: transform tabular data into scannable cards or lists.
- Avoid arbitrary fixed pixel widths on layout containers (`width: 100%; max-width: ...` with padding).

### 3. Forms & Progressive Disclosure
- Always prefer visible labels over floating or placeholder-only labels.
- Place inline validation errors immediately next to the offending input, not in a generic banner.
- Group complex steps into manageable progressive decisions (one core decision at a time).
- Never overwhelm the user with 10+ inputs upfront if only 2 are needed to begin.

### 4. Animation & Motion Design
- Durations: micro-interactions 120ms–180ms, view transitions 200ms–280ms.
- Easing: use natural easing like `cubic-bezier(0.16, 1, 0.3, 1)`.
- Performance: animate only `transform` and `opacity` to avoid layout reflows (maintain 60fps).
- Respect `prefers-reduced-motion: reduce`.
