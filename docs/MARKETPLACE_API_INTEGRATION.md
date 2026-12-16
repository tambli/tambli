# Integração externa do Marketplace

## Endpoints

Base: `/api/marketplace/v1`

- `GET /health` — verifica disponibilidade da API.
- `GET /openapi` — contrato OpenAPI da integração.
- `GET /orders/{orderId}/fiscal-document` — consulta NF-e/DC-e do pedido.
- `POST /orders/{orderId}/fiscal-document` — registra ou atualiza o documento fiscal.

As rotas de integração exigem o header privado:

```http
x-marketplace-api-key: MARKETPLACE_INTEGRATION_API_KEY
```

## Registro fiscal

```json
{
  "seller_id": "seller-123",
  "document_type": "nfe",
  "status": "issued",
  "key": "35261200000000000000550010000104521000000000",
  "number": "10452",
  "series": "1",
  "xml_url": "https://erp.exemplo.com/nfe.xml",
  "danfe_url": "https://erp.exemplo.com/danfe.pdf"
}
```

Para vendedor pessoa física ou não contribuinte, use `document_type: "dce"`. Para empresa contribuinte, use `document_type: "nfe"`.

## Ativação

1. Aplicar as migrations em `supabase/migrations`.
2. Definir `MARKETPLACE_INTEGRATION_API_KEY` no ambiente do servidor.
3. Definir as credenciais OAuth do Mercado Livre.
4. Publicar o FLOW em HTTPS.
5. Configurar o webhook oficial do Mercado Livre para `/api/webhooks/mercadolivre`.
6. Configurar o emissor fiscal/ERP de cada vendedor.
7. Testar primeiro com um pedido de homologação.

Não colocar `SUPABASE_SERVICE_ROLE_KEY`, tokens OAuth ou a chave de integração no frontend.

## Pendências para produção

- Criar chaves individuais por vendedor, em vez de uma chave global.
- Registrar tentativas de entrega para ERPs externos com retry e assinatura HMAC.
- Validar emissão real no provedor fiscal e no Mercado Livre em homologação.
- Configurar domínio HTTPS e observabilidade.
