---
name: context7
description: Consulta a documentação oficial atualizada e com versão exata de qualquer biblioteca, framework ou API externa (Supabase, Next.js, React, Vercel, Tailwind, Stripe, Mercado Pago, etc.) usando Context7 antes de escrever ou alterar código.
---

# Context7 — Documentação Atualizada para Desenvolvimento IA

Este skill integra o **Context7** (Upstash) ao ambiente de desenvolvimento do Antigravity. Ele garante que qualquer código dependente de bibliotecas externas, SDKs ou APIs seja baseado na **documentação real e específica da versão instalada no projeto**, evitando alucinações de métodos, propriedades inexistentes ou APIs depreciadas.

---

## 📌 Quando Ativar Este Skill

Ative este skill sempre que:
1. For implementar uma nova integração com API externa (ex: Supabase, Mercado Pago, Stripe, Pagar.me, Brevo, Resend, Vercel);
2. For utilizar ou atualizar frameworks (Next.js, Vite, React Router, TailwindCSS, etc.);
3. For trabalhar com bibliotecas de componentes ou utilitários (Lucide, Framer Motion, TanStack Query/Table, Zod);
4. Encontrar um erro de compilação TS2339 / TS2322 indicando propriedade inexistente ou tipos incompatíveis.

---

## 🛠️ Comandos do Context7 CLI

Você pode consultar o Context7 diretamente pelo terminal utilizando `npx -y ctx7`:

### 1. Descobrir o ID de uma biblioteca
```bash
npx -y ctx7 library <nome-da-lib>
# Exemplo:
npx -y ctx7 library supabase
npx -y ctx7 library nextjs
```

### 2. Consultar documentação específica
```bash
npx -y ctx7 docs <library-id> "<pergunta ou funcionalidade>"
# Exemplos:
npx -y ctx7 docs /supabase/supabase-js "createClient auth onAuthStateChange"
npx -y ctx7 docs /facebook/react "useActionState Server Actions"
npx -y ctx7 docs /upstash/context7 "setup cli"
```

---

## 📋 Regra de Execução Obrigatória

Antes de escrever integração externa ou código dependente de biblioteca:
1. **Identifique** a tecnologia e a versão instalada no `package.json` ou `pyproject.toml`;
2. **Consulte** o Context7 (`npx -y ctx7 docs <lib> <termo>`);
3. **Implemente** usando estritamente a documentação atual e os tipos oficiais;
4. **Teste** com `npm run build` ou `tsc -b`;
5. **Corrija** somente erros relacionados à implementação sem refatorar código alheio.

---

## ⚙️ Configuração do Servidor MCP (Opcional)

Se preferir utilizar via protocolo MCP no Antigravity:
Adicione ao arquivo `.agents/mcp_config.json`:
```json
{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "ctx7", "setup", "--mcp", "--stdio"]
    }
  }
}
```
