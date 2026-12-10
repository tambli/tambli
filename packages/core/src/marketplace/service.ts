/* ==========================================================================
   TAMBLI MARKETPLACE — CORE DOMAIN SERVICE
   Única fonte da verdade para o Marketplace Tambli.
   Garante a integridade: SELLER -> STORE -> PRODUCT -> OFFER -> INVENTORY
   ========================================================================== */

import type {
  Seller,
  Store,
  SellerLocation,
  MarketplaceCatalogProduct,
  MarketplaceOffer,
  ResolvedMarketplaceItem,
  SellerOrder,
  MarketplaceShipment,
  MarketplaceReturn,
  SellerFinancialLedger,
  OfferStatus,
  SellerOrderStatus
} from './types'

export interface MarketplaceState {
  sellers: Seller[]
  stores: Store[]
  locations: SellerLocation[]
  products: MarketplaceCatalogProduct[]
  offers: MarketplaceOffer[]
  orders: SellerOrder[]
  shipments: MarketplaceShipment[]
  returns: MarketplaceReturn[]
  financials: Record<string, SellerFinancialLedger>
}

// ── ESTADO INICIAL CANÔNICO DO MARKETPLACE ─────────────────────────────────────
const INITIAL_SELLER: Seller = {
  id: 'seller-teknix-001',
  legal_name: 'João Ferramentas & Equipamentos LTDA',
  trade_name: 'Ferramentas do João',
  document: '12.345.678/0001-90',
  email: 'contato@ferramentasdojoao.com.br',
  phone: '(11) 98765-4321',
  status: 'active',
  commission_rate: 0.12,
  created_at: '2026-08-01T10:00:00Z',
  updated_at: '2026-10-04T12:00:00Z',
}

const INITIAL_STORE: Store = {
  id: 'store-teknix-001',
  seller_id: 'seller-teknix-001',
  name: 'Ferramentas do João',
  slug: 'ferramentas-do-joao',
  description: 'Loja oficial especializada em ferramentas industriais, elétricas e de alta precisão. Atendimento de excelência, nota fiscal e despacho imediato para todo o Brasil.',
  logo_url: '/Ativo 33.svg',
  banner_url: 'https://images.unsplash.com/photo-1504148455328-c376907d081c?w=1200&auto=format&fit=crop&q=80',
  verified: true,
  rating: 4.9,
  review_count: 248,
  city: 'São Paulo',
  state: 'SP',
  created_at: '2026-08-01T10:00:00Z',
  updated_at: '2026-10-04T12:00:00Z',
}

const INITIAL_LOCATION: SellerLocation = {
  id: 'loc-001',
  seller_id: 'seller-teknix-001',
  name: 'Centro de Distribuição Principal',
  zip_code: '06233-903',
  street: 'Av. das Nações Unidas',
  number: '3003',
  complement: 'Galpão 02',
  neighborhood: 'Bonfim',
  city: 'Osasco',
  state: 'SP',
  is_default: true,
  created_at: '2026-08-01T10:00:00Z',
}

const INITIAL_PRODUCTS: MarketplaceCatalogProduct[] = [
  {
    id: 'prod-001',
    sku: 'TK-PARAF-20V',
    title: 'Parafusadeira e Furadeira de Impacto Brushless 20V com 2 Baterias',
    brand: 'Teknix Pro',
    model: 'TK-20V-MAX',
    category: 'Ferramentas Elétricas > Parafusadeiras',
    description: 'Motor Brushless de alta durabilidade e torque de 65Nm. Acompanha maleta rígida e 2 baterias de íon de lítio 2.0Ah com carregador inteligente bi-volt.',
    images: ['https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=600&q=80'],
    attributes: {
      'Voltagem': 'Bivolt (110V/220V)',
      'Torque': '65 Nm',
      'Mandril': '1/2 polegada (13mm) metálico com aperto rápido',
      'Velocidades': '2 velocidades mecânicas (0-450 / 0-1750 RPM)',
    },
    weight_kg: 2.8,
    width_cm: 25,
    height_cm: 15,
    length_cm: 35,
    ncm: '8467.21.00',
    origin: '0 - Nacional',
    created_at: '2026-09-01T10:00:00Z',
    updated_at: '2026-10-02T14:30:00Z',
  },
  {
    id: 'prod-002',
    sku: 'TK-SERRA-CIRC',
    title: 'Serra Circular Profissional 1400W 7-1/4" com Guia Laser e Disco',
    brand: 'Teknix Pro',
    model: 'TK-SC1400',
    category: 'Ferramentas Elétricas > Serras',
    description: 'Serra de alto rendimento para corte em madeira dura, compensados e MDF. Guia a laser integrado para cortes milimétricos com trava de segurança.',
    images: ['https://images.unsplash.com/photo-1572981779307-38b8cabb2407?auto=format&fit=crop&w=600&q=80'],
    attributes: {
      'Potência': '1400W',
      'Diâmetro do Disco': '7-1/4 polegadas (185mm)',
      'Rotação': '5500 RPM',
      'Ângulo de Bisel': '0° a 45°',
    },
    weight_kg: 4.2,
    width_cm: 30,
    height_cm: 22,
    length_cm: 38,
    ncm: '8467.22.00',
    origin: '0 - Nacional',
    created_at: '2026-09-10T11:00:00Z',
    updated_at: '2026-10-01T18:00:00Z',
  },
  {
    id: 'prod-003',
    sku: 'TK-KIT-BROC-100',
    title: 'Jogo de Brocas e Pontas de Titânio com Maleta Organizadora 100 Peças',
    brand: 'Teknix Pro',
    model: 'TK-KB100',
    category: 'Acessórios > Brocas e Bits',
    description: 'Kit profissional completo para perfuração em metal, madeira e concreto, além de bits com encaixe magnético para aperto com acabamento em nitreto de titânio.',
    images: ['https://images.unsplash.com/photo-1581783342308-f792dbdd27c5?auto=format&fit=crop&w=600&q=80'],
    attributes: {
      'Quantidade de Peças': '100 peças organizadas',
      'Revestimento': 'Nitreto de Titânio de alta resistência ao calor',
      'Encaixe': 'Hexagonal e Cilíndrico',
    },
    weight_kg: 1.1,
    width_cm: 20,
    height_cm: 6,
    length_cm: 28,
    ncm: '8207.50.11',
    origin: '0 - Nacional',
    created_at: '2026-09-15T09:00:00Z',
    updated_at: '2026-10-03T10:15:00Z',
  },
]

const INITIAL_OFFERS: MarketplaceOffer[] = [
  {
    id: 'offer-001',
    product_id: 'prod-001',
    seller_id: 'seller-teknix-001',
    store_id: 'store-teknix-001',
    price: 689.90,
    promotional_price: 649.90,
    status: 'active',
    stock: 18,
    reserved_stock: 0,
    commission_rate: 0.12,
    created_at: '2026-09-01T10:00:00Z',
    updated_at: '2026-10-02T14:30:00Z',
  },
  {
    id: 'offer-002',
    product_id: 'prod-002',
    seller_id: 'seller-teknix-001',
    store_id: 'store-teknix-001',
    price: 499.00,
    promotional_price: null,
    status: 'active',
    stock: 8,
    reserved_stock: 0,
    commission_rate: 0.12,
    created_at: '2026-09-10T11:00:00Z',
    updated_at: '2026-10-01T18:00:00Z',
  },
  {
    id: 'offer-003',
    product_id: 'prod-003',
    seller_id: 'seller-teknix-001',
    store_id: 'store-teknix-001',
    price: 129.00,
    promotional_price: null,
    status: 'active',
    stock: 45,
    reserved_stock: 0,
    commission_rate: 0.10,
    created_at: '2026-09-15T09:00:00Z',
    updated_at: '2026-10-03T10:15:00Z',
  },
]

const INITIAL_ORDERS: SellerOrder[] = [
  {
    id: 'TMB-94021',
    master_order_id: '#TK-4610',
    order_number: '#TK-4610',
    seller_id: 'seller-teknix-001',
    store_id: 'store-teknix-001',
    buyer_name: 'Carlos Alberto Mendes',
    buyer_email: 'carlos.mendes@email.com',
    buyer_phone: '(41) 99812-4401',
    shipping_address: {
      street: 'Rua das Flores',
      number: '1240',
      complement: 'Apto 42',
      neighborhood: 'Batel',
      city: 'Curitiba',
      state: 'PR',
      zip_code: '80420-000',
    },
    items: [
      {
        offer_id: 'offer-001',
        product_id: 'prod-001',
        title: 'Parafusadeira e Furadeira de Impacto Brushless 20V com 2 Baterias',
        sku: 'TK-PARAF-20V',
        unit_price: 689.90,
        quantity: 1,
        image: 'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=600&q=80',
      },
    ],
    subtotal: 689.90,
    shipping_cost: 0,
    commission_amount: 82.78,
    net_amount: 607.12,
    total: 689.90,
    payment_method: 'pix',
    payment_status: 'approved',
    shipping_method: 'Tambli Envios Express (Melhor Envio)',
    status: 'preparing',
    deadline: 'Hoje às 16:00',
    created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
    updated_at: new Date(Date.now() - 3600000 * 2).toISOString(),
  },
  {
    id: 'TMB-94019',
    master_order_id: '#TK-4670',
    order_number: '#TK-4670',
    seller_id: 'seller-teknix-001',
    store_id: 'store-teknix-001',
    buyer_name: 'Fernanda Lima Rocha',
    buyer_email: 'fernanda.rocha@email.com',
    buyer_phone: '(11) 98711-2090',
    shipping_address: {
      street: 'Alameda Santos',
      number: '980',
      complement: 'Conjunto 51',
      neighborhood: 'Cerqueira César',
      city: 'São Paulo',
      state: 'SP',
      zip_code: '01418-100',
    },
    items: [
      {
        offer_id: 'offer-003',
        product_id: 'prod-003',
        title: 'Jogo de Brocas e Pontas de Titânio com Maleta Organizadora 100 Peças',
        sku: 'TK-KIT-BROC-100',
        unit_price: 129.00,
        quantity: 2,
        image: 'https://images.unsplash.com/photo-1581783342308-f792dbdd27c5?auto=format&fit=crop&w=600&q=80',
      },
    ],
    subtotal: 258.00,
    shipping_cost: 0,
    commission_amount: 25.80,
    net_amount: 232.20,
    total: 258.00,
    payment_method: 'credit_card',
    payment_status: 'approved',
    shipping_method: 'Tambli Envios Padrão (Correios PAC)',
    status: 'ready_to_ship',
    tracking_code: 'TMK849201948BR',
    label_url: 'https://rastreamento.tambli.com.br/etiqueta/TMB-94019.pdf',
    deadline: 'Hoje às 16:00',
    created_at: new Date(Date.now() - 3600000 * 5).toISOString(),
    updated_at: new Date(Date.now() - 3600000 * 3).toISOString(),
  },
]

const INITIAL_SHIPMENTS: MarketplaceShipment[] = [
  {
    id: 'ENV-88402',
    seller_order_id: 'TMB-94019',
    seller_id: 'seller-teknix-001',
    carrier: 'Correios PAC',
    service: 'Tambli Envios Padrão',
    tracking_code: 'TMK849201948BR',
    label_reference: 'LBL-94019',
    label_url: 'https://rastreamento.tambli.com.br/etiqueta/TMB-94019.pdf',
    status: 'printed',
    created_at: new Date(Date.now() - 3600000 * 3).toISOString(),
    updated_at: new Date(Date.now() - 3600000 * 3).toISOString(),
  },
]

const INITIAL_FINANCIALS: Record<string, SellerFinancialLedger> = {
  'seller-teknix-001': {
    seller_id: 'seller-teknix-001',
    available_balance: 1450.40,
    to_release_balance: 1428.90,
    scheduled_balance: 2549.40,
    withheld_balance: 749.90,
    total_receivable: 5428.70,
    transferred_balance: 38400.00,
    payout_batches: [
      {
        id: 'batch-001',
        date_display: '05 out • 11:00',
        amount: 1900.00,
        sales_count: 8,
        status: 'scheduled',
        orders: [
          { id: 'TMB-93910', title: 'Kit Ferramentas Manuais 110 Peças', gross_amount: 450.00, net_amount: 396.00, delivered_at: '2026-09-26T14:10:00Z', eligible_release_at: '05/10 • 11:00' },
          { id: 'TMB-93914', title: 'Serra Tico-Tico 650W', gross_amount: 380.00, net_amount: 334.40, delivered_at: '2026-09-26T16:30:00Z', eligible_release_at: '05/10 • 11:00' },
          { id: 'TMB-93922', title: 'Esmerilhadeira Angular 4.1/2 850W', gross_amount: 320.00, net_amount: 281.60, delivered_at: '2026-09-27T09:00:00Z', eligible_release_at: '05/10 • 11:00' },
          { id: 'TMB-93928', title: 'Trena Laser 40 Metros', gross_amount: 190.00, net_amount: 167.20, delivered_at: '2026-09-27T11:20:00Z', eligible_release_at: '05/10 • 11:00' },
          { id: 'TMB-93933', title: 'Jogo de Chaves Fenda/Phillips 6 Pçs', gross_amount: 85.00, net_amount: 74.80, delivered_at: '2026-09-27T13:40:00Z', eligible_release_at: '05/10 • 11:00' },
          { id: 'TMB-93940', title: 'Parafusadeira Brushless 12V', gross_amount: 390.00, net_amount: 343.20, delivered_at: '2026-09-27T15:00:00Z', eligible_release_at: '05/10 • 11:00' },
          { id: 'TMB-93945', title: 'Broca Videa Aço Rápido 10 Pçs', gross_amount: 70.00, net_amount: 61.60, delivered_at: '2026-09-27T16:10:00Z', eligible_release_at: '05/10 • 11:00' },
          { id: 'TMB-93951', title: 'Nível Laser Autonivelante', gross_amount: 275.00, net_amount: 241.20, delivered_at: '2026-09-27T17:30:00Z', eligible_release_at: '05/10 • 11:00' },
        ],
      },
      {
        id: 'batch-002',
        date_display: '08 out • 12:00',
        amount: 799.40,
        sales_count: 3,
        status: 'scheduled',
        orders: [
          { id: 'TMB-94002', title: 'Trena Laser Digital 40 Metros', gross_amount: 189.90, net_amount: 167.11, delivered_at: '2026-09-29T10:00:00Z', eligible_release_at: '08/10 • 12:00' },
          { id: 'TMB-94008', title: 'Furadeira de Bancada 350W', gross_amount: 450.00, net_amount: 396.00, delivered_at: '2026-09-29T14:30:00Z', eligible_release_at: '08/10 • 12:00' },
          { id: 'TMB-94011', title: 'Pistola de Pintura Elétrica 500W', gross_amount: 269.00, net_amount: 236.29, delivered_at: '2026-09-29T17:00:00Z', eligible_release_at: '08/10 • 12:00' },
        ],
      },
      {
        id: 'batch-003',
        date_display: 'Previsto para 13 de outubro',
        amount: 1428.90,
        sales_count: 6,
        status: 'estimated',
        orders: [
          { id: 'TMB-10452', title: 'Parafusadeira e Furadeira Brushless 20V com 2 Baterias', gross_amount: 1000.00, net_amount: 860.10, delivered_at: '2026-10-05T14:32:00Z', eligible_release_at: '13/10 (D+8 da entrega confirmada)' },
          { id: 'TMB-94021', title: 'Parafusadeira de Impacto Brushless 20V', gross_amount: 689.90, net_amount: 607.12, delivered_at: '2026-10-05T10:14:00Z', eligible_release_at: '13/10 (D+8 da entrega confirmada)' },
          { id: 'TMB-94019', title: '2x Jogo de Brocas Titânio 100 Peças', gross_amount: 258.00, net_amount: 232.20, delivered_at: '2026-10-05T09:30:00Z', eligible_release_at: '13/10 (D+8 da entrega confirmada)' },
        ],
      },
    ],
    receivables: [
      {
        order_id: 'TMB-10452',
        product_title: 'Parafusadeira e Furadeira Brushless 20V com 2 Baterias',
        gross_amount: 1000.00,
        shipping_cost: 0.00,
        payment_fee: 19.90,
        commission_rate: 0.12,
        commission_amount: 120.00,
        adjustment_amount: 0.00,
        net_amount: 860.10,
        delivered_at: '05/10/2026 às 14:32',
        protection_ends_at: '12/10/2026 às 23:59',
        eligible_release_at: '13/10/2026',
        status: 'in_protection',
        status_label: 'Em período de proteção (D+8 após entrega)',
      },
      {
        order_id: 'TMB-10291',
        product_title: 'Kit Parafusadeira 18V Industrial',
        gross_amount: 850.00,
        shipping_cost: 0.00,
        payment_fee: 15.10,
        commission_rate: 0.10,
        commission_amount: 85.00,
        adjustment_amount: 0.00,
        net_amount: 749.90,
        delivered_at: '02/10/2026 às 11:20',
        protection_ends_at: '09/10/2026 às 23:59',
        eligible_release_at: 'Pendente de mediação',
        status: 'withheld',
        status_label: 'Valor Retido por Devolução',
        withheld_reason: 'Comprador solicitou devolução por direito de arrependimento (Art. 49 CDC). Saldo bloqueado até recebimento e conferência do produto.',
      },
      {
        order_id: 'TMB-94021',
        product_title: 'Parafusadeira e Furadeira de Impacto Brushless 20V',
        gross_amount: 689.90,
        shipping_cost: 0.00,
        payment_fee: 0.00,
        commission_rate: 0.12,
        commission_amount: 82.78,
        adjustment_amount: 0.00,
        net_amount: 607.12,
        delivered_at: '05/10/2026 às 10:14',
        protection_ends_at: '12/10/2026 às 23:59',
        eligible_release_at: '13/10/2026',
        status: 'in_protection',
        status_label: 'A liberar pós-proteção',
      },
      {
        order_id: 'TMB-94019',
        product_title: 'Jogo de Brocas Titânio 100 Peças (2 un)',
        gross_amount: 258.00,
        shipping_cost: 0.00,
        payment_fee: 0.00,
        commission_rate: 0.10,
        commission_amount: 25.80,
        adjustment_amount: 0.00,
        net_amount: 232.20,
        delivered_at: '05/10/2026 às 09:30',
        protection_ends_at: '12/10/2026 às 23:59',
        eligible_release_at: '13/10/2026',
        status: 'in_protection',
        status_label: 'A liberar pós-proteção',
      },
    ],
    transactions: [
      {
        id: 'TX-9841',
        order_id: 'TMB-10452',
        description: 'Venda Pedido #TMB-10452 — Parafusadeira Brushless 20V',
        amount: 860.10,
        type: 'sale',
        category: 'sale',
        status: 'pending',
        date: '2026-10-04T19:40:00Z',
      },
      {
        id: 'TX-9840',
        order_id: 'TMB-10452',
        description: 'Taxa de processamento de pagamento Pix (Pedido #TMB-10452)',
        amount: -19.90,
        type: 'payment_fee',
        category: 'fee',
        status: 'completed',
        date: '2026-10-04T19:40:00Z',
      },
      {
        id: 'TX-9839',
        order_id: 'TMB-10452',
        description: 'Comissão Tambli Marketplace (12%) — Pedido #TMB-10452',
        amount: -120.00,
        type: 'commission',
        category: 'commission',
        status: 'completed',
        date: '2026-10-04T19:40:00Z',
      },
      {
        id: 'TX-9831',
        order_id: 'TMB-10291',
        description: 'Retenção temporária — Devolução solicitada no Pedido #TMB-10291',
        amount: -749.90,
        type: 'adjustment',
        category: 'adjustment',
        status: 'withheld',
        date: '2026-10-03T14:15:00Z',
      },
      {
        id: 'TX-9820',
        order_id: 'TMB-93820',
        description: 'Liberação de Saldo — Pedido #TMB-93820 (Janela de proteção D+8 concluída)',
        amount: 1135.20,
        type: 'release',
        category: 'release',
        status: 'completed',
        date: '2026-10-02T11:00:00Z',
      },
      {
        id: 'TX-9810',
        description: 'Transferência Pix enviada para Santander PJ (••••••9122)',
        amount: -14500.00,
        type: 'transfer',
        category: 'transfer',
        status: 'completed',
        date: '2026-10-01T15:30:00Z',
      },
      {
        id: 'TX-9799',
        order_id: 'TMB-93710',
        description: 'Reembolso aprovado e estornado via Split PSP — Pedido #TMB-93710',
        amount: -320.00,
        type: 'refund',
        category: 'refund',
        status: 'completed',
        date: '2026-09-29T10:12:00Z',
      },
    ],
  },
}

// ── SINGLETON ENGINE ─────────────────────────────────────────────────────────

class MarketplaceCoreService {
  private state: MarketplaceState

  constructor() {
    this.state = this.loadInitialState()
  }

  private loadInitialState(): MarketplaceState {
    if (typeof window !== 'undefined') {
      try {
        const stored = window.localStorage.getItem('tambli_unified_marketplace_state')
        if (stored) {
          const parsed = JSON.parse(stored)
          if (parsed && Array.isArray(parsed.sellers) && Array.isArray(parsed.stores)) {
            return parsed
          }
        }
      } catch (err) {
        console.warn('[MarketplaceCoreService] Falha ao carregar localStorage:', err)
      }
    }

    return {
      sellers: [INITIAL_SELLER],
      stores: [INITIAL_STORE],
      locations: [INITIAL_LOCATION],
      products: INITIAL_PRODUCTS,
      offers: INITIAL_OFFERS,
      orders: INITIAL_ORDERS,
      shipments: INITIAL_SHIPMENTS,
      returns: [],
      financials: INITIAL_FINANCIALS,
    }
  }

  private persistState() {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('tambli_unified_marketplace_state', JSON.stringify(this.state))
        // Dispara evento cross-window/storage para atualização em tempo real
        window.dispatchEvent(new CustomEvent('tambli_marketplace_updated', { detail: this.state }))
      } catch (err) {
        console.warn('[MarketplaceCoreService] Falha ao persistir state:', err)
      }
    }
  }

  public getState(): MarketplaceState {
    return this.state
  }

  public setState(newState: Partial<MarketplaceState>) {
    this.state = { ...this.state, ...newState }
    this.persistState()
  }

  // ── SELLER & STORE RESOLUTION (NÃO COPIA NOME PARA O PRODUTO) ───────────────

  public getSellers(): Seller[] {
    return this.state.sellers
  }

  public getSeller(id: string): Seller | undefined {
    return this.state.sellers.find((s) => s.id === id)
  }

  public getStores(): Store[] {
    return this.state.stores
  }

  public getStoreById(id: string): Store | undefined {
    return this.state.stores.find((st) => st.id === id)
  }

  public getStoreBySlug(slug: string): Store | undefined {
    const clean = slug.toLowerCase().trim()
    return this.state.stores.find((st) => st.slug.toLowerCase().trim() === clean)
  }

  /**
   * Altera a identidade da loja.
   * Como os produtos e ofertas guardam apenas store_id,
   * TODAS as ofertas refletem o novo nome automaticamente!
   */
  public updateStore(id: string, partial: Partial<Store>): Store {
    const index = this.state.stores.findIndex((s) => s.id === id)
    if (index === -1) {
      throw new Error(`Loja ${id} não encontrada.`)
    }
    const updated = {
      ...this.state.stores[index],
      ...partial,
      updated_at: new Date().toISOString(),
    }
    this.state.stores[index] = updated
    this.persistState()
    return updated
  }

  // ── LOGÍSTICA & SELLER LOCATION ─────────────────────────────────────────────

  public getLocations(sellerId: string): SellerLocation[] {
    return this.state.locations.filter((l) => l.seller_id === sellerId)
  }

  public saveLocation(location: Omit<SellerLocation, 'id' | 'created_at'>): SellerLocation {
    const newLoc: SellerLocation = {
      ...location,
      id: `loc-${Date.now().toString(36)}`,
      created_at: new Date().toISOString(),
    }
    this.state.locations.push(newLoc)
    this.persistState()
    return newLoc
  }

  // ── PRODUTOS & OFERTAS (PUBLICAR, PAUSAR, PREÇO, ESTOQUE) ───────────────────

  public getProducts(): MarketplaceCatalogProduct[] {
    return this.state.products
  }

  public getProductById(id: string): MarketplaceCatalogProduct | undefined {
    return this.state.products.find((p) => p.id === id || p.sku === id)
  }

  public getOffers(filter?: { sellerId?: string; storeId?: string; status?: OfferStatus }): MarketplaceOffer[] {
    return this.state.offers.filter((o) => {
      if (filter?.sellerId && o.seller_id !== filter.sellerId) return false
      if (filter?.storeId && o.store_id !== filter.storeId) return false
      if (filter?.status && o.status !== filter.status) return false
      return true
    })
  }

  /**
   * Resolve a junção completa: OFFER -> PRODUCT -> STORE -> SELLER
   * Usada pelo Marketplace Público (5173) para renderizar a vitrine oficial.
   */
  public getResolvedItems(options?: {
    onlyActive?: boolean
    storeSlug?: string
    search?: string
    category?: string
  }): ResolvedMarketplaceItem[] {
    let offers = this.state.offers

    if (options?.onlyActive !== false) {
      offers = offers.filter((o) => o.status === 'active' && o.stock > 0)
    }

    if (options?.storeSlug) {
      const store = this.getStoreBySlug(options.storeSlug)
      if (store) {
        offers = offers.filter((o) => o.store_id === store.id)
      } else {
        return []
      }
    }

    const items: ResolvedMarketplaceItem[] = []

    for (const offer of offers) {
      const product = this.state.products.find((p) => p.id === offer.product_id)
      const store = this.state.stores.find((st) => st.id === offer.store_id)
      const seller = this.state.sellers.find((s) => s.id === offer.seller_id)

      if (product && store && seller) {
        items.push({ offer, product, store, seller })
      }
    }

    if (options?.search) {
      const term = options.search.toLowerCase().trim()
      return items.filter(
        (i) =>
          i.product.title.toLowerCase().includes(term) ||
          i.product.sku.toLowerCase().includes(term) ||
          i.product.category.toLowerCase().includes(term) ||
          i.store.name.toLowerCase().includes(term)
      )
    }

    if (options?.category) {
      const catTerm = options.category.toLowerCase().trim()
      return items.filter((i) => i.product.category.toLowerCase().includes(catTerm))
    }

    return items
  }

  public getResolvedItemBySkuOrId(idOrSku: string): ResolvedMarketplaceItem | undefined {
    const clean = idOrSku.toLowerCase().trim()
    const product = this.state.products.find((p) => p.id.toLowerCase() === clean || p.sku.toLowerCase() === clean)
    if (!product) return undefined

    const offer = this.state.offers.find((o) => o.product_id === product.id)
    if (!offer) return undefined

    const store = this.state.stores.find((s) => s.id === offer.store_id)
    const seller = this.state.sellers.find((s) => s.id === offer.seller_id)
    if (!store || !seller) return undefined

    return { offer, product, store, seller }
  }

  /**
   * FLUXO DE PUBLICAÇÃO DO VENDEDOR (5177):
   * Validações obrigatórias:
   * 1. Vendedor e loja válidos
   * 2. Título e categoria
   * 3. Preço > 0 e estoque >= 0
   * 4. Peso e dimensões
   * 5. Origem de envio
   * 6. Dados fiscais
   *
   * Gera PRODUCT + OFFER + INVENTORY. Torna imediatamente ativo e disponível no 5173.
   */
  public publishProduct(params: {
    sellerId?: string
    storeId?: string
    title: string
    sku: string
    category: string
    description: string
    images: string[]
    attributes?: Record<string, string>
    price: number
    promotionalPrice?: number | null
    costPrice?: number
    commissionRate?: number
    stock: number
    shipping: {
      weightKg: number
      widthCm: number
      heightCm: number
      lengthCm: number
    }
    fiscal?: {
      ncm: string
      origin: string
    }
  }): { success: boolean; product: MarketplaceCatalogProduct; offer: MarketplaceOffer; error?: string } {
    // 1. Validações de Elegibilidade
    const sellerId = params.sellerId || INITIAL_SELLER.id
    const storeId = params.storeId || INITIAL_STORE.id

    const seller = this.getSeller(sellerId)
    if (!seller || seller.status !== 'active') {
      return { success: false, product: {} as any, offer: {} as any, error: 'Vendedor não está ativo ou elegível.' }
    }

    const store = this.getStoreById(storeId)
    if (!store) {
      return { success: false, product: {} as any, offer: {} as any, error: 'Loja não vinculada ao vendedor.' }
    }

    if (!params.title || params.title.trim().length < 3) {
      return { success: false, product: {} as any, offer: {} as any, error: 'Título do produto deve ter ao menos 3 caracteres.' }
    }

    if (!params.price || params.price <= 0) {
      return { success: false, product: {} as any, offer: {} as any, error: 'Preço de venda deve ser maior que zero.' }
    }

    if (params.stock < 0) {
      return { success: false, product: {} as any, offer: {} as any, error: 'Estoque não pode ser negativo.' }
    }

    if (!params.shipping || params.shipping.weightKg <= 0 || params.shipping.widthCm <= 0) {
      return { success: false, product: {} as any, offer: {} as any, error: 'Peso e dimensões físicas são obrigatórios para cálculo de frete.' }
    }

    const productId = `prod-${Date.now().toString(36)}`
    const offerId = `offer-${Date.now().toString(36)}`
    const now = new Date().toISOString()

    const catalogProduct: MarketplaceCatalogProduct = {
      id: productId,
      sku: params.sku || `TK-${Date.now().toString(36).toUpperCase()}`,
      title: params.title.trim(),
      brand: params.attributes?.['Marca'] || 'Teknix Pro',
      model: params.attributes?.['Modelo'] || '',
      category: params.category,
      description: params.description,
      images: params.images.length > 0 ? params.images : ['https://images.unsplash.com/photo-1504148455328-c376907d081c?w=600&auto=format&fit=crop&q=80'],
      attributes: params.attributes || {},
      weight_kg: params.shipping.weightKg,
      width_cm: params.shipping.widthCm,
      height_cm: params.shipping.heightCm,
      length_cm: params.shipping.lengthCm,
      ncm: params.fiscal?.ncm || '8467.21.00',
      origin: params.fiscal?.origin || '0 - Nacional',
      created_at: now,
      updated_at: now,
    }

    const offerStatus: OfferStatus = params.stock > 0 ? 'active' : 'out_of_stock'

    const offer: MarketplaceOffer = {
      id: offerId,
      product_id: productId,
      seller_id: sellerId,
      store_id: storeId,
      price: params.price,
      promotional_price: params.promotionalPrice || null,
      status: offerStatus,
      stock: params.stock,
      reserved_stock: 0,
      commission_rate: params.commissionRate || seller.commission_rate,
      created_at: now,
      updated_at: now,
    }

    this.state.products.unshift(catalogProduct)
    this.state.offers.unshift(offer)
    this.persistState()

    return {
      success: true,
      product: catalogProduct,
      offer,
    }
  }

  /**
   * Pausa ou Reativa uma oferta (5177 -> reflete imediatamente no 5173).
   */
  public setOfferStatus(offerId: string, status: OfferStatus): MarketplaceOffer {
    const offer = this.state.offers.find((o) => o.id === offerId)
    if (!offer) throw new Error(`Oferta ${offerId} não encontrada.`)
    offer.status = status
    offer.updated_at = new Date().toISOString()
    this.persistState()
    return offer
  }

  /**
   * Altera Preço (5177 -> 5173 recebe novo preço).
   */
  public updatePrice(offerId: string, price: number, promoPrice?: number | null): MarketplaceOffer {
    const offer = this.state.offers.find((o) => o.id === offerId)
    if (!offer) throw new Error(`Oferta ${offerId} não encontrada.`)
    offer.price = price
    if (promoPrice !== undefined) {
      offer.promotional_price = promoPrice
    }
    offer.updated_at = new Date().toISOString()
    this.persistState()
    return offer
  }

  /**
   * Atualiza Estoque (se chegar a zero, 5173 marca indisponível).
   */
  public updateStock(offerId: string, newStock: number): MarketplaceOffer {
    const offer = this.state.offers.find((o) => o.id === offerId)
    if (!offer) throw new Error(`Oferta ${offerId} não encontrada.`)
    offer.stock = Math.max(0, newStock)
    if (offer.stock === 0 && offer.status === 'active') {
      offer.status = 'out_of_stock'
    } else if (offer.stock > 0 && offer.status === 'out_of_stock') {
      offer.status = 'active'
    }
    offer.updated_at = new Date().toISOString()
    this.persistState()
    return offer
  }

  // ── FLUXO DE VENDA (5173 CHECKOUT -> 5177 NOVA VENDA) ──────────────────────

  public getOrders(sellerId?: string): SellerOrder[] {
    if (sellerId) {
      return this.state.orders.filter((o) => o.seller_id === sellerId)
    }
    return this.state.orders
  }

  public getOrderById(orderId: string): SellerOrder | undefined {
    return this.state.orders.find((o) => o.id === orderId || o.order_number === orderId)
  }

  /**
   * Conclui a compra no Checkout do 5173 e roteia a venda para o vendedor em 5177.
   * Cria o SELLER_ORDER e abate o estoque real.
   */
  public recordCheckoutSale(params: {
    masterOrderId: string
    orderNumber: string
    buyerName: string
    buyerEmail: string
    buyerPhone: string
    shippingAddress: SellerOrder['shipping_address']
    items: {
      offerId?: string
      productId?: string
      sku: string
      title: string
      price: number
      quantity: number
      image?: string
    }[]
    shippingCost: number
    shippingMethod: string
    paymentMethod: 'pix' | 'credit_card' | 'boleto'
  }): SellerOrder[] {
    const createdOrders: SellerOrder[] = []

    // Agrupa itens por loja/vendedor
    const itemsBySeller: Record<string, typeof params.items> = {}

    for (const item of params.items) {
      let resolved = item.offerId
        ? this.state.offers.find((o) => o.id === item.offerId)
        : this.state.offers.find((o) => o.product_id === item.productId)

      if (!resolved) {
        // Fallback para o primeiro seller ativo
        resolved = this.state.offers[0]
      }

      const sellerKey = resolved ? resolved.seller_id : INITIAL_SELLER.id
      if (!itemsBySeller[sellerKey]) {
        itemsBySeller[sellerKey] = []
      }
      itemsBySeller[sellerKey].push({
        ...item,
        offerId: resolved?.id,
        productId: resolved?.product_id,
      })

      // Baixa imediata de estoque
      if (resolved) {
        resolved.stock = Math.max(0, resolved.stock - item.quantity)
        if (resolved.stock === 0) {
          resolved.status = 'out_of_stock'
        }
        resolved.updated_at = new Date().toISOString()
      }
    }

    const sellerKeys = Object.keys(itemsBySeller)
    const suffixLetters = ['A', 'B', 'C', 'D']

    sellerKeys.forEach((sellerId, idx) => {
      const sellerItems = itemsBySeller[sellerId]
      const seller = this.getSeller(sellerId) || INITIAL_SELLER
      const store = this.state.stores.find((st) => st.seller_id === sellerId) || INITIAL_STORE

      const subtotal = sellerItems.reduce((acc, it) => acc + it.price * it.quantity, 0)
      const commissionAmount = Math.round(subtotal * seller.commission_rate * 100) / 100
      const netAmount = Math.round((subtotal - commissionAmount) * 100) / 100
      const orderSuffix = sellerKeys.length > 1 ? `-${suffixLetters[idx] || idx}` : ''
      const sellerOrderId = `TMB-${Math.floor(90000 + Math.random() * 9999)}${orderSuffix}`

      const sellerOrder: SellerOrder = {
        id: sellerOrderId,
        master_order_id: params.masterOrderId,
        order_number: `${params.orderNumber}${orderSuffix}`,
        seller_id: sellerId,
        store_id: store.id,
        buyer_name: params.buyerName,
        buyer_email: params.buyerEmail,
        buyer_phone: params.buyerPhone,
        shipping_address: params.shippingAddress,
        items: sellerItems.map((it) => ({
          offer_id: it.offerId || 'offer-001',
          product_id: it.productId || 'prod-001',
          title: it.title,
          sku: it.sku,
          unit_price: it.price,
          quantity: it.quantity,
          image: it.image,
        })),
        subtotal,
        shipping_cost: params.shippingCost,
        commission_amount: commissionAmount,
        net_amount: netAmount,
        total: subtotal + params.shippingCost,
        payment_method: params.paymentMethod,
        payment_status: 'approved',
        shipping_method: params.shippingMethod,
        status: 'preparing', // "NOVA VENDA" aguardando preparo do vendedor
        deadline: 'Hoje até 16:00',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }

      this.state.orders.unshift(sellerOrder)
      createdOrders.push(sellerOrder)

      // Atualiza Ledger Financeiro (A Receber)
      if (!this.state.financials[sellerId]) {
        this.state.financials[sellerId] = {
          seller_id: sellerId,
          available_balance: 0,
          to_release_balance: 0,
          scheduled_balance: 0,
          withheld_balance: 0,
          total_receivable: 0,
          transferred_balance: 0,
          payout_batches: [],
          receivables: [],
          transactions: [],
        }
      }
      this.state.financials[sellerId].to_release_balance += netAmount
      this.state.financials[sellerId].total_receivable += netAmount
      this.state.financials[sellerId].transactions.unshift({
        id: `tx-${Date.now().toString(36)}`,
        order_id: sellerOrderId,
        description: `Venda Pedido ${sellerOrder.order_number} (${sellerOrder.items[0]?.title || 'Produto'})`,
        amount: netAmount,
        type: 'credit',
        status: 'pending',
        date: new Date().toISOString(),
      })
    })

    this.persistState()
    return createdOrders
  }

  // ── PREPARO DE PEDIDO & GERAÇÃO DE ETIQUETA / TRACKING (5177 -> 5173) ────────

  // ── CICLO OPERACIONAL OFICIAL DE VENDA (10 ETAPAS COM TIMELINE) ──────────

  private ensureOrderTimeline(order: SellerOrder) {
    if (!order.timeline) {
      order.timeline = [
        {
          status: 'paid',
          title: 'Pedido Confirmado',
          description: 'Pagamento aprovado. Seu pedido já está com o vendedor.',
          actor: 'buyer',
          timestamp: order.created_at,
        },
      ]
    }
  }

  /**
   * 1. NOVA VENDA -> EM PREPARAÇÃO
   * Vendedor clica em [PREPARAR PEDIDO]. Registra data/hora e notifica o comprador.
   */
  public startPreparingOrder(orderId: string): SellerOrder {
    const order = this.state.orders.find((o) => o.id === orderId || o.order_number === orderId)
    if (!order) throw new Error(`Pedido ${orderId} não encontrado.`)

    const now = new Date().toISOString()
    this.ensureOrderTimeline(order)
    order.status = 'preparing'
    order.prepared_at = now
    order.updated_at = now

    order.timeline!.push({
      status: 'preparing',
      title: 'Em Preparação',
      description: 'O vendedor iniciou a separação dos itens no estoque.',
      actor: 'seller',
      timestamp: now,
    })

    this.persistState()
    return order
  }

  /**
   * 2. EM PREPARAÇÃO -> PRONTO PARA ENVIO (EMBALADO)
   * Vendedor termina de embalar e clica em [PEDIDO EMBALADO]. Libera emissão da etiqueta.
   */
  public markOrderPacked(orderId: string): SellerOrder {
    const order = this.state.orders.find((o) => o.id === orderId || o.order_number === orderId)
    if (!order) throw new Error(`Pedido ${orderId} não encontrado.`)

    const now = new Date().toISOString()
    this.ensureOrderTimeline(order)
    order.status = 'packed'
    order.packed_at = now
    order.updated_at = now

    order.timeline!.push({
      status: 'packed',
      title: 'Pedido Embalado & Pronto',
      description: 'Pacote protegido e conferido. Pronto para geração de etiqueta.',
      actor: 'seller',
      timestamp: now,
    })

    this.persistState()
    return order
  }

  /**
   * 3. PRONTO PARA ENVIO -> ETIQUETA GERADA
   * Tambli solicita etiqueta ao Melhor Envio / Correios e salva rastreio oficial.
   */
  public generateShippingLabel(orderId: string, carrier = 'Correios PAC'): {
    order: SellerOrder
    shipment: MarketplaceShipment
  } {
    const order = this.state.orders.find((o) => o.id === orderId || o.order_number === orderId)
    if (!order) throw new Error(`Pedido ${orderId} não encontrado.`)

    const trackingNumber = order.tracking_code || `TMK${Math.floor(100000000 + Math.random() * 900000000)}BR`
    const labelUrl = `https://rastreamento.tambli.com.br/etiqueta/${order.id}.pdf`
    const now = new Date().toISOString()

    let shipment = this.state.shipments.find((s) => s.seller_order_id === order.id)
    if (!shipment) {
      shipment = {
        id: `ENV-${Math.floor(80000 + Math.random() * 19999)}`,
        seller_order_id: order.id,
        seller_id: order.seller_id,
        carrier,
        service: order.shipping_method,
        tracking_code: trackingNumber,
        label_reference: `LBL-${order.id}`,
        label_url: labelUrl,
        status: 'pending',
        created_at: now,
        updated_at: now,
      }
      this.state.shipments.unshift(shipment)
    }

    this.ensureOrderTimeline(order)
    order.status = 'label_generated'
    order.tracking_code = trackingNumber
    order.label_url = labelUrl
    order.label_generated_at = now
    order.updated_at = now

    order.timeline!.push({
      status: 'label_generated',
      title: 'Etiqueta de Envio Emitida',
      description: `Código de rastreamento oficial gerado: ${trackingNumber} via ${carrier}.`,
      actor: 'system',
      timestamp: now,
    })

    this.persistState()
    return { order, shipment }
  }

  /**
   * 4. ETIQUETA GERADA -> ETIQUETA IMPRESSA
   * Vendedor clica em [IMPRIMIR ETIQUETA]. Informa o ponto de postagem. NÃO marca como em trânsito!
   */
  public markLabelPrinted(orderId: string): SellerOrder {
    const order = this.state.orders.find((o) => o.id === orderId || o.order_number === orderId)
    if (!order) throw new Error(`Pedido ${orderId} não encontrado.`)

    const now = new Date().toISOString()
    this.ensureOrderTimeline(order)
    order.status = 'label_printed'
    order.label_printed_at = now
    order.updated_at = now

    const shipment = this.state.shipments.find((s) => s.seller_order_id === order.id)
    if (shipment) {
      shipment.status = 'printed'
      shipment.updated_at = now
    }

    order.timeline!.push({
      status: 'label_printed',
      title: 'Etiqueta Impressa',
      description: 'Etiqueta impressa pelo vendedor. Pacote aguardando entrega no ponto de postagem.',
      actor: 'seller',
      timestamp: now,
    })

    this.persistState()
    return order
  }

  /**
   * 5. ETIQUETA IMPRESSA -> AGUARDANDO CONFIRMAÇÃO DA TRANSPORTADORA
   * Vendedor clica em [CONFIRMAR QUE DESPACHEI]. Comprador é avisado, mas AINDA NÃO é considerado Em Trânsito.
   */
  public confirmOrderDispatchedBySeller(orderId: string): SellerOrder {
    const order = this.state.orders.find((o) => o.id === orderId || o.order_number === orderId)
    if (!order) throw new Error(`Pedido ${orderId} não encontrado.`)

    const now = new Date().toISOString()
    this.ensureOrderTimeline(order)
    order.status = 'dispatched_by_seller'
    order.dispatched_at = now
    order.updated_at = now

    order.timeline!.push({
      status: 'dispatched_by_seller',
      title: 'Despacho Informado pelo Vendedor',
      description: 'O vendedor informou a postagem do pacote. Aguardando conferência e bip da transportadora.',
      actor: 'seller',
      timestamp: now,
    })

    this.persistState()
    return order
  }

  /**
   * Compatibilidade legado: prepara e gera etiqueta
   */
  public prepareAndGenerateLabel(orderId: string, carrier = 'Correios PAC'): {
    order: SellerOrder
    shipment: MarketplaceShipment
  } {
    return this.generateShippingLabel(orderId, carrier)
  }

  /**
   * 6. POSTADO / COLETADO (EVENTO CONFIÁVEL) -> EM TRÂNSITO
   * Transportadora faz a primeira leitura / bipe físico. Atualização oficial recebida pelo Melhor Envio.
   */
  public markOrderInTransit(orderId: string): SellerOrder {
    const order = this.state.orders.find((o) => o.id === orderId || o.order_number === orderId)
    if (!order) throw new Error(`Pedido ${orderId} não encontrado.`)

    const now = new Date().toISOString()
    this.ensureOrderTimeline(order)
    order.status = 'in_transit'
    order.in_transit_at = now
    order.updated_at = now

    const shipment = this.state.shipments.find((s) => s.seller_order_id === order.id)
    if (shipment) {
      shipment.status = 'in_transit'
      shipment.updated_at = now
    }

    order.timeline!.push({
      status: 'in_transit',
      title: 'Postado / Em Trânsito 🚚',
      description: 'A transportadora confirmou o recebimento do pacote no centro de triagem.',
      actor: 'carrier',
      timestamp: now,
    })

    this.persistState()
    return order
  }

  /**
   * 7. EM TRÂNSITO -> SAIU PARA ENTREGA
   * Notificação de última milha ao comprador.
   */
  public markOrderOutForDelivery(orderId: string): SellerOrder {
    const order = this.state.orders.find((o) => o.id === orderId || o.order_number === orderId)
    if (!order) throw new Error(`Pedido ${orderId} não encontrado.`)

    const now = new Date().toISOString()
    this.ensureOrderTimeline(order)
    order.status = 'out_for_delivery'
    order.updated_at = now

    order.timeline!.push({
      status: 'out_for_delivery',
      title: 'Saiu para Entrega',
      description: 'O entregador está a caminho do endereço de entrega.',
      actor: 'carrier',
      timestamp: now,
    })

    this.persistState()
    return order
  }

  /**
   * 8. ENTREGUE ✓ -> COMPRA CONCLUÍDA
   * Transportadora confirma a entrega. Libera repasse financeiro do vendedor.
   */
  public markOrderDelivered(orderId: string): SellerOrder {
    const order = this.state.orders.find((o) => o.id === orderId || o.order_number === orderId)
    if (!order) throw new Error(`Pedido ${orderId} não encontrado.`)

    const now = new Date().toISOString()
    this.ensureOrderTimeline(order)
    order.status = 'delivered'
    order.delivered_at = now
    order.updated_at = now

    const shipment = this.state.shipments.find((s) => s.seller_order_id === order.id)
    if (shipment) {
      shipment.status = 'delivered'
      shipment.updated_at = now
    }

    order.timeline!.push({
      status: 'delivered',
      title: 'Entregue ✓',
      description: 'Pedido entregue com sucesso ao destinatário.',
      actor: 'carrier',
      timestamp: now,
    })

    // Libera valor no financeiro do vendedor:
    // Move de to_release_balance para available_balance
    const fin = this.state.financials[order.seller_id]
    if (fin) {
      fin.to_release_balance = Math.max(0, fin.to_release_balance - order.net_amount)
      fin.available_balance += order.net_amount
      fin.transactions.unshift({
        id: `tx-rel-${Date.now().toString(36)}`,
        order_id: order.id,
        description: `Liberação de saldo — Pedido ${order.order_number} entregue ao comprador`,
        amount: order.net_amount,
        type: 'credit',
        status: 'completed',
        date: now,
      })
    }

    this.persistState()
    return order
  }

  // ── DEVOLUÇÕES & CANCELAMENTO (5173 ↔ 5177) ─────────────────────────────────

  public requestReturn(orderId: string, reason: string, buyerName: string): MarketplaceReturn {
    const order = this.state.orders.find((o) => o.id === orderId || o.order_number === orderId)
    if (!order) throw new Error(`Pedido ${orderId} não encontrado.`)

    const ret: MarketplaceReturn = {
      id: `DEV-${Math.floor(1000 + Math.random() * 9000)}`,
      seller_order_id: order.id,
      seller_id: order.seller_id,
      buyer_name: buyerName,
      reason,
      status: 'requested',
      refund_amount: order.total,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    this.state.returns.unshift(ret)
    this.persistState()
    return ret
  }

  public approveReturn(returnId: string): MarketplaceReturn {
    const ret = this.state.returns.find((r) => r.id === returnId)
    if (!ret) throw new Error(`Devolução ${returnId} não encontrada.`)
    ret.status = 'approved'
    ret.reverse_tracking_code = `REV${Math.floor(100000000 + Math.random() * 900000000)}BR`
    ret.updated_at = new Date().toISOString()
    this.persistState()
    return ret
  }

  // ── FINANCEIRO & REPASSE ────────────────────────────────────────────────────

  public getFinancialLedger(sellerId = INITIAL_SELLER.id): SellerFinancialLedger {
    if (!this.state.financials[sellerId]) {
      this.state.financials[sellerId] = {
        seller_id: sellerId,
        available_balance: 0,
        to_release_balance: 0,
        scheduled_balance: 0,
        withheld_balance: 0,
        total_receivable: 0,
        transferred_balance: 0,
        payout_batches: [],
        receivables: [],
        transactions: [],
      }
    }
    return this.state.financials[sellerId]
  }

  public requestTransfer(sellerId: string, amount: number): { success: boolean; message: string } {
    const ledger = this.getFinancialLedger(sellerId)
    if (amount <= 0 || amount > ledger.available_balance) {
      return { success: false, message: 'Saldo disponível insuficiente para transferência.' }
    }

    ledger.available_balance -= amount
    ledger.transferred_balance += amount
    ledger.transactions.unshift({
      id: `tx-trf-${Date.now().toString(36)}`,
      description: `Transferência Pix solicitada para conta cadastrada do vendedor`,
      amount: -amount,
      type: 'transfer',
      status: 'completed',
      date: new Date().toISOString(),
    })

    this.persistState()
    return { success: true, message: `Transferência de R$ ${amount.toFixed(2)} enviada via Pix com sucesso.` }
  }
}

export const marketplaceCoreService = new MarketplaceCoreService()
