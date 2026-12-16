import { NextResponse } from 'next/server'

export const dynamic = 'force-static'

export async function GET() {
  return NextResponse.json({
    openapi: '3.0.3',
    info: {
      title: 'Tambli Marketplace API',
      version: '1.0.0',
      description: 'API para integradores receberem pedidos, documentos fiscais e eventos do vendedor.'
    },
    servers: [{ url: '/api/marketplace/v1' }],
    security: [{ marketplaceApiKey: [] }],
    components: {
      securitySchemes: {
        marketplaceApiKey: { type: 'apiKey', in: 'header', name: 'x-marketplace-api-key' }
      }
    },
    paths: {
      '/health': { get: { security: [], responses: { '200': { description: 'API disponível' } } } },
      '/orders/{orderId}/fiscal-document': {
        get: { parameters: [{ name: 'orderId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Documento fiscal' } } },
        post: {
          parameters: [{ name: 'orderId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/FiscalDocument' } } } },
          responses: { '200': { description: 'Documento salvo' }, '400': { description: 'Payload inválido' } }
        }
      }
    },
    schemas: {
      FiscalDocument: {
        type: 'object', required: ['seller_id', 'document_type', 'status'],
        properties: {
          seller_id: { type: 'string' },
          document_type: { type: 'string', enum: ['nfe', 'dce'] },
          status: { type: 'string', enum: ['pending', 'issued', 'cancelled'] },
          key: { type: 'string' }, number: { type: 'string' }, series: { type: 'string' },
          xml_url: { type: 'string', format: 'uri' }, danfe_url: { type: 'string', format: 'uri' },
          issued_at: { type: 'string', format: 'date-time' }
        }
      }
    }
  })
}

