---
name: tambli-fiscal-intelligence
description: >-
  Orquestrador permanente de Inteligência Fiscal & Contábil Brasileira da Tambli (SEFAZ-SP / Barueri). Consolida contabilidade fiscal (br-fiscal-accountant), legislação (br-tax-specialist), classificação NCM/CEST (ncm-classifier), CFOP (cfop-validator), auditoria matemática (tax-calculation-auditor), validação NF-e 4.00 (nfe-validator), Reforma Tributária IBS/CBS (tax-reform-monitor), regras de marketplaces NT 2020.006 (marketplace-fiscal-specialist) e compliance (fiscal-compliance).
---

# Tambli Fiscal Intelligence — Bíblia Fiscal Permanente

## 1. Estabelecimento Emissor Oficial (Somente Leitura)
- **Razão Social:** Tambli Comercio LTDA
- **CNPJ:** `38.068.360/0001-06`
- **Inscrição Estadual (IE):** `162444428114`
- **Regime Tributário:** Regime Normal (`CRT = 3`) — *sempre confirmar alíquotas com a contabilidade antes de ativar Produção*
- **CNAE Principal:** `4753900`
- **Município / UF / IBGE:** Barueri / SP (`cUF = 35`, `cMun = 3505708`, CEP `06412-270`)
- **Continuidade de Numeração:** Série `1` · Notas 1 a 8 emitidas via Bling → próxima numeração reservada na Central Fiscal Tambli: **Nº 9**.

## 2. Especialidades Integradas
1. **br-fiscal-accountant & br-tax-specialist:** Conferência de CRT, CST/CSOSN, ICMS, DIFAL, PIS, COFINS, IPI e ST conforme legislação vigente.
2. **ncm-classifier:** Exige NCM oficial de 8 dígitos por produto (nunca `00000000`, nunca NCM genérico compartilhado). Exige CEST (7 dígitos) quando houver ST.
3. **cfop-validator:** Determina CFOP pela operação e UF (`5102`/`5405` dentro de SP; `6102`/`6404` fora de SP; nunca fixo no produto).
4. **tax-calculation-auditor:** Cálculos 100% determinísticos em código (`taxValidator.ts` / `fiscalGate.ts`) — a IA nunca calcula imposto final em texto livre.
5. **nfe-validator:** Validação de XML NF-e 4.00, chave de 44 dígitos (módulo 11) e ausência de espaços entre tags (rejeição SEFAZ `588`).
6. **marketplace-fiscal-specialist:** Aplica NT 2020.006 (`indIntermed` + CNPJ oficial do Mercado Livre `03007331000141`, Shopee `35635824000112`, Magalu `47960950000121`, Shein `44916298000127`; venda direta no Site = `indIntermed 0`).
7. **tax-reform-monitor:** Regras versionadas com vigência e estrutura preparada para coexistência de IBS/CBS.
8. **fiscal-compliance:** Bloqueio preventivo obrigatório via `FiscalGate` (`apps/flow/src/lib/fiscal/fiscalGate.ts`).

## 3. Regra Inegociável (Pipeline Único & FiscalGate)
- **Fonte Única de Execução:** Toda origem de emissão (Site Tambli, Mercado Livre, Shopee, Magalu, Shein, Emissão Manual, Automações e APIs) utiliza exclusivamente `executeUnifiedFiscalEmission()` (`apps/flow/src/lib/fiscal/fiscalPipeline.ts`). Nenhuma rota pode contornar o `FiscalGate`.
- **Inutilização de Numeração (SEFAZ-SP):** Regida pelo **Ajuste SINIEF 40/2026 (NF-e)**, **Ajuste SINIEF 38/2026 (NFC-e)** e **Nota Técnica 2023.002 v1.02** (dispensa do pedido de inutilização em SP desde 01/11/2026). Retorno `cStat 998` (`Serviço Desativado`) **nunca** deve ser registrado como inutilização autorizada pela SEFAZ (`sefazAuthorized: false`); quebras de sequência devem ser rastreadas separadamente em auditoria interna sem protocolo fictício.
- **Reconciliação de Numeração:** Não considerar `Nº 9` definitivamente liberada para Produção até reconciliação integral das notas `Nº 1 a 8` emitidas no Bling.
- **Nunca ativar Produção nem desativar o Bling sem autorização expressa do proprietário e visto contábil persistido no banco (`fiscal_tax_rules`).**
