# Kit 1.0 do Antigravity — Ferramentas Essenciais do Ecossistema Tambli

Este documento define a pilha oficial de ferramentas (**Kit 1.0**) integrada ao **Antigravity** para transformar o fluxo de desenvolvimento de código em um ciclo completo de **implementação, teste, inspeção de erros e validação autônoma**.

---

## 🎯 A Arquitetura do Kit 1.0

```text
                           VOCÊ (Operador / Desenvolvedor)
                                         │
                                         ↓
                                    ANTIGRAVITY
                                         │
     ┌───────────────────────────────────┼───────────────────────────────────┐
     ↓                                   ↓                                   ↓
1. CONTEXT7                         2. GITHUB MCP                       3. SUPABASE
   Documentação oficial                Histórico de commits,               Estrutura de tabelas,
   atualizada com versão exata         PRs, issues e branches              schemas, RLS e queries
     │                                   │                                   │
     └───────────────────────────────────┼───────────────────────────────────┘
                                         │
                                         ↓
                                ┌─────────────────┐
                                │ IMPLEMENTAÇÃO   │
                                └────────┬────────┘
                                         │
     ┌───────────────────────────────────┼───────────────────────────────────┐
     ↓                                   ↓                                   ↓
4. CHROME DEVTOOLS MCP              5. PLAYWRIGHT MCP                   6. SENTRY MCP
   Inspeciona console,                 Testa páginas, cliques,             Rastreia exceções e
   network e tela branca               fluxos e rotas automaticamente      falhas reais em produção
     │                                   │                                   │
     └───────────────────────────────────┼───────────────────────────────────┘
                                         │
                                         ↓
                       ┌───────────────────────────────────┐
                       │ INTELIGÊNCIA EXTERNA & PESQUISA   │
                       └─────────────────┬─────────────────┘
                                         │
                     ┌───────────────────┴───────────────────┐
                     ↓                                       ↓
              7. BROWSER USE                           8. FIRECRAWL
                 Navegador autônomo com IA             Extrai páginas e catálogos
                 (sites sem API / complexos)           como Markdown limpo para LLM
```

---

## 🛠️ As 8 Ferramentas do Kit 1.0

| # | Ferramenta | Papel Principal | Prioridade | Como Usar |
|---|---|---|:---:|---|
| **1** | **Context7** | Documentação atualizada das bibliotecas instaladas (evita alucinação de APIs). | 🔥 **Essencial** | `npx -y ctx7 docs <lib> "<query>"` |
| **2** | **GitHub MCP** | Entender histórico do projeto, commits, diffs e branches sem sair da IDE. | 🔥 **Essencial** | Leitura e inspeção contextual |
| **3** | **Playwright MCP** | Automação determinística para abrir telas, clicar em botões e verificar se a tela carregou. | 🔥 **Essencial** | Testes de rotas `/workspace`, botões e modais |
| **4** | **Chrome DevTools MCP** | Inspecionar console logs, falhas de rede (`Network 500`), erros de runtime e performance. | 🔥 **Essencial** | Investigar tela branca e exceções JS |
| **5** | **Supabase MCP** | Inspecionar estrutura de banco, rodar migrações, checar RLS e validar dados reais. | 🔥 **Essencial** | Consultas SQL e integridade |
| **6** | **Browser Use** | Agente autônomo que navega, pesquisa e executa fluxos em sites externos sem API. | 🔥 **Essencial** | Cotações do Compass e análise de mercado |
| **7** | **Firecrawl** | Converte URLs da internet em Markdown e JSON limpo para processamento de IA. | ⭐ **Muito bom** | Extração de páginas de fornecedores |
| **8** | **Sentry** | Monitora falhas reais em tempo real, fornecendo stack traces completas dos erros. | ⭐ **Muito bom** | Diagnóstico rápido de bugs de produção |

---

## ⚖️ Playwright MCP vs. Browser Use (Quando Usar Cada Um)

| Critério | Playwright MCP | Browser Use |
|---|---|---|
| **Objetivo** | Teste determinístico e previsível. | Navegação autônoma e exploratória. |
| **Exemplo de Comando** | *"Abra `http://localhost:5175/compras`, clique na aba 'Radar' e verifique se o card renderizou."* | *"Acesse o Mercado Livre, pesquise 'Furadeira Bosch GSB 450', identifique as 4 melhores ofertas e extraia os preços."* |
| **Custo de Tokens** | **Zero / Quase nulo** (usa seletores CSS/Playwright). | **Consome tokens de LLM** (usa visão e raciocínio). |
| **Ambiente Típico** | Aplicação interna da Tambli (`localhost:5173`, `5174`, `5175`, `5177`). | Sites de terceiros externos sem API. |

---

## 🔍 Chrome DevTools MCP: O Fim do "A Página Ficou Branca"

Quando ocorre um erro silencioso no frontend (ex: erro de React boundary ou falha de importação):
1. O **Chrome DevTools MCP** conecta na porta de depuração do Chrome;
2. Lê imediatamente os erros do `Console` (ex: `TypeError: Cannot read properties of undefined`);
3. Identifica chamadas de rede falhando na aba `Network` (ex: `POST /api/charges 401 Unauthorized`);
4. A IA recebe o log exato e aplica o patch diretamente no arquivo correto sem adivinhação.

---

## 📁 Arquivo de Configuração Oficial

O arquivo de configuração do Kit 1.0 está salvo em:
👉 [`.agents/mcp_config.json`](file:///Users/alisonthiago/Documents/TEKNIX/.agents/mcp_config.json)

```json
{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "ctx7", "setup", "--mcp", "--stdio"]
    },
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": { "GITHUB_PERSONAL_ACCESS_TOKEN": "${GITHUB_TOKEN}" }
    },
    "playwright": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-playwright"]
    },
    "chrome-devtools": {
      "command": "npx",
      "args": ["-y", "chrome-devtools-mcp"]
    },
    "supabase-postgres": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-postgres",
        "postgresql://postgres.ykgprfzfnffooqmfbeox:SUPABASE_DB_PASSWORD@aws-0-sa-east-1.pooler.supabase.com:6543/postgres"
      ]
    },
    "firecrawl": {
      "command": "npx",
      "args": ["-y", "firecrawl-mcp"],
      "env": { "FIRECRAWL_API_KEY": "${FIRECRAWL_API_KEY}" }
    },
    "sentry": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-sentry"],
      "env": { "SENTRY_AUTH_TOKEN": "${SENTRY_AUTH_TOKEN}" }
    }
  }
}
```

---

## 🔮 Próxima Etapa (Kit 2.0)

Quando o volume de agentes autônomos da Tambli entrar em operação pesada:
- **Langfuse:** Adicionar rastreamento de traces de agentes, cálculo de latência e custo por token.
- **Exa.ai:** Adicionar busca neural avançada para fornecedores no atacado.
