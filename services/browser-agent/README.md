# Tambli Browser Agent — Microserviço de Inteligência & Pesquisa

Microserviço em Python 3.11+ utilizando [Browser Use](https://browser-use.com/) e FastAPI para alimentar o **Tambli Compras / Compass**.

---

## 🎯 Arquitetura no Monorepo Tambli

```text
TAMBLI
│
├── Marketplace (apps/marketplace)
├── Loja (apps/platform - loja)
├── Perto / Ficali (apps/ficali)
├── Empresas (apps/platform - empresas)
├── Compras / Compass (apps/platform - compras)
│
└── Automação IA
    └── services/browser-agent (FastAPI + Browser Use)
         ↓
    Google Shopping
    Mercado Livre
    Magazine Luiza
    Amazon Brasil
    Distribuidores B2B
```

---

## 🛡️ Guardrails e Regras de Segurança

O agente opera sob restrições rígidas programadas em prompt e código:
1. **Não comprar:** O agente nunca clica em "Finalizar Compra", "Pagar" ou submete pagamentos.
2. **Não fazer login:** O agente nunca insere credenciais, e-mails ou senhas em sites de terceiros.
3. **Não fornecer dados pessoais:** Bloqueio contra inserção de CPF, cartões ou endereços.
4. **Isolamento de Domínio:** O Browser Use é estritamente uma ferramenta de pesquisa externa. Estoque, faturamento, pedidos e dados fiscais permanecem exclusivamente sob APIs oficiais do ecossistema Tambli.

---

## 🚀 Como Iniciar com UV (Recomendado)

O projeto é compatível com o gerenciador ultra-rápido `uv`:

```bash
# 1. Navegue até o diretório do serviço
cd services/browser-agent

# 2. Crie e ative o ambiente virtual
uv venv
source .venv/bin/activate  # No Windows: .venv\Scripts\activate

# 3. Instale as dependências
uv pip install -e .

# 4. Instale os navegadores do Playwright (se for rodar navegador local completo)
uv run playwright install

# 5. Inicie o servidor em modo de desenvolvimento
uv run uvicorn main:app --reload --port 8000
```

---

## ⚙️ Variáveis de Ambiente (`.env`)

```ini
PORT=8000
HOST=0.0.0.0
HEADLESS=true

# Chaves de IA
OPENAI_API_KEY=sua-chave-openai-aqui
# ou GEMINI_API_KEY=sua-chave-gemini-aqui

# Supabase Tambli
SUPABASE_URL=https://ykgprfzfnffooqmfbeox.supabase.co
SUPABASE_ANON_KEY=sua-chave-anonima
SUPABASE_SERVICE_ROLE_KEY=sua-chave-service-role
```

---

## 📡 Endpoints da API

### `POST /api/agents/research-product`
Realiza a varredura nos e-commerces e calcula a viabilidade econômica do produto.

**Payload:**
```json
{
  "product_name": "Furadeira Bosch GSB 450",
  "cost_price": 178.00,
  "tax_rate_percent": 6.0,
  "platform_fee_percent": 16.0
}
```

**Retorno:**
```json
{
  "job_id": "8b9e6f31-5c8e-4a6f-9988-123456789abc",
  "status": "completed",
  "product_name": "Furadeira Bosch GSB 450",
  "data": {
    "product_name": "Furadeira Bosch GSB 450",
    "cost_price": 178.00,
    "market_min_price": 275.00,
    "market_avg_price": 295.00,
    "market_max_price": 319.90,
    "estimated_taxes": 17.70,
    "estimated_fees": 47.20,
    "estimated_profit": 52.10,
    "margin_percentage": 17.7,
    "recommendation": "COMPENSA_COMPRAR",
    "recommendation_label": "✓ COMPENSA COMPRAR",
    "quotes": [
      {
        "store_name": "Mercado Livre",
        "product_title": "Furadeira de Impacto Bosch GSB 450 RE 450W 127V",
        "price": 289.00,
        "availability": "Em estoque",
        "product_url": "https://mercadolivre.com.br/bosch-gsb-450",
        "condition": "Novo"
      },
      {
        "store_name": "Magazine Luiza",
        "product_title": "Furadeira de Impacto Bosch GSB 450 1/2 Pol. 450W",
        "price": 319.90,
        "availability": "Em estoque",
        "product_url": "https://magazineluiza.com.br/bosch-gsb-450",
        "condition": "Novo"
      }
    ],
    "insights": [
      "Média de mercado apurada em R$ 295,00 a partir de 4 ofertas.",
      "Menor preço encontrado: R$ 275,00. Maior preço: R$ 319,90."
    ]
  }
}
```
