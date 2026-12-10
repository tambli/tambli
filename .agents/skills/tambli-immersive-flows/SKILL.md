---
name: tambli-immersive-flows
description: >-
  Guia a criação de fluxos imersivos em tela cheia (Full-Screen Immersive Flows) para tarefas cruciais no Workspace Tambli (ex: Novo agendamento, Criar cobrança, Criar orçamento). Use esta skill ao desenhar modais de ação, etapas decisórias sequenciais sem 'Passo 1 de 6' e microinterações focadas.
---

# Tambli Immersive Flows — Experiências Guiadas de Ação

Este skill padroniza os fluxos de criação e decisão de alta relevância no **Tambli Workspace**. Quando uma ação exige múltiplos dados ou decisões (ex: agendar um serviço, gerar uma cobrança Pix/cartão, criar um orçamento), **não use formulários convencionais extensos nem wizards mecânicos**. Use o padrão **Full-Screen Immersive Flow**.

---

## 1. O que é o Immersive Flow

Um fluxo imersivo isola a atenção do operador da complexidade ao redor, permitindo que ele conclua uma tarefa com máxima rapidez, confiança e fluidez mental.

### Princípios Cardeais
1. **Uma Decisão Relevante por Vez:** Não bombardeie o usuário com 15 campos de uma só vez. Apresente a decisão central do momento (ex: *Quem é o cliente?* -> *Qual é o serviço?* -> *Qual é o horário?*).
2. **Sem "Passo 1 de 6":**
   - ❌ **Proibido:** "Passo 1 de 6", "Etapa 2/5", barras de progresso que geram ansiedade.
   - O usuário não precisa saber quantos passos restam; ele só precisa tomar a próxima decisão óbvia.
3. **Progressão Contextual:** A etapa seguinte adapta-se dinamicamente às escolhas da etapa anterior.
4. **Preservação de Escolhas:** Ao clicar em voltar, nenhuma informação anterior pode ser perdida ou desmarcada.
5. **Microinterações Sutis:** Transições suaves entre etapas, com foco visual imediato no próximo elemento interativo.

---

## 2. Estrutura Padrão de Tela

```
┌──────────────────────────────────────────────────────────────┐
│  [← Voltar]                                    [✕ Fechar]    │
│                                                              │
│                   Pergunta / Decisão Central                 │
│                 Subtítulo contextual em 1 linha              │
│                                                              │
│            ┌────────────────────────────────────┐            │
│            │    Opções / Cards / Input Direto   │            │
│            │                                    │            │
│            └────────────────────────────────────┘            │
│                                                              │
│                       [ Continuar / Confirmar ]              │
└──────────────────────────────────────────────────────────────┘
```

- **Fundo:** Limpo, focado (`#F8FAFC` ou superfície suave com backdrop escurecido se for overlay).
- **Tipografia:** Título claro, em tom amigável e direto.
- **Botão de avanço:** Padronizado com `.pt-next-btn-start`.

---

## 3. Conclusão do Fluxo
Ao completar a última decisão:
- **Feedback Imediato:** Confirmação visual clara (ícone de sucesso, resumo dos dados gerados).
- **Ações Imediatas:** Possibilidade instantânea de copiar o link, enviar pelo WhatsApp ou imprimir.
- **Retorno Natural:** Retorna o operador suavemente para a visualização principal do Workspace com o novo item já renderizado no topo.
