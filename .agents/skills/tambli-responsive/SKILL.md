---
name: tambli-responsive
description: >-
  Garante responsividade Mobile-First de alta performance para o Workspace Tambli em navegadores móveis e desktops, sem necessidade de app nativo. Use esta skill para projetar, adaptar e testar layouts para mobile (360px, 390px), tablet (768px), notebook (1024-1366px) e desktop (1440px+), seguindo a Regra Oficial 48.
---

# Tambli Responsive — Mobile-First & Responsive by Design

Este skill estabelece o padrão arquitetural de responsividade para todo o **Tambli Workspace**. O cliente acessa o sistema pelo **navegador do celular**, dispensando aplicativo de loja. Portanto, a experiência móvel no browser deve ser a melhor e mais fluida possível.

---

## 1. Princípio Máximo de Responsividade (Regra Oficial 48)

> **“Menos espaço = mais prioridade, não mais aperto.”**

Responsividade **não é espremer o desktop no celular**. É reorganizar a mesma experiência e mostrar primeiro o essencial.

```
Desktop   ──>  Mostra contexto simultâneo (resumo + operação + dados)
Tablet    ──>  Reorganiza contexto (3 colunas viram 2 colunas; secundários recolhem)
Mobile    ──>  Prioriza ação (1 coluna fluida, essencial evidente, toque confortável)
```

---

## 2. Adaptação por Dispositivo

### Desktop (1440px+)
- Ampla visibilidade lateral com `max-width: 1580px; margin: 0 auto;`.
- Múltiplas colunas com espaçamento generoso (`gap: 28px;`).
- Permite ver o dia inteiro, equipe e métricas simultaneamente.

### Tablet / Notebook (768px – 1200px)
- Grids de 3 ou 4 colunas reorganizam-se para 2 colunas ou 1 coluna ampla.
- Informações contextuais secundárias dobram para baixo ou tornam-se expansíveis.
- A ação principal nunca é deslocada para longe do foco visual.

### Mobile (360px – 430px)
- **Regra de Ouro:** Layout 100% em **1 coluna vertical**.
- **O que precisa responder primeiro na primeira dobra:**
  1. *O que está acontecendo agora?*
  2. *O que eu preciso fazer imediatamente?*
  3. *Qual é o próximo passo?*
- **Prioridade de conteúdo:**
  `Essencial  ──>  Contextual  ──>  Secundário  ──>  Avançado`

---

## 3. O que é Proibido no Mobile
- ❌ **Texto espremido** ou fontes minúsculas para "caber na tela".
- ❌ **Scroll horizontal involuntário** na página inteira (`overflow-x` descontrolado).
- ❌ **Tabelas desktop comprimidas** (transforme a apresentação em cards individuais verticais).
- ❌ **Botões minúsculos**: qualquer elemento clicável deve ter no mínimo **44px de área de toque**.
- ❌ **Cards gigantescos** com excesso de padding vazio (ajustar padding para `18px 16px` em celulares).
- ❌ **Setas minúsculas de navegação** (use rolagem natural por swipe com touch: `-webkit-overflow-scrolling: touch;`).

---

## 4. Padrões de Componentes no Mobile

### Botões de Ação
- Botões primários (`.pt-next-btn-start`) assumem largura total (`width: 100%`) no mobile para facilitar o toque com o polegar.
- Em fluxos operacionais longos, botões fixos na base (sticky bottom) são permitidos.

### Filtros e Listas
- Filtros por pílula (`.pt-prof-filter-row`) devem ter rolagem horizontal nativa suave:
  ```css
  overflow-x: auto;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
  ```

### Full-Screen Flows no Celular
- O fluxo imersivo torna-se verdadeiramente tela cheia no mobile, ocupando `100vw` e `100dvh`, apresentando uma decisão confortável por vez.

---

## 5. Breakpoints Obrigatórios de Validação

Toda tela, ajuste ou componente só é considerado concluído após validação nestes formatos:
1. `Desktop Ultra/Wide`: **1440px+**
2. `Notebook padrão`: **1024px – 1366px**
3. `Tablet`: **768px**
4. `Mobile padrão (iPhone/Galaxy)`: **390px**
5. `Mobile pequeno`: **360px**
