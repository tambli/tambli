---
name: design-system-guardian
description: >-
  Guardião da coesão visual e do Design System Tambli nos 6 apps. Audita tokens,
  tipografia, grids, estados e responsividade; preserva as identidades aprovadas do
  HUB administrativo e do SITE público; e coordena tambli-workspace-design-system,
  design-taste-frontend e unslop-design sem redesenhar telas sem autorização.
---

# Design System Guardian — Coesão Visual e Identidade Tambli

Skill de governança visual do monorepo Tambli (`/Volumes/ALYSON THIAGO/PROJETOS/APPS/TEKNIX`). Está **subordinada à `flow-master-architect`**: ela define domínio e hierarquia; esta skill garante que a execução visual respeite o sistema, sem redesenhar produto por iniciativa própria.

Use esta skill sempre que a alteração tocar aparência, layout, tokens, componentes visuais, estados de UI, responsividade ou consistência entre telas.

---

## 1. Mandato e Fronteira de Decisão

Esta skill **audita, padroniza e corrige desvios**. Ela **não** decide mudar a identidade visual.

| A skill pode | A skill não pode |
| :--- | :--- |
| Corrigir token errado, espaçamento quebrado, contraste, alinhamento, densidade, estado vazio/skeleton | Trocar a identidade aprovada do SITE (padrão editorial/Apple) ou do HUB |
| Alinhar uma tela nova ao Design System existente | Redesenhar telas existentes por preferência estética |
| Remover sombras, gradientes, badges e ruídos que contrariem as Regras 45/46 | Criar um segundo Design System paralelo ou uma "área nova" com estilo próprio |
| Apontar inconsistência e propor patch mínimo | Alterar `apps/flow` sem autorização explícita |
| Delegar auditoria profunda às skills de design | Declarar "pronto" sem validação em build e viewports |

**Regra de ouro:** primeiro provar que existe desvio do sistema; depois corrigir o desvio, não o gosto.

---

## 2. Dois Design Systems, Nunca Misturados

| Contexto | App | Identidade oficial | Base de tokens |
| :--- | :--- | :--- | :--- |
| Administração da loja | `apps/hub` (`5174`) | Clean, branco, objetivo, profissional; mesma base do FLOW | `apps/hub/src/styles/tokens.css` (`--tk-*`) + `packages/design-system/styles/hub-theme.css` (`--hub-*`) |
| Vitrine pública | `apps/site` (`5173`) | Editorial premium 1:1 padrão Apple: ribbon, header translúcido, hero tiles, mosaico 2x2, PDP com Local Nav, rodapé de 5 colunas | `apps/site/src/styles/global.css` (`--tambli-*`, `--site-accent`) |
| Portal do vendedor | `apps/marketplace` (`5177`) | Workspace operacional do seller | `--mkp-*` (tokens de `mkp-*`, cards flat) |
| Operação de marketplaces | `apps/flow` (`3000`) | Sistema interno existente; **não redesenhar** | Tokens próprios do FLOW |
| Checkout | `apps/play` (`5176`) | Continuação da jornada pública | Base pública |
| Ecossistema dev | `apps/developers` (`5178`) | Consumo de contratos/APIs | Base compartilhada |

**Proibido:** importar componente administrativo do HUB no SITE; aplicar o layout Apple na operação do HUB; levar `--mkp-*` para o SITE; usar estilo "de landing page" em tela operacional.

---

## 3. Tokens e Assinatura Visual (Fatos do Repo)

- **Pacote central:** `packages/design-system/` expõe `index.css`, `tokens/colors.css`, `tokens/typography.css`, `tokens/spacing.css`, `tokens/radius.css`, `tokens/shadows.css`, `styles/globals.css` e `styles/hub-theme.css`.
- **Azul oficial de ação:** `#1D5EFF` (botão primário, links de ação, foco). Não substituir por azul genérico de framework.
- **Verde de assinatura:** `#B5F500` (`--color-brand`), usado como marca/acento, não como cor de ação primária.
- **HUB:** consome o Design System e reexporta em `--tk-*`; `hub-theme.css` define tipografia e escalas em `--hub-*`. Componentes antigos não podem trocar a fonte do sistema.
- **MARKETPLACE:** `--mkp-*` (primary, surface, border, radius, space, tipografia, `--mkp-shadow: none`).
- **SITE:** `--tambli-blue`/`--tambli-*` e `--site-accent`; a identidade pública é padrão definitivo.
- **Cards operacionais:** flat, borda sutil, `box-shadow: none`; raio e padding generosos. Sombra difusa em card operacional é regressão visual.
- **Botão primário do Workspace:** classe mestre `.pt-next-btn-start` (`--tambli-primary: #1D5EFF`, raio 12px, peso alto). Não criar pílulas improvisadas para ação principal.
- **Portas oficiais com `strictPort: true`** (Regra 44): `5173` SITE, `5174` HUB, `5177` MARKETPLACE, `5176` PLAY, `5178` DEVELOPERS, `3000` FLOW. Nenhuma alteração visual justifica mexer em porta.

---

## 4. Regras Oficiais que Esta Skill Faz Cumprir

1. **Regra 45 — Workspace Design System:** mesma casa, experiências especializadas. Header, grid, tipografia, cores, bordas, radius, sombras, cards, botões, inputs, tabelas, estados vazios, skeletons, modais, transições e responsividade são globais. Nunca hardcodar valores visuais por produto.
2. **Regra 46 — Utility Dock:** os 5 botões são universais e imutáveis (Buscar, Compartilhar, Atividade, Atalhos, Workspace & Segurança). Ícone nunca muda; só o conteúdo interno entende a frente ativa.
3. **Regra 47 — Task-First:** títulos humanos e orientados à decisão, progressive disclosure, ação antes de cadastro. Design bonito que esconde a próxima ação é falha.
4. **Regra 48 — Responsividade:** desktop mostra contexto, tablet reorganiza, mobile prioriza ação. Validar `1440+`, `1024–1366`, `768`, `390` e `360`.
5. **Regra 16 — Identidade pública:** a identidade visual do SITE e as páginas nativas (`/conta`, `/pedidos`, `/itens-salvos`, `/sacola`, `/buscar-pedido`, `/login`, `/checkout`) são padrão oficial e não mudam sem ordem explícita.

---

## 5. Coordenação das Skills de Design

Acione a skill certa em vez de improvisar:

| Necessidade | Skill | Uso |
| :--- | :--- | :--- |
| Padrão mestre das 16 frentes, tokens, Utility Dock, cards flat | **`tambli-workspace-design-system`** | Fonte de verdade visual do Workspace |
| Acabamento fino, proporção, tipografia, microdetalhes | **`design-taste-frontend`** | Refinar sem trocar a identidade |
| Remover estética genérica de IA (glow, gradiente roxo, emoji label, badge "Novo ✨") | **`unslop-design`** / **`unslop`** | Auditoria e correção de "cara de IA" |
| Criar/reformular página com direção de arte | **`frontend-design`** | Somente com escopo autorizado |
| Movimento e transições | **`micro-interaction-motion-design`** | Física natural, `transform`/`opacity` |
| Responsividade mobile-first | **`tambli-responsive`** | Matriz de viewports |
| Consistência de UI/UX e catálogo de padrões | **`ui-ux-pro-max`** | Consulta de padrões e acessibilidade |
| Telas do comprador e do vendedor | **`commerce-specialist`** / **`marketplace-specialist`** | Regras de domínio antes do visual |

**Conflito de instruções:** prevalece `flow-master-architect` > regra oficial do projeto (45/46/47/48) > esta skill > skill de estilo. Nunca usar uma skill de redesign para sobrescrever layout aprovado.

---

## 6. Quando Usar

- Nova tela, componente, modal, fluxo imersivo, estado vazio, skeleton ou tabela.
- Tela "parece de outro sistema", com fonte, cor, raio, espaçamento ou sombra divergentes.
- Auditoria visual antes de release.
- Revisão de responsividade e acessibilidade.
- Suspeita de UI genérica de IA (gradientes, glows, badges decorativos, emoji como ícone).
- Consolidação de componentes duplicados (`ProductCard1/2/3`) no Design System.

---

## 7. Fronteiras / O que NÃO Fazer

- **Não redesenhar** HUB, SITE, MARKETPLACE ou FLOW sem autorização explícita e escopo escrito.
- **Não alterar** a identidade do SITE, as páginas nativas protegidas ou o layout mestre do Workspace.
- **Não criar** um design system paralelo, tema local ou paleta "temporária".
- **Não espalhar** valores hardcoded (`#1D5EFF`, `24px`, `border-radius`) quando existe token.
- **Não remover** estados de foco, contraste, `aria-*` ou comportamento de teclado para "ficar mais bonito".
- **Não mexer** em portas, `strictPort` ou variáveis de ambiente para resolver layout.
- **Não alterar** `apps/flow` para acomodar estilo de HUB/SITE.
- **Não declarar** consistência visual sem build e checagem real de viewports.

---

## 8. Checklist de Auditoria Visual (Acionável)

### 8.1 Tokens e superfícies
- [ ] A tela importa a base correta (`packages/design-system/index.css` ou tokens do app) e não duplica paleta.
- [ ] Ação primária usa `#1D5EFF` via token; verde `#B5F500` não virou botão de ação.
- [ ] Cards operacionais estão flat (`box-shadow: none`), com borda, raio e padding do sistema.
- [ ] Nenhuma cor/fonte/espaçamento crítico hardcoded fora de token (verificar com busca no app alterado).
- [ ] `--hub-*`, `--tk-*`, `--mkp-*`, `--tambli-*` permanecem nos seus contextos.

### 8.2 Estrutura e conteúdo
- [ ] Header, navegação, seletor de produto e Utility Dock (quando Workspace) seguem o padrão mestre.
- [ ] Título responde à tarefa ("Com quem?", "Quando fica melhor?"), não a nome de tabela.
- [ ] Existe uma ação principal evidente; ações secundárias não competem visualmente.
- [ ] Estados cobridos: loading/skeleton, vazio, erro, sucesso, desabilitado, permissão negada.
- [ ] Nenhum texto expremedido, botão minúsculo ou overflow horizontal.

### 8.3 Responsividade e acessibilidade
- [ ] Validado em `1440+`, `1024–1366`, `768`, `390` e `360`.
- [ ] No mobile a ação principal está acessível sem scroll horizontal; tabelas viram lista/cards quando necessário.
- [ ] Foco visível, contraste adequado, alvos de toque confortáveis, navegação por teclado.
- [ ] `prefers-reduced-motion` respeitado em animações.

### 8.4 Evidência
- [ ] `pnpm --filter @tambli/hub build` (ou o app alterado) sem erro de TypeScript/Vite.
- [ ] `pnpm --filter @tambli/hub lint` (ou o app alterado) sem novos achados.
- [ ] Prints/descrição objetiva dos viewports testados e das rotas verificadas.
- [ ] Lista de arquivos alterados e justificativa de cada desvio corrigido.

**Comandos úteis de auditoria (executar no app alterado):**
```bash
grep -rn "#1D5EFF\|#B5F500" apps/<app>/src --include=*.css --include=*.tsx | head -40
grep -rn "box-shadow" apps/<app>/src --include=*.css | head -40
grep -rn "localhost:517" apps/<app>/src --include=*.tsx --include=*.ts | head -40
```

---

## 9. Formato de Entrega

Toda intervenção visual deve reportar:
1. **Desvio encontrado** (token/regra violada, arquivo e linha).
2. **Correção mínima aplicada** (sem redesign).
3. **Viewports e rotas validados**.
4. **Build/lint** executados com resultado.
5. **Riscos residuais** e o que não foi tocado por estar fora do escopo.
