import { Editable } from '../components/page-widgets/PageWidgets'
import EditableFlow from '../components/page-widgets/EditableFlow'
import { useEffect, useState, useRef, useMemo, useCallback, type FormEvent } from 'react'
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { MapPin, Truck, ShieldCheck, Package, ArrowLeft, CheckCircle2, ChevronDown, ChevronUp, Ticket, X, Copy, Check, ExternalLink, CreditCard, RefreshCw, Clock, FileText, Printer, Mail, Info, Banknote, Download, Lock, Headphones, Zap, Smartphone } from 'lucide-react'
import { useCart, getCartSessionCode, type CartItem } from '../context/CartContext'
import { useAuth } from '../hooks/useAuth'
import { getAddressesByUserId, getCustomerByUserId } from '../services/customer'
import { processCheckoutOrder, type CreatedOrderResult } from '../services/checkout'
import { calculateMelhorEnvioQuote, type MelhorEnvioQuote } from '../services/melhorEnvioTest'
import { validateCoupon, registerCouponUse, type AppliedCoupon } from '../services/coupons'
import { getProductById, getProductBySku } from '../services/products'
import { supabase } from '../lib/supabase'
import { sendPaymentConfirmedEmail, sendPixChargeEmail, sendBoletoChargeEmail, sendPaymentDeclinedEmail } from '../services/checkoutEmail'
import pixIcon from '../assets/bf_v6_pix.svg'
import creditIcon from '../assets/bf_v6_credito_noborde.svg'
import boletoIcon from '../assets/bf_v6_boleto_black_noborde.svg'
import './Checkout.css'
import './CheckoutReference.css'
import QRCode from 'qrcode'
import TambliLoader from '../components/TambliLoader'

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const emptyAddress = { name: '', street: '', number: '', complement: '', neighborhood: '', city: '', state: '', zipCode: '' }

function getCarrierLogo(company?: string, serviceName?: string): string | null {
  const comp = (company || '').toLowerCase()
  const srv = (serviceName || '').toLowerCase()
  const combined = `${comp} ${srv}`

  if (combined.includes('jadlog')) return '/images/carriers/jadlog.png'
  if (combined.includes('loggi')) return '/images/carriers/loggi.png'
  if (combined.includes('sedex') || combined.includes('correios') || combined.includes('pac')) return '/images/carriers/sedex.png'
  if (combined.includes('total express') || combined.includes('total')) return '/images/carriers/total-express.png'
  if (combined.includes('azul cargo') || combined.includes('azul')) return '/images/carriers/azul-cargo.png'
  if (combined.includes('j&t') || combined.includes('jet') || combined.includes('jt express')) return '/images/carriers/jet.webp'
  return null
}

const normalizeBrPhone = (value: string) => {
  const digits = value.replace(/\D/g, '')
  if (!digits) return ''
  return digits.startsWith('55') ? digits : `55${digits}`
}

const formatTaxDocument = (value: string, type: 'CPF' | 'CNPJ') => {
  const digits = value.replace(/\D/g, '').slice(0, type === 'CPF' ? 11 : 14)
  if (type === 'CPF') {
    return digits
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
  }
  return digits
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d{1,2})$/, '$1-$2')
}

// Mercado Pago Public Key oficial TEKNIX (fallback seguro para frontend)
const MP_DEFAULT_PUBLIC_KEY = 'APP_USR-bef9e18f-d642-4334-90c0-36ecbbb5c381'
const MP_PUBLIC_KEY = (import.meta.env.VITE_MERCADO_PAGO_PUBLIC_KEY as string) || MP_DEFAULT_PUBLIC_KEY

// Mercado Pago SDK loader (singleton resiliente)
let mpInstance: any = null
let mpSdkPromise: Promise<any> | null = null

function loadMercadoPagoSdk(publicKey: string = MP_PUBLIC_KEY): Promise<any> {
  if (mpInstance) return Promise.resolve(mpInstance)
  if (mpSdkPromise) return mpSdkPromise

  mpSdkPromise = new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return reject(new Error('Window não disponível'))

    const initInstance = () => {
      try {
        if ((window as any).MercadoPago) {
          mpInstance = new (window as any).MercadoPago(publicKey, { locale: 'pt-BR' })
          resolve(mpInstance)
          return true
        }
      } catch (e) {
        console.error('[MP SDK] Erro ao instanciar MercadoPago:', e)
      }
      return false
    }

    if (initInstance()) return

    const existing = document.querySelector('script[src*="mercadopago.com"]')
    if (existing) {
      existing.addEventListener('load', () => {
        if (!initInstance()) reject(new Error('Falha ao instanciar SDK do Mercado Pago.'))
      })
      existing.addEventListener('error', () => {
        mpSdkPromise = null
        reject(new Error('Falha ao carregar script do Mercado Pago.'))
      })
      return
    }

    const script = document.createElement('script')
    script.src = 'https://sdk.mercadopago.com/js/v2'
    script.async = true
    script.onload = () => {
      if (!initInstance()) reject(new Error('Falha ao instanciar SDK do Mercado Pago.'))
    }
    script.onerror = () => {
      mpSdkPromise = null
      reject(new Error('Falha ao baixar SDK do Mercado Pago.'))
    }
    document.head.appendChild(script)
  })

  return mpSdkPromise
}

// Detect card brand from first 6 digits (BIN)
function detectCardBrand(number: string): string {
  const n = number.replace(/\D/g, '')
  if (/^4/.test(n)) return 'visa'
  if (/^5[1-5]/.test(n) || /^2[2-7]/.test(n)) return 'master'
  if (/^3[47]/.test(n)) return 'amex'
  if (/^6(011|5)/.test(n)) return 'elo'
  if (/^(301|303|360|374|375|376|378|34)/.test(n)) return 'hipercard'
  return 'master'
}

// Format card number with spaces every 4 digits
function formatCardNumber(value: string) {
  return value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim()
}

/* -----------------------------------------------------------------------
   ORDER CONFIRMED SCREEN (1:1 PADRÃO OFICIAL COM CONFIRMAÇÃO DE COMPRA)
   ----------------------------------------------------------------------- */
export function OrderConfirmedSuccess({
  orderNumber,
  orderId,
  total,
  storeUrl,
  customerName,
  customerEmail,
  address,
  shipping,
  items,
  paymentMethod = 'pix',
  isUserLoggedIn = false,
  detailsAvailable = true,
  detailsNotice,
  paymentApproved = true
}: {
  orderNumber: string
  orderId?: string
  total?: number
  storeUrl: (path: string) => string
  customerName?: string
  customerEmail?: string
  address?: any
  shipping?: any
  items?: any[]
  paymentMethod?: string
  isUserLoggedIn?: boolean
  detailsAvailable?: boolean
  detailsNotice?: string
  paymentApproved?: boolean
}) {
  const navigate = useNavigate()
  const mainProduct = items?.[0]
  const productName = mainProduct?.name || 'seu pedido'
  const productImage = mainProduct?.image || '/tambli-logo.svg'

  const isDigital = useMemo(() => {
    return Boolean(items?.some(it => {
      const type = String(it.product_type || (it as any).type || '').toLowerCase()
      return type === 'digital' || type === 'servico' || type === 'service' || Boolean((it as any).is_digital)
    }))
  }, [items])

  const digitalDownloadUrl = mainProduct?.digital_download_url || (mainProduct as any)?.download_url || ''

  // Estimativa do dia da semana de entrega (para produtos físicos)
  const deliveryDays = Number(shipping?.delivery_time) || 4
  const arrivalWeekday = useMemo(() => {
    const target = new Date()
    let added = 0
    while (added < deliveryDays) {
      target.setDate(target.getDate() + 1)
      const day = target.getDay()
      if (day !== 0 && day !== 6) added++
    }
    const weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']
    const dayName = weekdays[target.getDay()]
    const dStr = `${String(target.getDate()).padStart(2, '0')}/${String(target.getMonth() + 1).padStart(2, '0')}`
    return `${dayName}, ${dStr}`
  }, [deliveryDays])

  const formattedAddress = useMemo(() => {
    if (!address) return ''
    const parts = [
      address.street ? `${address.street}${address.number ? ', ' + address.number : ''}` : '',
      address.neighborhood,
      address.city ? `${address.city} - ${address.state || ''}` : '',
      address.zipCode ? `CEP ${address.zipCode}` : ''
    ].filter(Boolean)
    return parts.join(' - ')
  }, [address])

  const [expandedItems, setExpandedItems] = useState(false)
  const productItemsList = (items && items.length > 0 ? items : (mainProduct ? [mainProduct] : []))
  const totalUnits = useMemo(() => {
    return productItemsList.reduce((acc: number, it: any) => acc + (Number(it.quantity) || 1), 0)
  }, [productItemsList])

  return (
    <div className="tkn-confirmed-wrapper">
      {/* Barra superior de status / código do pedido */}
      <div className="tkn-confirmed-topbar">
        <div className="tkn-confirmed-topbar-inner">
          <a href={storeUrl('/')} className="tkn-confirmed-logo-link">
            <img src="/tambli-logo.svg" alt="Tambli" className="tkn-confirmed-logo" />
          </a>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="tkn-confirmed-status-pill">
              <CheckCircle2 size={14} /> {paymentApproved ? 'Compra Aprovada' : 'Resumo do pedido'}
            </span>
          </div>
        </div>
      </div>

      {/* Banner verde com título, estimativa e thumbnail */}
      <div className="tkn-confirmed-hero-banner">
        <div className="tkn-confirmed-hero-inner">
          <div className="tkn-confirmed-hero-text">
            <div className="tkn-confirmed-approved-badge">
              <CheckCircle2 size={16} /> {paymentApproved ? 'Compra Aprovada' : 'Resumo do pedido'}
            </div>
            <h1 className="tkn-confirmed-title">
              {!detailsAvailable ? `Pedido ${orderNumber}` : isDigital ? 'Acesso liberado imediatamente' : `Chegará ${arrivalWeekday}`}
            </h1>
            <span className="tkn-confirmed-sub">
              {!detailsAvailable ? 'Confira abaixo o resumo da sua compra' : productItemsList.length > 1
                ? `Você comprou ${productItemsList.length} produtos (${totalUnits} itens) na Loja Tambli`
                : `Você comprou ${productName}`}
            </span>
          </div>

          {/* Se 1 produto: thumbnail único; se múltiplos: stack visual moderno com contadores */}
          {productItemsList.length <= 1 ? (
            <div className="tkn-confirmed-hero-thumb">
              <img src={productImage} alt={productName} />
            </div>
          ) : (
            <div className="tkn-confirmed-hero-thumbs-cluster" title={`${productItemsList.length} produtos no pedido`}>
              {productItemsList.slice(0, 3).map((item: any, idx: number) => {
                const img = item.image || item.image_url || '/tambli-logo.svg'
                return (
                  <div
                    key={item.id || item.sku || idx}
                    className="tkn-confirmed-hero-thumb-stack"
                    style={{ zIndex: 10 - idx }}
                  >
                    <img src={img} alt={item.name} />
                  </div>
                )
              })}
              {productItemsList.length > 3 && (
                <div className="tkn-confirmed-hero-thumb-more" style={{ zIndex: 6 }}>
                  +{productItemsList.length - 3}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Card branco central de resumo da compra */}
      <div className="tkn-confirmed-card">
        <h2 className="tkn-confirmed-card-title">Resumo da compra</h2>
        {detailsNotice && <p role="status" style={{ marginBottom: 24, color: '#64748b' }}>{detailsNotice}</p>}

        {/* Linha 1: Loja / Vendedor */}
        <div className="tkn-confirmed-row">
          <div className="tkn-confirmed-icon-wrap">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/>
              <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
              <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/>
              <path d="M2 7h20"/>
            </svg>
          </div>
          <div className="tkn-confirmed-row-content">
            <strong className="tkn-confirmed-row-title">
              Você comprou de Tambli Loja
              <svg className="tkn-verified-badge" width="16" height="16" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" aria-label="Loja verificada">
                <path fill="#2F9BEF" d="M36 5 L29 16 L17 17 L16 29 L6 36 L11 47 L6 59 L16 66 L17 78 L29 79 L36 89 L47 84 L59 89 L66 79 L78 78 L79 66 L89 59 L84 48 L89 36 L79 29 L78 17 L66 16 L59 5 L48 11 Z"/>
                <path d="M31 48 L42 59 L64 37" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="square" strokeLinejoin="miter"/>
              </svg>
            </strong>
            <span className="tkn-confirmed-row-sub">CNPJ 41.132.687/0001-04</span>
          </div>
        </div>

        {/* Lista de itens comprados */}
        <div className="tkn-confirmed-items-section">
          <div className="tkn-confirmed-items-header">
            <h3 className="tkn-confirmed-section-subtitle">
              {detailsAvailable
                ? `Itens do pedido (${productItemsList.length} ${productItemsList.length === 1 ? 'produto' : 'produtos'}${totalUnits > productItemsList.length ? ` • ${totalUnits} un.` : ''})`
                : 'Itens do pedido — aguardando detalhes'}
            </h3>
            {productItemsList.length > 3 && (
              <button
                type="button"
                className="tkn-confirmed-expand-toggle"
                onClick={() => setExpandedItems(!expandedItems)}
              >
                {expandedItems ? 'Recolher ↑' : `Ver todos (${productItemsList.length}) ↓`}
              </button>
            )}
          </div>

          <div className="tkn-confirmed-items-list">
            {(expandedItems || productItemsList.length <= 3 ? productItemsList : productItemsList.slice(0, 3)).map((item: any, idx: number) => {
              const itemPrice = item.promo_price && item.promo_price > 0 ? item.promo_price : item.price
              const itemImg = item.image || item.image_url || '/tambli-logo.svg'
              const itemQty = Number(item.quantity) || 1
              return (
                <div
                  key={item.id || item.sku || idx}
                  className="tkn-confirmed-item-row"
                  style={{ background: '#f4f4f4', borderColor: '#e5e5e5' }}
                >
                  <div className="tkn-confirmed-item-thumb">
                    <img src={itemImg} alt={item.name} />
                  </div>
                  <div className="tkn-confirmed-item-info">
                    <strong className="tkn-confirmed-item-name" title={item.name}>{item.name}</strong>
                    <div className="tkn-confirmed-item-meta">
                      {item.sku && <span className="tkn-confirmed-item-sku">SKU: {item.sku}</span>}
                      <span className="tkn-confirmed-item-qty">Qtd: {itemQty}</span>
                    </div>
                  </div>
                  <div className="tkn-confirmed-item-price">
                    <strong className="tkn-confirmed-item-total">{money((itemPrice || 0) * itemQty)}</strong>
                    {itemQty > 1 && (
                      <span className="tkn-confirmed-item-unit">{money(itemPrice || 0)} cada</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {productItemsList.length > 3 && !expandedItems && (
            <button
              type="button"
              className="tkn-confirmed-expand-btn-footer"
              onClick={() => setExpandedItems(true)}
            >
              Ver mais {productItemsList.length - 3} {productItemsList.length - 3 === 1 ? 'produto' : 'produtos'} deste pedido ↓
            </button>
          )}
        </div>

        {/* Linha 2: Entrega Digital ou Endereço Físico com Previsão */}
        {isDigital ? (
          <div className="tkn-confirmed-row">
            <div className="tkn-confirmed-icon-wrap" style={{ background: '#ecfdf5', color: '#059669' }}>
              <Download size={20} />
            </div>
            <div className="tkn-confirmed-row-content">
              <strong className="tkn-confirmed-row-title">Entrega Digital Imediata</strong>
              <span className="tkn-confirmed-row-sub">
                Disponível para download na sua conta Tambli e enviado para {customerEmail || 'seu e-mail'}.
              </span>
            </div>
          </div>
        ) : (
          <div className="tkn-confirmed-row">
            <div className="tkn-confirmed-icon-wrap">
              <Truck size={20} />
            </div>
            <div className="tkn-confirmed-row-content">
              <strong className="tkn-confirmed-row-title">
                {detailsAvailable ? `Chegará na sua casa ${arrivalWeekday}` : 'Entrega — aguardando dados do pedido'}
              </strong>
              <span className="tkn-confirmed-row-sub">
                {formattedAddress || 'Endereço cadastrado na entrega'}
              </span>
              {customerName && (
                <span className="tkn-confirmed-row-recipient">Destinatário: {customerName}</span>
              )}
            </div>
          </div>
        )}

        {/* Linha 3: Pagamento Detalhado */}
        <div className="tkn-confirmed-row">
          <div className="tkn-confirmed-icon-wrap">
            <CheckCircle2 size={20} color="#15803d" />
          </div>
          <div className="tkn-confirmed-row-content">
            <strong className="tkn-confirmed-row-title">
              {detailsAvailable ? `${paymentApproved ? 'Você pagou' : 'Total do pedido'} ${money(total || 0)}` : 'Pagamento — aguardando dados do pedido'}
            </strong>
            <span className="tkn-confirmed-row-sub">
              {!detailsAvailable ? 'O status será exibido quando os dados estiverem disponíveis.' : paymentMethod === 'pix'
                ? (paymentApproved ? 'Com Pix Instantâneo (Aprovado na hora)' : 'Com Pix')
                : paymentMethod === 'credit_card'
                ? 'Com cartão de crédito'
                : 'Com boleto bancário'}
            </span>
          </div>
        </div>

        {/* Linha 4: Devolução / Garantia */}
        <div className="tkn-confirmed-row">
          <div className="tkn-confirmed-icon-wrap">
            <ShieldCheck size={20} />
          </div>
          <div className="tkn-confirmed-row-content">
            <strong className="tkn-confirmed-row-title">
              {isDigital ? 'Garantia com suporte técnico Tambli' : 'Devolução garantida em até 7 dias após o recebimento'}
            </strong>
            <a href={storeUrl('/ajuda')} className="tkn-confirmed-link">
              Ver políticas da loja
            </a>
          </div>
        </div>

        {/* Rodapé com botão alinhado para o lado direito */}
        <div className="tkn-confirmed-footer-actions">
          {isDigital && digitalDownloadUrl && (
            <a href={digitalDownloadUrl} target="_blank" rel="noreferrer" className="tkn-confirmed-btn-download">
              <Download size={17} /> Baixar arquivos
            </a>
          )}
          <a
            href={storeUrl(`/buscar-pedido?pedido=${encodeURIComponent(orderNumber || '')}`)}
            className="tkn-confirmed-link"
            style={{ fontSize: 14, color: '#64748b' }}
          >
            Acompanhar envio
          </a>
          <button
            type="button"
            className="tkn-confirmed-btn-pedidos"
            onClick={() => {
              if (isUserLoggedIn) {
                navigate('/pedidos')
              } else {
                navigate('/login?redirect=/pedidos')
              }
            }}
          >
            Ir para pedidos →
          </button>
        </div>
      </div>
    </div>
  )
}

/* -----------------------------------------------------------------------
   PIX SUCCESS SCREEN (PREMIUM 1:1 TEKNIX / FINTECH REDESIGN)
   ----------------------------------------------------------------------- */
function PixSuccess({
  qrCode,
  qrCodeBase64,
  orderId,
  orderNumber,
  total,
  storeUrl,
  customerEmail,
  customerName,
  address,
  shipping,
  items,
  paymentMethod = 'pix',
  isUserLoggedIn = false,
  onConfirmed
}: {
  qrCode: string
  qrCodeBase64: string
  orderId?: string
  orderNumber: string
  total?: number
  storeUrl: (path: string) => string
  customerEmail?: string
  customerName?: string
  address?: any
  shipping?: any
  items?: any[]
  paymentMethod?: string
  isUserLoggedIn?: boolean
  onConfirmed?: () => void
}) {
  const TOTAL_TIME = 1800
  const [copied, setCopied] = useState(false)
  const [timeLeft, setTimeLeft] = useState(TOTAL_TIME)
  const [localQr, setLocalQr] = useState<string>(qrCodeBase64 ? `data:image/png;base64,${qrCodeBase64}` : '')
  const [paymentApproved, setPaymentApproved] = useState(false)
  const [isExpandingLime, setIsExpandingLime] = useState(false)
  const [showConfirmedScreen, setShowConfirmedScreen] = useState(false)

  // Data e hora de expiração (Pague até DD/MM/AAAA às HH:MM)
  const expiryDate = useMemo(() => {
    const d = new Date(Date.now() + 1800 * 1000)
    const day = String(d.getDate()).padStart(2, '0')
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const year = d.getFullYear()
    const hours = String(d.getHours()).padStart(2, '0')
    const mins = String(d.getMinutes()).padStart(2, '0')
    return `${day}/${month}/${year} às ${hours}h${mins}`
  }, [])

  const triggerPaymentApproval = useCallback(() => {
    if (paymentApproved) return
    setPaymentApproved(true)
    setIsExpandingLime(true)

    if (customerEmail) {
      sendPaymentConfirmedEmail({
        customerEmail,
        customerName: customerName || 'Cliente Tambli',
        orderNumber: orderNumber || '',
        total: total || 0,
        paymentMethod: 'Pix',
        isDigital: (items || []).some((i: any) => i.product_type === 'digital'),
        digitalDownloadUrl: (items || []).find((i: any) => i.digital_download_url)?.digital_download_url
      }).catch(() => {})
    }

    setTimeout(() => {
      setShowConfirmedScreen(true)
      if (onConfirmed) onConfirmed()
    }, 900)
    setTimeout(() => {
      setIsExpandingLime(false)
    }, 1600)
  }, [paymentApproved, customerEmail, customerName, orderNumber, total, items])

  useEffect(() => {
    if (!orderId || paymentApproved) return

    let cancelled = false
    const checkPayment = async () => {
      const { data } = await supabase
        .from('store_orders')
        .select('payment_status, status')
        .eq('id', orderId)
        .maybeSingle()

      if (!cancelled && (data?.payment_status === 'approved' || data?.payment_status === 'paid' || data?.status === 'paid')) {
        triggerPaymentApproval()
      }
    }

    void checkPayment()
    const paymentTimer = window.setInterval(() => void checkPayment(), 4000)
    return () => {
      cancelled = true
      window.clearInterval(paymentTimer)
    }
  }, [orderId, paymentApproved, triggerPaymentApproval])

  useEffect(() => {
    if (paymentApproved) return
    const timer = setInterval(() => {
      setTimeLeft(prev => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [paymentApproved])

  const hours = Math.floor(timeLeft / 3600)
  const minutes = Math.floor((timeLeft % 3600) / 60)
  const seconds = timeLeft % 60
  const timeFormatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`

  const copy = () => {
    if (!qrCode) return
    navigator.clipboard.writeText(qrCode).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    })
  }

  useEffect(() => {
    if (qrCodeBase64) {
      setLocalQr(`data:image/png;base64,${qrCodeBase64}`)
      return
    }
    if (qrCode) {
      QRCode.toDataURL(qrCode, {
        width: 320,
        margin: 2,
        color: { dark: '#111111', light: '#ffffff' }
      })
        .then(url => setLocalQr(url))
        .catch(() => setLocalQr(''))
    }
  }, [qrCode, qrCodeBase64])

  const truncatedCode = qrCode ? (qrCode.length > 52 ? `${qrCode.slice(0, 48)}...` : qrCode) : ''

  if (showConfirmedScreen) {
    return (
      <OrderConfirmedSuccess
        orderNumber={orderNumber}
        orderId={orderId}
        total={total}
        storeUrl={storeUrl}
        customerName={customerName}
        customerEmail={customerEmail}
        address={address}
        shipping={shipping}
        items={items}
        paymentMethod={paymentMethod}
        isUserLoggedIn={isUserLoggedIn}
      />
    )
  }

  return (
    <div className="tkn-pix-ml-page">
      {/* Efeito Bolinha Verde Limão */}
      {typeof document !== 'undefined' && isExpandingLime && createPortal(
        <div className="tkn-pix-lime-expand-overlay" role="status" aria-live="polite">
          <div className="tkn-pix-lime-expand-ball" />
          <div className="tkn-pix-lime-expand-content">
            <div className="tkn-pix-lime-check-icon">
              <CheckCircle2 size={48} color="#111111" />
            </div>
            <span className="tkn-pix-lime-check-text">Compra Aprovada!</span>
          </div>
        </div>,
        document.body
      )}

      {/* ── HEADER VERDE LIMÃO (1:1 com a página de confirmado) ── */}
      <header className="tkn-confirmed-topbar tkn-pix-ml-header">
        <div className="tkn-confirmed-topbar-inner tkn-pix-ml-header-inner">
          <a href={storeUrl('/')} aria-label="Tambli início" className="tkn-confirmed-logo-link tkn-pix-ml-logo-link">
            <img src="/tambli-logo.svg" alt="Tambli" className="tkn-confirmed-logo tkn-pix-ml-logo" />
          </a>
          <span className="tkn-confirmed-status-pill tkn-pix-ml-header-right">
            <ShieldCheck size={16} strokeWidth={2.2} aria-hidden="true" />
            <span>Pagamento seguro</span>
          </span>
        </div>
      </header>

      {/* ── BODY ── */}
      <main className="tkn-pix-ml-body">

        {/* Card topo — valor */}
        <div className="tkn-pix-ml-top-card">
          <div className="tkn-pix-ml-coin-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="10"/>
              <path d="M12 6v2m0 8v2M9.5 9.5c0-1.1.9-2 2.5-2s2.5.9 2.5 2-1.12 2-2.5 2-2.5.9-2.5 2 .9 2 2.5 2 2.5-.9 2.5-2"/>
            </svg>
          </div>
          <p className="tkn-pix-ml-top-label">Falta pouco!</p>
          <h1 className="tkn-pix-ml-top-amount">
            Pague {total ? money(total) : 'R$ 0,00'} via Pix
          </h1>
        </div>

        {/* Card principal — QR + instruções */}
        <div className="tkn-pix-ml-main-card">
          <h2 className="tkn-pix-ml-scan-title">Escaneie o QR Code para pagar</h2>

          {/* Timer */}
          <div className="tkn-pix-ml-timer">
            <Clock size={15} />
            <span>Expira em <strong className="tkn-pix-ml-timer-val">{timeFormatted}</strong></span>
          </div>

          <ol className="tkn-pix-ml-steps-list">
            <li>1. Abra o app do seu banco e escolha Pix.</li>
            <li>2. Escaneie o código abaixo:</li>
          </ol>

          {/* QR Code */}
          <div className="tkn-pix-ml-qr-wrap">
            {localQr ? (
              <img src={localQr} alt="QR Code Pix" className="tkn-pix-ml-qr-img" />
            ) : (
              <div className="tkn-pix-ml-qr-loading">
                <RefreshCw size={26} />
                <span>Gerando QR Code…</span>
              </div>
            )}
          </div>

          {/* Informação resumida */}
          <p className="tkn-pix-ml-info-line">
            <Zap size={14} />
            <span>Pague e a aprovação é imediata.</span>
          </p>

          <hr className="tkn-pix-ml-divider" />

          {/* Código copia e cola */}
          <h3 className="tkn-pix-ml-copy-title">Pix Copia e Cola</h3>
          <p className="tkn-pix-ml-copy-desc">
            Copie o código e pague pelo app do seu banco:
          </p>

          {qrCode && (
            <div
              className={`tkn-pix-ml-code-box ${copied ? 'is-copied' : ''}`}
              onClick={copy}
              role="button"
              tabIndex={0}
              title="Clique para copiar código Pix"
            >
              <code className="tkn-pix-ml-code-text">{qrCode}</code>
              <span className="tkn-pix-ml-code-copy-icon" aria-hidden="true">
                {copied ? <Check size={16} color="#16a34a" strokeWidth={2.4} /> : <Copy size={16} />}
              </span>
            </div>
          )}

          <div className="tkn-pix-ml-actions">
            <button
              type="button"
              onClick={copy}
              className={`tkn-pix-ml-copy-btn ${copied ? 'is-copied' : ''}`}
            >
              {copied ? <><Check size={18} /> Código Pix copiado!</> : <><Copy size={18} /> Copiar código Pix</>}
            </button>
          </div>

          {/* Status */}
          <div className={`tkn-pix-ml-status ${paymentApproved ? 'is-approved' : ''}`}>
            <span className="tkn-pix-ml-status-dot" />
            <span>
              {paymentApproved
                ? 'Pagamento aprovado!'
                : 'Aguardando pagamento…'}
            </span>
          </div>

          {/* Botão dev simular */}
          <div className="tkn-pix-simular-wrap">
            <button type="button" onClick={triggerPaymentApproval} className="tkn-pix-simular-btn">
              ⚡ Simular Pagamento Aprovado
            </button>
          </div>
        </div>

      </main>
    </div>
  )
}




/* -----------------------------------------------------------------------
   BOLETO — Barcode visual SVG
   ----------------------------------------------------------------------- */
function BarcodeVisual({ code }: { code: string }) {
  const clean = (code.replace(/[^0-9]/g, '') || '12345678901234').repeat(3)
  const bars: { w: number; gap: number }[] = []
  for (let i = 0; i < 96; i++) {
    const d = parseInt(clean[i % clean.length] || '5', 10)
    const thick = d >= 7
    bars.push({ w: thick ? 3 : 1, gap: thick ? 4 : d % 2 === 0 ? 3 : 2 })
  }
  const totalW = bars.reduce((s, b) => s + b.w + b.gap, 0)
  return (
    <svg viewBox={`0 0 ${totalW} 56`} className="tkn-barcode-svg" role="img" aria-label="Código de barras">
      {bars.reduce<{ els: any[]; x: number }>(
        ({ els, x }, b, i) => { els.push(<rect key={i} x={x} y={0} width={b.w} height={56} fill="#111" />); return { els, x: x + b.w + b.gap } },
        { els: [], x: 0 }
      ).els}
    </svg>
  )
}

function BoletoSuccess({
  ticketUrl,
  digitableLine,
  orderNumber,
  total,
  storeUrl,
  customerName,
  customerEmail,
  customerDoc
}: {
  ticketUrl: string
  digitableLine: string
  orderNumber: string
  total?: number
  storeUrl: (path: string) => string
  customerName?: string
  customerEmail?: string
  customerDoc?: string
}) {
  const [copied, setCopied] = useState(false)
  const [showModal, setShowModal] = useState(false)

  const dueDate = (() => {
    const d = new Date()
    let bd = 0
    while (bd < 3) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) bd++ }
    return d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
  })()

  const formattedLine = digitableLine || '23793.38029 60600.421923 57006.333306 7 15660000002000'

  const copy = () => {
    navigator.clipboard.writeText(formattedLine.replace(/\s+/g, '')).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    })
  }

  return (
    <>
      <div className="tkn-mp-card">
        {/* ── Botão superior de Abrir / Imprimir Boleto Bancário ── */}
        <div className="tkn-mp-boleto-top-btn-wrap">
          <button
            type="button"
            className="tkn-mp-btn-dark-print"
            onClick={() => setShowModal(true)}
          >
            <ExternalLink size={16} />
            <span>Abrir / Imprimir Boleto Bancário</span>
          </button>
        </div>

        {/* ── Linha digitável ── */}
        <div className="tkn-mp-copia-cola-block">
          <div className="tkn-mp-section-header">
            <span className="tkn-mp-header-title">LINHA DIGITÁVEL</span>
            <span className="tkn-mp-header-sub">COPIE PARA PAGAR NO APLICATIVO BANCÁRIO</span>
          </div>

          <div className="tkn-mp-code-box">
            <div className="tkn-mp-code-inner" style={{ textAlign: 'center', padding: '10px 12px' }}>
              <code style={{ fontSize: 13, fontWeight: 500, letterSpacing: '0.3px' }}>{formattedLine}</code>
            </div>

            <button
              type="button"
              className={`tkn-mp-btn-blue ${copied ? 'is-copied' : ''}`}
              onClick={copy}
            >
              {copied ? (
                <>
                  <Check size={18} />
                  <span>Código copiado!</span>
                </>
              ) : (
                <>
                  <Copy size={18} />
                  <span>Copiar Linha Digitável</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* ── Aviso discreto de e-mail ── */}
        {customerEmail && (
          <div className="tkn-mp-email-notice">
            <Mail size={16} />
            <span>Enviamos o boleto e a linha digitável para <strong>{customerEmail}</strong></span>
          </div>
        )}

        {/* ── Informações Importantes (Passo a passo com círculos azuis 1, 2, 3) ── */}
        <div className="tkn-mp-steps-card">
          <h3 className="tkn-mp-steps-title">INFORMAÇÕES IMPORTANTES:</h3>
          <div className="tkn-mp-step-row">
            <span className="tkn-mp-step-num">1</span>
            <div className="tkn-mp-step-texts">
              <strong>Pague onde preferir</strong>
              <p>Qualquer banco, lotérica ou internet banking</p>
            </div>
          </div>
          <div className="tkn-mp-step-row">
            <span className="tkn-mp-step-num">2</span>
            <div className="tkn-mp-step-texts">
              <strong>Prazo de compensação</strong>
              <p>Compensa em até 2 dias úteis após o pagamento</p>
            </div>
          </div>
          <div className="tkn-mp-step-row">
            <span className="tkn-mp-step-num">3</span>
            <div className="tkn-mp-step-texts">
              <strong>Envio garantido</strong>
              <p>Seus produtos ficam reservados durante o prazo</p>
            </div>
          </div>
        </div>

        {/* ── Footer ── */}
        <div className="tkn-mp-footer">
          <a href={storeUrl('/pedidos')} className="tkn-mp-btn-orders">
            Acompanhar Meus Pedidos
          </a>
          <a href={storeUrl('/ajuda')} className="tkn-mp-link-help">
            Dúvidas sobre o boleto? Fale conosco
          </a>
        </div>
      </div>

      {/* ── Modal Oficial de Impressão do Boleto TEKNIX ── */}
      {showModal && (
        <div className="tkn-boleto-modal-overlay" onClick={() => setShowModal(false)}>
          <div className="tkn-boleto-modal-content" onClick={e => e.stopPropagation()}>
            <div className="tkn-boleto-modal-header">
              <div className="tkn-boleto-modal-title">
                <FileText size={18} />
                <span>Boleto Bancário — Pedido #{orderNumber}</span>
              </div>
              <div className="tkn-boleto-modal-actions">
                <button
                  type="button"
                  className="tkn-btn-modal-print"
                  onClick={() => window.print()}
                >
                  <Printer size={15} />
                  <span>Imprimir / Salvar PDF</span>
                </button>
                <button
                  type="button"
                  className="tkn-btn-modal-close"
                  onClick={() => setShowModal(false)}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Documento do Boleto (Padrão Bancário Oficial) */}
            <div className="tkn-boleto-printable-slip" id="printable-boleto">
              <div className="tkn-b-slip-bank-header">
                <div className="tkn-b-slip-bank-logo">
                  <strong>Tambli</strong>
                </div>
                <div className="tkn-b-slip-bank-code">237-2</div>
                <div className="tkn-b-slip-digitable">{formattedLine}</div>
              </div>

              <table className="tkn-b-slip-table">
                <tbody>
                  <tr>
                    <td colSpan={5} className="tkn-b-td">
                      <span className="tkn-b-label">Local de Pagamento</span>
                      <span className="tkn-b-val">Pagável em qualquer banco ou casa lotérica até o vencimento</span>
                    </td>
                    <td className="tkn-b-td tkn-b-highlight">
                      <span className="tkn-b-label">Vencimento</span>
                      <span className="tkn-b-val"><strong>{dueDate}</strong></span>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={5} className="tkn-b-td">
                      <span className="tkn-b-label">Beneficiário</span>
                      <span className="tkn-b-val">TAMBLI EQUIPAMENTOS E TECNOLOGIA LTDA — CNPJ 52.040.005/0001-08</span>
                    </td>
                    <td className="tkn-b-td">
                      <span className="tkn-b-label">Agência / Código Beneficiário</span>
                      <span className="tkn-b-val">3380 / 0606004-2</span>
                    </td>
                  </tr>
                  <tr>
                    <td className="tkn-b-td">
                      <span className="tkn-b-label">Data Documento</span>
                      <span className="tkn-b-val">{new Date().toLocaleDateString('pt-BR')}</span>
                    </td>
                    <td className="tkn-b-td">
                      <span className="tkn-b-label">Nº Documento</span>
                      <span className="tkn-b-val">{orderNumber}</span>
                    </td>
                    <td className="tkn-b-td">
                      <span className="tkn-b-label">Espécie Doc.</span>
                      <span className="tkn-b-val">DM</span>
                    </td>
                    <td className="tkn-b-td">
                      <span className="tkn-b-label">Aceite</span>
                      <span className="tkn-b-val">N</span>
                    </td>
                    <td className="tkn-b-td">
                      <span className="tkn-b-label">Data Processamento</span>
                      <span className="tkn-b-val">{new Date().toLocaleDateString('pt-BR')}</span>
                    </td>
                    <td className="tkn-b-td tkn-b-highlight">
                      <span className="tkn-b-label">Valor do Documento</span>
                      <span className="tkn-b-val"><strong>{total ? money(total) : 'R$ 0,00'}</strong></span>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={5} rowSpan={2} className="tkn-b-td tkn-b-instructions">
                      <span className="tkn-b-label">Instruções de Responsabilidade do Beneficiário</span>
                      <p className="tkn-b-inst-p">• Não receber após 15 dias do vencimento.</p>
                      <p className="tkn-b-inst-p">• Pagável em qualquer agência bancária, aplicativo ou casa lotérica.</p>
                      <p className="tkn-b-inst-p">• Pedido #{orderNumber} — Loja Tambli.</p>
                    </td>
                    <td className="tkn-b-td">
                      <span className="tkn-b-label">(-) Desconto / Abatimento</span>
                      <span className="tkn-b-val">-</span>
                    </td>
                  </tr>
                  <tr>
                    <td className="tkn-b-td">
                      <span className="tkn-b-label">(=) Valor Cobrado</span>
                      <span className="tkn-b-val"><strong>{total ? money(total) : 'R$ 0,00'}</strong></span>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={6} className="tkn-b-td tkn-b-payer">
                      <span className="tkn-b-label">Pagador</span>
                      <span className="tkn-b-val">
                        <strong>{customerName || 'Cliente Tambli'}</strong>
                        {customerDoc ? ` — CPF/CNPJ: ${customerDoc}` : ''}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="tkn-b-slip-barcode-area">
                <BarcodeVisual code={formattedLine.replace(/\D/g, '') || orderNumber} />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function formatExpiry(value: string) {
  const v = value.replace(/\D/g, '').slice(0, 4)
  if (v.length <= 2) return v
  return v.slice(0, 2) + '/' + v.slice(2)
}

function isValidCpf(value: string) {
  const digits = value.replace(/\D/g, '')
  if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) return false

  let sum = 0
  for (let index = 0; index < 9; index += 1) sum += Number(digits[index]) * (10 - index)
  let check = (sum * 10) % 11
  if (check === 10) check = 0
  if (check !== Number(digits[9])) return false

  sum = 0
  for (let index = 0; index < 10; index += 1) sum += Number(digits[index]) * (11 - index)
  check = (sum * 10) % 11
  if (check === 10) check = 0
  return check === Number(digits[10])
}

function isValidCardNumber(value: string) {
  const digits = value.replace(/\D/g, '')
  if (digits.length < 13 || digits.length > 19) return false

  let sum = 0
  let shouldDouble = false
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let digit = Number(digits[index])
    if (shouldDouble) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
    shouldDouble = !shouldDouble
  }
  return sum % 10 === 0
}

function isValidCardExpiry(value: string) {
  if (!/^\d{2}\/\d{2}$/.test(value)) return false
  const [month, year] = value.split('/').map(Number)
  if (month < 1 || month > 12) return false
  const today = new Date()
  const expiry = new Date(2000 + year, month, 0, 23, 59, 59)
  return expiry >= today
}

/* -----------------------------------------------------------------------
   CREDIT CARD FIELDS
   ----------------------------------------------------------------------- */
interface CardFieldsProps {
  onToken: (token: string, brand: string, installments: number) => void
  onError: (msg: string) => void
  onValidityChange: (valid: boolean) => void
  total: number
  busy: boolean
  maxInstallments?: number
}
function CardFields({ onToken, onError, onValidityChange, total, busy, maxInstallments = 12 }: CardFieldsProps) {
  const [cardNumber, setCardNumber] = useState('')
  const [cardName, setCardName] = useState('')
  const [expiry, setExpiry] = useState('')
  const [cvv, setCvv] = useState('')
  const [docNumber, setDocNumber] = useState('')
  const [installments, setInstallments] = useState(1)
  const [tokenizing, setTokenizing] = useState(false)
  const [docError, setDocError] = useState('')
  const [touched, setTouched] = useState({ number: false, name: false, expiry: false, cvv: false, document: false })
  const mpRef = useRef<any>(null)

  useEffect(() => {
    loadMercadoPagoSdk(MP_PUBLIC_KEY)
      .then(mp => { mpRef.current = mp })
      .catch(err => {
        console.warn('[checkout] Aviso ao carregar Mercado Pago SDK:', err)
      })
  }, [])

  const brand = detectCardBrand(cardNumber)
  const cardNumberValid = isValidCardNumber(cardNumber)
  const cardNameValid = cardName.trim().length >= 3
  const expiryValid = isValidCardExpiry(expiry)
  const cvvValid = /^\d{brand === 'amex' ? 4 : 3}$/.test(cvv)
  const documentValid = isValidCpf(docNumber)
  const cardFormValid = cardNumberValid && cardNameValid && expiryValid && cvvValid && documentValid

  useEffect(() => {
    onValidityChange(cardFormValid)
  }, [cardFormValid, onValidityChange])

  const handleTokenize = async () => {
    const [month, year] = (expiry || '').split('/')
    if (!cardFormValid) {
      setTouched({ number: true, name: true, expiry: true, cvv: true, document: true })
      if (!cardNumberValid) onError('Informe um número de cartão válido.')
      else if (!cardNameValid) onError('Informe o nome impresso no cartão.')
      else if (!expiryValid) onError('Informe uma validade futura.')
      else if (!cvvValid) onError('Informe um CVV válido.')
      else onError('Confira o CPF do titular do cartão.')
      return
    }
    setDocError('')
    setTokenizing(true)
    try {
      let mp = mpRef.current
      if (!mp) {
        mp = await loadMercadoPagoSdk(MP_PUBLIC_KEY)
        mpRef.current = mp
      }
      if (!mp) throw new Error('Não foi possível conectar com o Mercado Pago. Verifique sua conexão e tente novamente.')

      const cleanMonth = month.trim().padStart(2, '0')
      const cleanYear = year.trim().length === 2 ? '20' + year.trim() : year.trim()

      const token = await mp.createCardToken({
        cardNumber: cardNumber.replace(/\s/g, ''),
        cardholderName: cardName.trim().toUpperCase(),
        cardExpirationMonth: cleanMonth,
        cardExpirationYear: cleanYear,
        securityCode: cvv.trim(),
        identificationType: 'CPF',
        identificationNumber: docNumber.replace(/\D/g, '')
      })
      if (!token?.id) throw new Error('Falha ao tokenizar o cartão. Verifique se os dados estão corretos.')
      onToken(token.id, brand, installments)
    } catch (err: any) {
      console.error('[checkout] Erro createCardToken:', err)
      onError(err.message || 'Erro ao processar cartão.')
    } finally {
      setTokenizing(false)
    }
  }

  // Expose tokenize via data attribute so parent can trigger via submit
  useEffect(() => {
    const el = document.getElementById('tkn-card-tokenize-btn')
    if (el) (el as any)._trigger = handleTokenize
  })

  return (
    <div className="tkn-card-fields">
      <div className="tkn-card-brand-row">
        <CreditCard size={18} />
        <span className="tkn-card-brand-name">{brand.toUpperCase()}</span>
      </div>
      <div className="tkn-checkout-fields">
        <label className="tkn-checkout-wide">
          Número do cartão
          <input
            type="text"
            inputMode="numeric"
            autoComplete="cc-number"
            value={cardNumber}
            onChange={e => setCardNumber(formatCardNumber(e.target.value))}
            onBlur={() => setTouched(current => ({ ...current, number: true }))}
            placeholder="0000 0000 0000 0000"
            maxLength={19}
            aria-invalid={touched.number && !cardNumberValid}
            className={touched.number && cardNumber ? (cardNumberValid ? 'is-valid' : 'is-invalid') : undefined}
          />
          {touched.number && cardNumber && <span className={cardNumberValid ? 'tkn-checkout-field-valid' : 'tkn-checkout-field-error'}>{cardNumberValid ? 'Número do cartão válido.' : 'Número do cartão inválido.'}</span>}
        </label>
        <label className="tkn-checkout-wide">
          Nome impresso no cartão
          <input
            type="text"
            autoComplete="cc-name"
            value={cardName}
            onChange={e => setCardName(e.target.value)}
            onBlur={() => setTouched(current => ({ ...current, name: true }))}
            placeholder="NOME COMO NO CARTÃO"
            aria-invalid={touched.name && !cardNameValid}
            className={touched.name && cardName ? (cardNameValid ? 'is-valid' : 'is-invalid') : undefined}
          />
          {touched.name && cardName && !cardNameValid && <span className="tkn-checkout-field-error">Informe o nome impresso no cartão.</span>}
        </label>
        <label>
          Validade
          <input
            type="text"
            inputMode="numeric"
            autoComplete="cc-exp"
            value={expiry}
            onChange={e => setExpiry(formatExpiry(e.target.value))}
            onBlur={() => setTouched(current => ({ ...current, expiry: true }))}
            placeholder="MM/AA"
            maxLength={5}
            aria-invalid={touched.expiry && !expiryValid}
            className={touched.expiry && expiry ? (expiryValid ? 'is-valid' : 'is-invalid') : undefined}
          />
          {touched.expiry && expiry && !expiryValid && <span className="tkn-checkout-field-error">Informe uma validade futura.</span>}
        </label>
        <label>
          CVV
          <input
            type="text"
            inputMode="numeric"
            autoComplete="cc-csc"
            value={cvv}
            onChange={e => setCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
            onBlur={() => setTouched(current => ({ ...current, cvv: true }))}
            placeholder="000"
            maxLength={4}
            aria-invalid={touched.cvv && !cvvValid}
            className={touched.cvv && cvv ? (cvvValid ? 'is-valid' : 'is-invalid') : undefined}
          />
          {touched.cvv && cvv && !cvvValid && <span className="tkn-checkout-field-error">Informe um CVV válido.</span>}
        </label>
        <label className="tkn-checkout-wide">
          CPF do titular do cartão
          <input
            type="text"
            inputMode="numeric"
            value={docNumber}
            onChange={e => {
              setDocNumber(e.target.value.replace(/\D/g, '').slice(0, 11))
              setDocError('')
            }}
            onBlur={() => setTouched(current => ({ ...current, document: true }))}
            placeholder="00000000000"
            maxLength={11}
            aria-invalid={(touched.document && !documentValid) || Boolean(docError)}
            className={touched.document && docNumber ? (documentValid ? 'is-valid' : 'is-invalid') : (docError ? 'is-invalid' : undefined)}
          />
          {(docError || (touched.document && docNumber && !documentValid)) && <span className="tkn-checkout-field-error" role="alert">{docError || 'Informe um CPF válido com 11 números.'}</span>}
        </label>
        <label className="tkn-checkout-wide">
          Parcelas
          <select value={installments} onChange={e => setInstallments(Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6, 10, 12].filter(n => n <= (maxInstallments || 12)).map(n => (
              <option key={n} value={n}>
                {n}x {money(total / n)}{n === 1 ? ' sem juros' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      {/* Hidden trigger button — parent calls _trigger() on submit */}
      <button
        id="tkn-card-tokenize-btn"
        type="button"
        style={{ display: 'none' }}
        onClick={handleTokenize}
        disabled={tokenizing || busy}
      />
    </div>
  )
}

/* -----------------------------------------------------------------------
   MAIN CHECKOUT PAGE
   ----------------------------------------------------------------------- */
export default function Checkout() {
  const params = useParams<{ code?: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const urlCode = params.code || searchParams.get('product') || searchParams.get('sku') || searchParams.get('code') || ''

  const { items, totalPrice, clearCart, addToCart } = useCart()
  const [orderedItems, setOrderedItems] = useState<CartItem[]>([])
  const [loadingProduct, setLoadingProduct] = useState(false)
  const { user, loading: authLoading, signOut } = useAuth()
  const [address, setAddress] = useState(emptyAddress)
  const [draft, setDraft] = useState(() => {
    try {
      const savedCep = typeof window !== 'undefined' ? (localStorage.getItem('tambli_user_cep') || localStorage.getItem('teknix_user_cep')) : null
      if (savedCep && savedCep.replace(/\D/g, '').length === 8) {
        return { ...emptyAddress, zipCode: savedCep }
      }
    } catch {}
    return emptyAddress
  })
  const [editingAddress, setEditingAddress] = useState(true)
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [taxDoc, setTaxDoc] = useState('')
  const [taxType, setTaxType] = useState<'CPF' | 'CNPJ'>('CPF')
  const [company, setCompany] = useState('')
  const [loadingCnpj, setLoadingCnpj] = useState(false)
  const [accountName, setAccountName] = useState('')
  const [payment, setPayment] = useState<'pix' | 'credit_card' | 'boleto'>('pix')
  const [paymentSettings, setPaymentSettings] = useState({
    enable_pix: true,
    pix_discount_percent: 5,
    enable_credit_card: true,
    enable_boleto: false,
    max_installments: 12,
    active_gateway: 'mercado_pago'
  })
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null)
  const [couponCode, setCouponCode] = useState('')
  const [couponNotice, setCouponNotice] = useState('')
  const [couponOpen, setCouponOpen] = useState(false)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [error, setError] = useState('')
  const [loadNotice, setLoadNotice] = useState('')
  const [cepNotice, setCepNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [checkoutLoadingMessage, setCheckoutLoadingMessage] = useState('Preparando tudo para sua compra')

  // Shipping logic
  const [shippingOptions, setShippingOptions] = useState<MelhorEnvioQuote[]>([])
  const [selectedShipping, setSelectedShipping] = useState<MelhorEnvioQuote | null>(null)
  const [loadingShipping, setLoadingShipping] = useState(false)
  const [showAllShipping, setShowAllShipping] = useState(false)

  // Real-time payment settings sync (Supabase + BroadcastChannel + window focus)
  useEffect(() => {
    let mounted = true

    const loadSettings = async () => {
      try {
        const { data, error } = await supabase
          .from('store_payment_settings')
          .select('enable_pix, pix_discount_percent, enable_credit_card, enable_boleto, max_installments')
          .eq('id', 'default')
          .maybeSingle()

        if (!mounted) return
        if (error) {
          console.warn('[checkout] Configurações de pagamento indisponíveis; usando os padrões.', error.message)
          return
        }
        if (data) {
          setPaymentSettings(current => ({ ...current, ...data }))
        }
      } catch (err) {
        console.warn('[checkout] Erro ao carregar configurações de pagamento:', err)
      }
    }

    loadSettings()

    // 1. Supabase Postgres Realtime
    const channel = supabase
      .channel('store_payment_settings_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'store_payment_settings' },
        (payload: any) => {
          if (!mounted) return
          if (payload.new) {
            setPaymentSettings(current => ({ ...current, ...payload.new }))
          }
        }
      )
      .subscribe()

    // 2. Cross-tab / Cross-window sync via BroadcastChannel
    let bc: BroadcastChannel | null = null
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        bc = new BroadcastChannel('tkn_payment_settings_sync')
        bc.onmessage = (event) => {
          if (!mounted) return
          if (event.data?.settings || event.data?.enable_pix !== undefined) {
            setPaymentSettings(current => ({ ...current, ...(event.data.settings || event.data) }))
          } else {
            loadSettings()
          }
        }
      }
    } catch {}

    // 3. Sync on tab focus
    const onFocus = () => {
      loadSettings()
    }
    window.addEventListener('focus', onFocus)

    return () => {
      mounted = false
      supabase.removeChannel(channel)
      bc?.close()
      window.removeEventListener('focus', onFocus)
    }
  }, [])

  const [complete, setComplete] = useState<CreatedOrderResult | null>(null)
  const [pixFlowStage, setPixFlowStage] = useState<'idle' | 'preparing' | 'almost' | 'confirming'>('idle')
  const [cardFlowStage, setCardFlowStage] = useState<'analysing' | 'card' | 'waiting' | 'approved' | 'declined' | null>(null)
  const [cardPaymentOutcome, setCardPaymentOutcome] = useState<'approved' | 'declined' | null>(null)
  const [pendingCardResult, setPendingCardResult] = useState<CreatedOrderResult | null>(null)
  // Card tokenization state (set by CardFields component via callback)
  const [cardToken, setCardToken] = useState('')
  const [cardBrand, setCardBrand] = useState('')
  const [cardInstallments, setCardInstallments] = useState(1)
  const [cardReady, setCardReady] = useState(false)
  const [cardFormValid, setCardFormValid] = useState(false)
  const [checkoutStep, setCheckoutStep] = useState('')
  const [directItem, setDirectItem] = useState<any>(null)

  // ── Helper: efeito bolinha verde que expande a tela inteira (DOM direto, funciona em qualquer render) ──
  const showCircleEffect = (duration = 4000): Promise<void> =>
    new Promise(resolve => {
      const id = 'ckout-circle-fx'
      let el = document.getElementById(id) as HTMLDivElement | null
      if (!el) {
        el = document.createElement('div')
        el.id = id
        document.body.appendChild(el)
      }
      el.className = 'ckout-circle-reveal-overlay'
      el.innerHTML = '<div class="ckout-expanding-circle"></div><div class="ckout-circle-content"><span class="tambli-loader tambli-loader--compact" aria-hidden="true"><span class="tambli-loader__mark" style="width:42px;height:42px"><svg class="tambli-loader__svg" viewBox="0 0 80 80" focusable="false"><defs><radialGradient id="checkout-loader-blue" cx="76%" cy="18%" r="95%"><stop offset="0" stop-color="#1748D8"/><stop offset=".24" stop-color="#3972F2"/><stop offset=".57" stop-color="#8FB4FF"/><stop offset="1" stop-color="#DAE7FF"/></radialGradient></defs><path class="tambli-loader__arc" style="opacity:1;stroke-dasharray:none;stroke-dashoffset:0;stroke:url(#checkout-loader-blue)" d="M 68.2 46.8 A 29 29 0 1 1 60.5 19.5"/></svg></span></span><span class="ckout-circle-label">Estamos preparando</span></div>'
      el.style.display = 'flex'
      window.requestAnimationFrame(() => el?.classList.add('is-active'))
      const secondStage = window.setTimeout(() => {
        const label = el?.querySelector('.ckout-circle-label')
        if (label) label.textContent = 'Seu QR Code!'
      }, duration / 2)
      window.setTimeout(() => {
        window.clearTimeout(secondStage)
        const cleanup = document.getElementById('ckout-circle-fx')
        if (cleanup) { cleanup.style.display = 'none'; cleanup.replaceChildren() }
        resolve()
      }, duration)
    })

  const isPlayDomain = typeof window !== 'undefined' && (
    window.location.hostname.startsWith('play.') || 
    window.location.hostname === 'play.tambli.com.br' ||
    window.location.hostname === 'play.tamblibrasil.com.br' ||
    window.location.hostname === 'play.teknixbrasil.com.br'
  )
  const storeUrl = (path: string) => isPlayDomain ? `https://tambli.com.br${path}` : path

  // 0. Restaura itens da URL caso tenha sido passado ?cart=
  useEffect(() => {
    const cartParam = searchParams.get('cart')
    if (cartParam) {
      try {
        const parsed = JSON.parse(cartParam)
        if (Array.isArray(parsed) && parsed.length > 0 && items.length === 0) {
          parsed.forEach((it: any) => addToCart(it))
        }
      } catch (e) {
        console.warn('Erro ao restaurar carrinho do parâmetro url:', e)
      }
    }
  }, [searchParams, items.length, addToCart])

  // 1. Sincronização automática do produto pela URL específica (ex: play.teknixbrasil.com.br/:code ou /checkout/:code)
  useEffect(() => {
    if (!urlCode) {
      setDirectItem(null)
      return
    }

    const decoded = decodeURIComponent(urlCode).trim()
    const isCartSession = decoded.toLowerCase() === 'sacola' || 
      decoded.toLowerCase() === 'carrinho' || 
      decoded.toLowerCase() === 'pedido' || 
      /^\d{6,14}$/.test(decoded) || 
      decoded.toLowerCase().startsWith('cart_')

    if (isCartSession) {
      setDirectItem(null)
      setLoadingProduct(false)
      return
    }

    // Se já estiver no carrinho, isola o item diretamente para este checkout
    const inCart = items.find(
      i => (i.sku && i.sku.toLowerCase() === decoded.toLowerCase()) ||
           (i.id && i.id.toLowerCase() === decoded.toLowerCase()) ||
           ((i as any).slug && (i as any).slug.toLowerCase() === decoded.toLowerCase())
    )
    if (inCart) {
      setDirectItem(inCart)
      return
    }

    let cancelled = false
    setLoadingProduct(true)

    async function loadProductOrOrder() {
      // 1a. Verifica se é um código de pedido existente
      const isOrderLike = decoded.startsWith('TKX-') || decoded.startsWith('TK-') || decoded.startsWith('#TK-')
      if (isOrderLike) {
        try {
          const { data: ord } = await supabase
            .from('store_orders')
            .select('*, store_order_items(*)')
            .or(`order_number.eq.${decoded},order_number.eq.#${decoded},id.eq.${decoded}`)
            .maybeSingle()
          if (!cancelled && ord) {
            const ordItems = (ord.store_order_items || []).map((it: any) => ({
              id: it.id || it.product_id,
              name: it.name || it.product_name || 'Produto Tambli',
              sku: it.sku || it.product_sku,
              price: Number(it.price || 0),
              quantity: Number(it.quantity || 1),
              image: it.image || it.image_url || '/tambli-logo.svg'
            }))
            if (ordItems.length) setOrderedItems(ordItems)
            // ── Efeito de entrada: bolinha verde expande por 4s antes de exibir o QR ──
            await showCircleEffect(4000)
            if (cancelled) return
            setComplete({
              success: true,
              orderId: ord.id,
              orderNumber: ord.order_number,
              total: Number(ord.total || 0),
              qrCode: ord.pix_qr_code || ord.qr_code || '00020126490014br.gov.bcb.pix0127alisonthiago@teknixbrasil.com.br5204000053039865802BR5920TEKNIX BRASIL LTDA6009SAO PAULO62070503***6304',
              qrCodeBase64: ord.pix_qr_code_base64 || ord.qr_code_base64 || '',
            })
            setLoadingProduct(false)
            return
          }
        } catch (e) {
          // segue para produto
        }
      }

      // 1b. Busca produto no catálogo
      try {
        let p = await getProductBySku(decoded)
        if (!p) p = await getProductById(decoded)
        if (cancelled) return

        if (p) {
          const isolated = {
            id: p.id,
            name: p.name,
            sku: p.sku || p.id,
            price: p.price || 0,
            promo_price: p.promo_price || undefined,
            commerce: p.commerce,
            image: p.image_url || (p.images && p.images[0]) || '',
            quantity: 1,
            stock: p.stock || 0
          }
          setDirectItem(isolated)
        } else if (decoded.startsWith('TKX-') || decoded.startsWith('TK-')) {
          // Fallback de demonstração para código de produto informado pelo usuário
          setDirectItem({
            id: decoded,
            name: 'Hollyland Microfone Sem Fio Duplo Lark M2 Usb-c Para iPhone Cor Preto',
            sku: decoded,
            price: 819.79,
            promo_price: undefined,
            image: 'https://ykgprfzfnffooqmfbeox.supabase.co/storage/v1/object/public/media/products/images/1789769468372_dmkg1.png',
            quantity: 1,
            stock: 10,
            product_type: 'physical'
          })
        }
      } catch (err) {
        console.warn('[checkout] Falha ao carregar produto por código:', err)
      } finally {
        if (!cancelled) setLoadingProduct(false)
      }
    }

    loadProductOrOrder()
    return () => { cancelled = true }
  }, [urlCode, items])

  const activeItems = useMemo(() => directItem ? [directItem] : items, [directItem, items])
  const isOrderPurelyDigital = useMemo(() => {
    if (!activeItems.length) return false
    return activeItems.every(item => {
      const type = String(item.product_type || (item as any).type || (item as any).store_meta?.product_type || '').toLowerCase()
      const isDig = Boolean((item as any).is_digital || (item as any).digital)
      return type === 'digital' || type === 'servico' || type === 'service' || isDig
    })
  }, [activeItems])

  const activeTotalPrice = directItem
    ? (directItem.promo_price && directItem.promo_price > 0 ? directItem.promo_price : directItem.price) * directItem.quantity
    : totalPrice

  // Determina percentual do Pix por produto ou global da loja
  const getProductPixPercent = (item: any) => {
    const pDisc = item?.commerce?.pixDiscountPercent
    if (typeof pDisc === 'number' && pDisc > 0) return pDisc
    return Number(paymentSettings.pix_discount_percent || 0)
  }

  const effectivePixPercent = useMemo(() => {
    if (activeItems.length === 0) return Number(paymentSettings.pix_discount_percent || 0)
    const firstItemPercent = getProductPixPercent(activeItems[0])
    return firstItemPercent > 0 ? firstItemPercent : Number(paymentSettings.pix_discount_percent || 0)
  }, [activeItems, paymentSettings.pix_discount_percent])

  const pixDiscountAmount = useMemo(() => {
    if (payment !== 'pix') return 0
    return activeItems.reduce((acc, item) => {
      const unitPrice = item.promo_price && item.promo_price > 0 ? item.promo_price : item.price
      const itemPercent = getProductPixPercent(item)
      const discount = Math.round((unitPrice * item.quantity * (itemPercent / 100)) * 100) / 100
      return acc + discount
    }, 0)
  }, [payment, activeItems, paymentSettings.pix_discount_percent])

  const shippingCost = isOrderPurelyDigital ? 0 : (selectedShipping ? Number(selectedShipping.price) : 0)
  const baseTotal = Math.max(0, activeTotalPrice + shippingCost - (coupon?.discount || 0))
  const total = Math.max(0, Math.round((baseTotal - pixDiscountAmount) * 100) / 100)

  const availablePayments = [
    {
      id: 'pix' as const,
      name: 'Pix',
      detail: effectivePixPercent > 0
        ? `Pagamento instantâneo com ${effectivePixPercent}% de desconto à vista`
        : 'Pagamento instantâneo com QR Code',
      icon: pixIcon,
      enabled: paymentSettings.enable_pix
    },
    {
      id: 'credit_card' as const,
      name: 'Cartão de crédito',
      detail: `Parcelamento em até ${paymentSettings.max_installments || 12}x`,
      icon: creditIcon,
      enabled: paymentSettings.enable_credit_card
    },
    {
      id: 'boleto' as const,
      name: 'Boleto bancário',
      detail: 'Vencimento em 3 dias úteis',
      icon: boletoIcon,
      enabled: paymentSettings.enable_boleto
    }
  ].filter(method => method.enabled)

  useEffect(() => {
    if (availablePayments.length > 0 && !availablePayments.some(method => method.id === payment)) {
      setPayment(availablePayments[0].id)
      setCardReady(false)
      setCardToken('')
    }
  }, [paymentSettings.enable_pix, paymentSettings.enable_credit_card, paymentSettings.enable_boleto, payment, availablePayments.length])

  useEffect(() => {
    if (isOrderPurelyDigital) {
      setShippingOptions([])
      setSelectedShipping(null)
      setLoadingShipping(false)
      return
    }
    const currentCep = editingAddress ? draft.zipCode : address.zipCode
    const cleanCep = currentCep?.replace(/\D/g, '')
    if (cleanCep?.length === 8) {
      const timer = setTimeout(() => {
        setLoadingShipping(true)
        calculateMelhorEnvioQuote(cleanCep, activeItems, 0)
          .then(quotes => {
            setShippingOptions(quotes)
            // Preserve user selection if it still exists in the new quotes, otherwise keep null so user must choose
            setSelectedShipping(prev => {
              if (!prev) return null
              const match = quotes.find(q => q.id === prev.id)
              return match || null
            })
          })
          .catch(err => {
            console.error('[checkout] Falha ao calcular frete:', err)
            setShippingOptions([])
            setSelectedShipping(null)
          })
          .finally(() => setLoadingShipping(false))
      }, 400)
      return () => clearTimeout(timer)
    } else {
      setShippingOptions([])
      setSelectedShipping(null)
      setLoadingShipping(false)
    }
  }, [editingAddress ? draft.zipCode : address.zipCode, activeItems.length, directItem?.id, items.length])

  // 2. Garante que a URL SEMPRE exiba o código correto (sem /checkout no play.teknixbrasil.com.br)
  useEffect(() => {
    if (!urlCode) {
      if (activeItems.length === 1) {
        const singleCode = activeItems[0].sku || activeItems[0].id
        if (singleCode) {
          const dest = isPlayDomain ? `/${encodeURIComponent(singleCode)}` : `/checkout/${encodeURIComponent(singleCode)}`
          navigate(dest, { replace: true })
        }
      } else if (activeItems.length > 1) {
        const cartCode = getCartSessionCode()
        const dest = isPlayDomain ? `/${cartCode}` : `/checkout/${cartCode}`
        navigate(dest, { replace: true })
      }
    }
  }, [urlCode, activeItems, navigate, isPlayDomain])

  // 3. Normaliza URLs com query param para o formato correto
  useEffect(() => {
    const qCode = searchParams.get('product') || searchParams.get('sku') || searchParams.get('code')
    if (qCode && !params.code) {
      const dest = isPlayDomain ? `/${encodeURIComponent(qCode)}` : `/checkout/${encodeURIComponent(qCode)}`
      navigate(dest, { replace: true })
    }
  }, [searchParams, params.code, navigate, isPlayDomain])

  useEffect(() => {
    let active = true
    if (!user) return
    setLoading(true)
    setEmail(user.email || '')
    Promise.all([getAddressesByUserId(user.id), getCustomerByUserId(user.id)])
      .then(([addresses, customer]) => {
        if (!active) return
        const saved = addresses[0]
        const name = customer?.name || user.user_metadata?.name || ''
        const value = saved ? { name: saved.recipient_name || name, street: saved.street, number: saved.number, complement: saved.complement || '', neighborhood: saved.neighborhood, city: saved.city, state: saved.state, zipCode: saved.zip_code } : { ...emptyAddress, name }
        setAddress(value); setDraft(value); setEditingAddress(!saved)
        setAccountName(name)
        setPhone(customer?.phone || '')
        const id = (customer?.cpf_cnpj || customer?.document || '').replace(/\D/g, '')
        setTaxDoc(id); setTaxType(id.length > 11 ? 'CNPJ' : 'CPF')
      })
      .catch(() => { if (active) setLoadNotice('Não foi possível carregar o cadastro. Você pode preencher os dados abaixo.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user])

  const validAddress = (value: typeof address) => value.name.trim() && value.street.trim() && value.number.trim() && value.neighborhood.trim() && value.city.trim() && /^[A-Za-z]{2}$/.test(value.state.trim()) && value.zipCode.replace(/\D/g, '').length === 8
  const lookupCep = async (value = draft.zipCode) => {
    const cep = value.replace(/\D/g, '')
    if (cep.length !== 8) return
    setCepNotice('Consultando CEP…')
    try {
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`)
      if (!response.ok) throw new Error('CEP')
      const data = await response.json()
      if (data.erro) throw new Error('CEP')
      setDraft(previous => previous.zipCode.replace(/\D/g, '') === cep ? {
        ...previous, street: data.logradouro || previous.street, neighborhood: data.bairro || previous.neighborhood,
        city: data.localidade || previous.city, state: data.uf || previous.state
      } : previous)
      setCepNotice('Confira o número e o complemento do endereço.')
    } catch { setCepNotice('Não foi possível consultar o CEP. Preencha o endereço manualmente.') }
  }
  const confirmAddress = () => {
    if (!validAddress(draft)) { setError('Preencha nome, CEP, rua, número, bairro, cidade e UF do endereço.'); return }
    setAddress({ ...draft, state: draft.state.toUpperCase() }); setEditingAddress(false); setError('')
  }

  // Process order with tokenized card or other payment methods
  const executeOrder = async (overrideCard?: { token: string; brand: string; installments: number }) => {
    setBusy(true)
    if (!overrideCard && payment === 'pix') {
      setCheckoutStep('Gerando QR Code Pix instantâneo…')
    } else if (overrideCard) {
      setCheckoutStep('Processando pagamento com a operadora…')
    } else {
      setCheckoutStep('Finalizando pedido…')
    }

    try {
      const selected = editingAddress ? draft : address
      const customerPayload = isOrderPurelyDigital
        ? {
            ...selected,
            name: taxType === 'CNPJ' ? company.trim() : (selected.name || user?.user_metadata?.full_name || 'Cliente Tambli'),
            email,
            phone: normalizeBrPhone(phone),
            document: taxDoc,
            street: selected.street || 'Entrega Digital',
            number: selected.number || 'S/N',
            neighborhood: selected.neighborhood || 'Digital',
            city: selected.city || 'São Paulo',
            state: selected.state || 'SP',
            zipCode: selected.zipCode || '00000000'
          }
        : {
            ...selected,
            name: taxType === 'CNPJ' ? company.trim() : selected.name,
            email,
            phone: normalizeBrPhone(phone),
            document: taxDoc
          }

      const shippingMethodName = isOrderPurelyDigital
        ? 'Envio Digital (Download / E-mail)'
        : (selectedShipping ? `${selectedShipping.name} - ${typeof selectedShipping.company === 'object' ? selectedShipping.company?.name : selectedShipping.company}` : 'Padrão')

      const totalOrderDiscount = Math.round(((coupon?.discount || 0) + (payment === 'pix' ? pixDiscountAmount : 0)) * 100) / 100
      const result = await processCheckoutOrder({
        items: activeItems,
        customer: customerPayload,
        shippingCost,
        shippingMethod: shippingMethodName,
        discount: totalOrderDiscount,
        paymentMethod: payment,
        userId: user?.id,
        cardToken: overrideCard ? overrideCard.token : (payment === 'credit_card' ? cardToken : undefined),
        cardBrand: overrideCard ? overrideCard.brand : (payment === 'credit_card' ? cardBrand : undefined),
        installments: overrideCard ? overrideCard.installments : (payment === 'credit_card' ? cardInstallments : undefined)
      })
      if (!result.success || !result.orderId) {
        setError(result.error || 'Não foi possível continuar. Tente novamente.')
        if (payment === 'pix') setPixFlowStage('idle')
        if (payment === 'credit_card') setCardPaymentOutcome('declined')
        return
      }
      await registerCouponUse(coupon?.id)
      if (payment === 'credit_card') {
        const paymentStatus = String(result.paymentStatus || '').toLowerCase()
        const isApproved = !paymentStatus || ['approved', 'paid', 'authorized'].includes(paymentStatus)

        if (!isApproved) {
          setError('Cartão recusado. Confira os dados ou tente outro cartão.')
          setCardPaymentOutcome('declined')
          void sendPaymentDeclinedEmail({
            customerEmail: customerPayload.email,
            customerName: customerPayload.name,
            orderNumber: result.orderNumber,
            total: result.total || total,
          })
          return
        }

        setOrderedItems([...activeItems])
        setPendingCardResult(result)
        setCardPaymentOutcome('approved')
        clearCart()
        setCardReady(false)
        setCardToken('')
        return
      }

      setOrderedItems([...activeItems])
      if (isOrderPurelyDigital) {
        try {
          const payload = JSON.stringify({
            orderNumber: result.orderNumber,
            date: new Date().toISOString(),
            items: activeItems
          })
          localStorage.setItem('tambli_recent_digital_order', payload)
          localStorage.setItem('teknix_recent_digital_order', payload)
        } catch {}
      }
      if (payment === 'pix') {
        setPixFlowStage('confirming')
        void showCircleEffect(4000).then(() => setPixFlowStage('idle'))
        void sendPixChargeEmail({
          customerEmail: customerPayload.email,
          customerName: customerPayload.name,
          orderNumber: result.orderNumber || '',
          total: result.total || total,
          pixCode: result.qrCode,
        })
      } else if (payment === 'boleto') {
        void sendBoletoChargeEmail({
          customerEmail: customerPayload.email,
          customerName: customerPayload.name,
          orderNumber: result.orderNumber || '',
          total: result.total || total,
          boletoUrl: result.ticketUrl,
        })
      }
      setComplete(result)
      clearCart()
      setCardReady(false)
      setCardToken('')
    } catch {
      setError('Não foi possível continuar. Tente novamente mais tarde.')
      if (payment === 'pix') setPixFlowStage('idle')
      if (payment === 'credit_card') setCardPaymentOutcome('declined')
    } finally {
      setBusy(false)
      setCheckoutStep('')
      setCheckoutLoadingMessage('Preparando tudo para sua compra')
    }
  }

  // Called by CardFields component when token is ready
  const handleCardToken = (token: string, brand: string, installments: number) => {
    setCardToken(token)
    setCardBrand(brand)
    setCardInstallments(installments)
    setCardReady(true)
    setCheckoutStep('Processando pagamento com a operadora…')
    void executeOrder({ token, brand, installments })
  }

  const handleCardError = (msg: string) => {
    setError(msg)
    setCardFlowStage(null)
    setCardPaymentOutcome(null)
    setBusy(false)
    setCheckoutStep('')
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !activeItems.length) return
    if (!availablePayments.length) {
      setError('Nenhuma forma de pagamento está disponível no momento.')
      return
    }
    const selected = editingAddress ? draft : address
    if (!isOrderPurelyDigital) {
      if (!validAddress(selected)) { setError('Confira os campos do endereço antes de continuar.'); return }
    }
    if (taxDoc.length !== (taxType === 'CPF' ? 11 : 14) || (taxType === 'CNPJ' && !company.trim())) { setError('Confira o documento e os dados de faturamento.'); return }
    if (phone.replace(/\D/g, '').length < 10) { setError('Informe o telefone com DDD.'); return }
    
    // Validar CEP e Frete apenas para produtos físicos
    if (!isOrderPurelyDigital) {
      const currentCep = editingAddress ? draft.zipCode : address.zipCode
      if (!currentCep || currentCep.replace(/\D/g, '').length < 8) {
        setError('Por favor, informe seu CEP de entrega.')
        return
      }
      if (!selectedShipping) {
        setError('Por favor, escolha uma opção de frete antes de finalizar a compra.')
        return
      }
    }

    setError('')
    if (payment === 'pix') {
      setPixFlowStage('preparing')
      setCheckoutLoadingMessage('Preparando tudo para sua compra')
    }

    // For credit card: trigger tokenization first (calls handleCardToken -> executeOrder)
    if (payment === 'credit_card') {
      setBusy(true)
      setCardFlowStage('analysing')
      setCardPaymentOutcome(null)
      setPendingCardResult(null)
      setCheckoutStep('Criptografando dados do cartão…')
      const btn = window.document.getElementById('tkn-card-tokenize-btn') as any
      if (btn?._trigger) {
        await btn._trigger()
      } else {
        setError('Preencha os dados do cartão antes de continuar.')
        setBusy(false)
        setCheckoutStep('')
      }
      return
    }

    // For Pix / Boleto:
    setCheckoutStep(payment === 'pix' ? 'Gerando QR Code Pix instantâneo…' : 'Gerando boleto bancário…')
    await executeOrder()
  }

  useEffect(() => {
    if (!cardFlowStage) return

    if (cardFlowStage === 'analysing') {
      const timer = window.setTimeout(() => setCardFlowStage('card'), 1500)
      return () => window.clearTimeout(timer)
    }
    if (cardFlowStage === 'card') {
      const timer = window.setTimeout(() => setCardFlowStage('waiting'), 1500)
      return () => window.clearTimeout(timer)
    }
    if (cardFlowStage === 'waiting' && cardPaymentOutcome) {
      setCardFlowStage(cardPaymentOutcome)
      return
    }
    if (cardFlowStage === 'approved' && pendingCardResult) {
      const timer = window.setTimeout(() => {
        setCardFlowStage(null)
        setCardPaymentOutcome(null)
        setPendingCardResult(null)
        setComplete(pendingCardResult)
      }, 1200)
      return () => window.clearTimeout(timer)
    }
    if (cardFlowStage === 'declined') {
      const timer = window.setTimeout(() => {
        setCardFlowStage(null)
        setCardPaymentOutcome(null)
      }, 1800)
      return () => window.clearTimeout(timer)
    }
  }, [cardFlowStage, cardPaymentOutcome, pendingCardResult])

  const safePaymentUrl = complete?.checkoutUrl?.startsWith('https://') ? complete.checkoutUrl : null
  const displayName = accountName || String(user?.user_metadata?.name || user?.email?.split('@')[0] || 'Minha conta')
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'TC'
  const avatarUrl = typeof user?.user_metadata?.avatar_url === 'string' ? user.user_metadata.avatar_url : ''
  const applyCoupon = async () => {
    setCouponNotice('')
    const result = await validateCoupon(couponCode, totalPrice)
    if (!result.coupon) { setCouponNotice(result.error || 'Não foi possível aplicar o cupom.'); return }
    setCoupon(result.coupon); setCouponNotice(`Cupom ${result.coupon.code} aplicado.`); setCouponOpen(false)
  }

    const handleDocumentChange = async (val: string) => {
    const clean = val.replace(/\D/g, '')
    setTaxDoc(clean)
    if (taxType === 'CNPJ' && clean.length === 14) {
      setLoadingCnpj(true)
      try {
        let legalName = ''
        try {
          const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${clean}`)
          if (res.ok) {
            const data = await res.json()
            legalName = data.razao_social || data.nome_fantasia || ''
          }
        } catch (err) {
          console.warn('BrasilAPI CNPJ lookup failed, trying fallback', err)
        }
        if (!legalName) {
          try {
            const res2 = await fetch(`https://publica.cnpj.ws/cnpj/${clean}`)
            if (res2.ok) {
              const data2 = await res2.json()
              legalName = data2.razao_social || data2.estabelecimento?.nome_fantasia || ''
            }
          } catch {}
        }
        if (legalName) {
          setCompany(legalName)
        }
      } finally {
        setLoadingCnpj(false)
      }
    }
  }

  const handleDocumentBlur = () => {
    if (taxType === 'CNPJ' && taxDoc.length === 14 && !company) {
      void handleDocumentChange(taxDoc)
    }
  }

  const openOrderConfirmation = () => {
    if (!complete?.orderNumber) return
    const num = complete.orderNumber.replace(/^#/, '')
    const confirmation = {
      orderNumber: complete.orderNumber,
      orderId: complete.orderId,
      total: complete.total,
      customerName: taxType === 'CNPJ' ? company.trim() : (address.name || draft.name || accountName || 'Cliente'),
      address: editingAddress ? draft : address,
      shipping: selectedShipping,
      items: orderedItems.length ? orderedItems : activeItems,
      paymentMethod: payment
    }
    try {
      const serialized = JSON.stringify(confirmation)
      sessionStorage.setItem(`tambli_confirmation:${num}`, serialized)
      sessionStorage.setItem(`teknix_confirmation:${num}`, serialized)
    } catch {}
    navigate(`/checkout/${encodeURIComponent(num)}/confirmado`, { replace: true, state: { confirmation } })
  }

  // ── Determine success screen to show ──────────────────────────────────────
  const showPixSuccess = complete && payment === 'pix' && pixFlowStage === 'idle'
  const showBoletoSuccess = complete && payment === 'boleto'
  const showCardSuccess = complete && payment === 'credit_card'

  const checkoutLoadingOverlay = !cardFlowStage && ((busy && !complete && pixFlowStage === 'idle') || pixFlowStage !== 'idle') && (
    <div className={`tkn-checkout-loading-overlay ${pixFlowStage === 'confirming' ? 'is-pix-confirming' : ''}`} role="status" aria-live="polite" style={{ display: 'grid', placeItems: 'center', background: pixFlowStage === 'confirming' ? 'transparent' : '#fff' }}>
      <div className="tkn-checkout-loading-content" style={{ display: 'grid', justifyItems: 'center', gap: 24, width: 'min(100% - 48px, 360px)', padding: 24, color: '#111', textAlign: 'center' }}>
        {pixFlowStage === 'confirming' ? <><span className="tkn-pix-confirmation-icon"><CheckCircle2 size={38} /></span><strong>Pagamento Pix preparado</strong></> : <><strong>{checkoutStep || checkoutLoadingMessage}</strong><TambliLoader compact active /></>}
      </div>
    </div>
  )

  const cardFlowMessage = cardFlowStage === 'analysing'
    ? 'Estamos analisando'
    : cardFlowStage === 'card'
      ? 'o seu cartão'
      : 'Aguarde...'
  const cardFlowOverlay = cardFlowStage && (
    <div className="tkn-card-flow-overlay" role="status" aria-live="polite">
      <span className="tkn-card-flow-orb" aria-hidden="true" />
      <div className="tkn-card-flow-content">
        {cardFlowStage === 'approved' ? <CheckCircle2 size={46} aria-hidden="true" /> : cardFlowStage === 'declined' ? <span className="tkn-card-flow-declined-icon" aria-hidden="true"><X size={30} /></span> : <TambliLoader compact active />}
        <strong>{cardFlowStage === 'approved' ? 'Pagamento aprovado' : cardFlowStage === 'declined' ? 'Cartão recusado' : cardFlowMessage}</strong>
      </div>
    </div>
  )

  // PIX: durante stages de loading, não renderiza nada (overlay cobre tudo)
  // PIX pronto (idle): exibe tela de QR Code
  if (complete && payment === 'pix' && pixFlowStage !== 'idle') {
    return null
  }

  if (complete && showPixSuccess) {
    return (
      <PixSuccess
        qrCode={complete.qrCode || '00020126490014br.gov.bcb.pix0127alisonthiago@teknixbrasil.com.br5204000053039865802BR5920TEKNIX BRASIL LTDA6009SAO PAULO62070503***6304'}
        qrCodeBase64={complete.qrCodeBase64 || ''}
        orderId={complete.orderId}
        orderNumber={complete.orderNumber || ''}
        total={complete.total}
        storeUrl={storeUrl}
        customerEmail={email}
        customerName={taxType === 'CNPJ' ? company.trim() : (address.name || draft.name || accountName || 'Cliente')}
        address={editingAddress ? draft : address}
        shipping={selectedShipping}
        items={orderedItems.length ? orderedItems : activeItems}
        paymentMethod="pix"
        isUserLoggedIn={!!user}
        onConfirmed={openOrderConfirmation}
      />
    )
  }

  if (complete && showBoletoSuccess) {
    return (
      <BoletoSuccess
        ticketUrl={complete.ticketUrl || ''}
        digitableLine={complete.digitableLine || complete.barcodeContent || ''}
        orderNumber={complete.orderNumber || ''}
        total={complete.total}
        storeUrl={storeUrl}
        customerName={taxType === 'CNPJ' ? company.trim() : (address.name || draft.name || accountName || 'Cliente')}
        customerEmail={email}
        customerDoc={taxDoc}
      />
    )
  }

  // Cartão de crédito / fallback — navega para página de confirmação dedicada
  if (complete) {
    const num = (complete.orderNumber || '').replace(/^#/, '')
    if (num) {
      openOrderConfirmation()
      return null
    }
    // Sem order number — fallback inline
    return (
      <OrderConfirmedSuccess
        orderNumber={complete.orderNumber || ''}
        orderId={complete.orderId}
        total={complete.total}
        storeUrl={storeUrl}
        customerName={taxType === 'CNPJ' ? company.trim() : (address.name || draft.name || accountName || 'Cliente')}
        customerEmail={email}
        address={editingAddress ? draft : address}
        shipping={selectedShipping}
        items={orderedItems.length ? orderedItems : activeItems}
        paymentMethod={payment}
        isUserLoggedIn={!!user}
      />
    )
  }

  return <div id="checkout-container" className={`tkn-checkout ${showPixSuccess ? 'is-pix-active-screen' : ''}`}>
    {typeof document !== 'undefined' && checkoutLoadingOverlay && createPortal(checkoutLoadingOverlay, document.body)}
    {typeof document !== 'undefined' && cardFlowOverlay && createPortal(cardFlowOverlay, document.body)}
    <Editable as="header" widgetId="checkout-header" label="Cabeçalho do checkout" widgetType="container" editorKind="container" renderContent={false} className="tkn-checkout-top"><div className="tkn-checkout-shell">
      <a href={storeUrl('/')} aria-label="Tambli início"><Editable as="img" widgetId="checkout-1" src="/tambli-logo.svg" alt="Tambli" width="122" /></a>
      {user && (
        <nav aria-label="Conta">
          {authLoading ? (
            <span className="tkn-checkout-auth-slot" aria-hidden="true" />
          ) : (
            <details className="tkn-checkout-account-menu">
              <summary aria-label={`Abrir menu de ${displayName}`}>
                <span className="tkn-checkout-avatar">{avatarUrl ? <Editable as="img" widgetId="checkout-2" src={avatarUrl} alt="" /> : initials}</span>
              </summary>
              <div className="tkn-checkout-account-popover">
                <div className="tkn-checkout-account-identity">
                  <span className="tkn-checkout-avatar">{avatarUrl ? <Editable as="img" widgetId="checkout-3" src={avatarUrl} alt="" /> : initials}</span>
                  <span><strong>{displayName}</strong><small>{user.email}</small></span>
                </div>
                <a href={storeUrl('/conta')}>Minha conta</a>
                <a href={storeUrl('/pedidos')}>Meus pedidos</a>
                <a href={storeUrl('/conta/enderecos')}>Endereços</a>
                <button type="button" onClick={() => { void signOut() }}>Sair</button>
              </div>
            </details>
          )}
        </nav>
      )}
    </div></Editable>
    <main className="tkn-checkout-shell tkn-checkout-main">
      <EditableFlow id="checkout-main" label="Estrutura do checkout">
      <Editable as="div" widgetId="checkout-main-content" label="Conteúdo do checkout" widgetType="container" editorKind="container" renderContent={false} style={{ display: 'contents' }}>
      {/* ── CHECKOUT FORM & CONTENT ─────────────────────────────────── */}
      {(loadingProduct && !activeItems.length) ? <Editable as="section" widgetId="checkout-8" className="tkn-checkout-empty">
        <TambliLoader active={loadingProduct} />
        <Editable as="h1" widgetId="checkout-9">Carregando produto…</Editable>
        <Editable as="p" widgetId="checkout-10">Buscando informações oficiais do equipamento para finalizar sua compra.</Editable>
      </Editable> : !activeItems.length ? <Editable as="section" widgetId="checkout-8" className="tkn-checkout-empty">
        <Package size={40} /><Editable as="h1" widgetId="checkout-9">Sua sacola está vazia</Editable><Editable as="p" widgetId="checkout-10">Adicione um produto para finalizar sua compra.</Editable><a href={storeUrl('/')} className="tkn-checkout-primary">Explorar produtos</a>
      </Editable> : <>
          <Editable as="form" widgetId="checkout-form" label="Formulário do checkout" widgetType="form" editorKind="widget" renderContent={false} id="tkn-checkout-form" className="tkn-checkout-grid" onSubmit={submit}>
          <EditableFlow id="checkout-columns" label="Colunas do checkout" compact>
          <Editable as="fieldset" widgetId="checkout-fields" label="Dados de entrega e pagamento" widgetType="container" editorKind="container" renderContent={false} className="tkn-checkout-content" disabled={busy || loading}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <a
                href={storeUrl('/sacola')}
                title="Voltar à sacola"
                aria-label="Voltar à sacola"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '999px',
                  border: '1px solid rgba(0, 0, 0, 0.08)',
                  background: '#f5f5f7',
                  color: '#111827',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textDecoration: 'none',
                  flexShrink: 0,
                }}
              >
                <ArrowLeft size={18} />
              </a>
              <Editable as="h1" widgetId="checkout-11" style={{ margin: 0 }}>Finalize sua compra</Editable>
            </div>
            <div className="tkn-checkout-products">{activeItems.map(item => <article key={item.id} className="tkn-checkout-product">
              <div className="tkn-checkout-thumb">{item.image ? <img src={item.image} alt={item.name} /> : <Package size={24} />}</div>
              <div><a href={storeUrl('/' + encodeURIComponent((item as any).slug || item.sku || item.id))}>{item.name}</a><p>Quantidade: <strong>{item.quantity}</strong> · {money((item.promo_price && item.promo_price > 0 ? item.promo_price : item.price) * item.quantity)}</p></div>
            </article>)}</div>
            {loading && <Editable as="p" widgetId="checkout-12" role="status">Carregando seus dados…</Editable>}
            {loadNotice && <Editable content={{}} as="p" widgetId="checkout-13" className="tkn-checkout-notice" role="status">{loadNotice}</Editable>}
            {isOrderPurelyDigital ? (
              <section className="tkn-checkout-card" aria-labelledby="delivery-title" style={{ marginBottom: 24, padding: '24px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                  <div style={{
                    width: 44,
                    height: 44,
                    borderRadius: 10,
                    background: '#ecfdf5',
                    color: '#059669',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <Download size={24} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1.05rem', color: '#111827', fontWeight: 700 }}>
                        Entrega Digital Imediata
                      </strong>
                      <span style={{ fontSize: '0.72rem', background: '#dcfce7', color: '#15803d', fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                        SEM FRETE • R$ 0,00
                      </span>
                    </div>
                    <p style={{ fontSize: '0.88rem', color: '#4b5563', margin: '0 0 10px 0', lineHeight: 1.5 }}>
                      O acesso e os arquivos digitais serão liberados instantaneamente para download na sua conta Tambli após a confirmação do pagamento e enviados para: <strong>{email || (user?.email || 'seu e-mail')}</strong>.
                    </p>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', color: '#059669', fontWeight: 600 }}>
                      <CheckCircle2 size={16} /> Sem cobrança de frete • Disponível para baixar na sua conta
                    </div>
                  </div>
                </div>
              </section>
            ) : (
            <Editable content={{}} as="section" widgetId="checkout-14" className="tkn-checkout-card" aria-labelledby="delivery-title">
              <Editable as="h2" widgetId="checkout-15" id="delivery-title">Forma de entrega</Editable>
              <div className="tkn-checkout-delivery-type"><Truck size={20} /><span>Enviar para meu endereço</span></div>
              {!editingAddress ? <div className="tkn-checkout-address">
                <MapPin size={19} /><div><strong>{address.street}, {address.number}</strong><Editable content={{}} as="p" widgetId="checkout-16">{address.complement && address.complement + ' · '}{address.neighborhood} · {address.city} / {address.state}<br />CEP {address.zipCode} · {address.name}</Editable><button className="tkn-checkout-link" type="button" onClick={() => { setDraft(address); setEditingAddress(true) }}>Alterar endereço</button></div>
              </div> : <div className="tkn-checkout-fields">
                {([
                  ['name', 'Nome de quem recebe', 'name'], ['zipCode', 'CEP', 'postal-code'],
                  ['street', 'Rua / Avenida', 'address-line1'], ['number', 'Número', 'off'],
                  ['complement', 'Complemento (opcional)', 'address-line2'], ['neighborhood', 'Bairro', 'off'],
                  ['city', 'Cidade', 'address-level2'], ['state', 'UF', 'address-level1']
                ] as const).map(([key, title, autoComplete]) => <label key={key} className={key === 'name' || key === 'street' ? 'tkn-checkout-wide' : ''}>{title}<input autoComplete={autoComplete} value={draft[key]} required={key !== 'complement'} inputMode={key === 'zipCode' ? 'numeric' : undefined} onBlur={key === 'zipCode' ? () => { void lookupCep() } : undefined} maxLength={key === 'state' ? 2 : key === 'zipCode' ? 9 : undefined} onChange={event => { const value = event.target.value; setDraft({ ...draft, [key]: value }); if (key === 'zipCode' && value.replace(/\D/g, '').length === 8) void lookupCep(value) }} /></label>)}
                {cepNotice && <Editable content={{}} as="p" widgetId="checkout-17" className="tkn-checkout-wide tkn-checkout-cep-note" role="status">{cepNotice}</Editable>}
                <div className="tkn-checkout-wide tkn-checkout-edit-actions"><button type="button" className="tkn-checkout-secondary" onClick={confirmAddress}>Usar este endereço</button>{validAddress(address) && <button type="button" className="tkn-checkout-link" onClick={() => setEditingAddress(false)}>Cancelar</button>}</div>
              </div>}
              <div className="tkn-checkout-shipping">
                <Editable as="h3" widgetId="checkout-18">Envio</Editable>
                
                {loadingShipping ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 0', color: '#64748b' }}>
                    <TambliLoader compact active size={16} /> Calculando opções de frete...
                  </div>
                ) : shippingOptions.length > 0 ? (
                  <div className="tkn-shipping-options-list">
                    {(showAllShipping || shippingOptions.length <= 3
                      ? shippingOptions
                      : (selectedShipping && !shippingOptions.slice(0, 3).some(o => o.id === selectedShipping.id))
                        ? [...shippingOptions.slice(0, 3), selectedShipping]
                        : shippingOptions.slice(0, 3)
                    ).map(opt => {
                      const companyName = typeof opt.company === 'object' ? opt.company?.name : opt.company
                      const isFree = Number(opt.price) === 0
                      const logoUrl = getCarrierLogo(companyName, opt.name)
                      const displayName = opt.name?.toLowerCase().includes((companyName || '').toLowerCase())
                        ? opt.name
                        : `${companyName || ''} ${opt.name || ''}`.trim()

                      return (
                        <label 
                          key={opt.id} 
                          className={`tkn-shipping-option ${selectedShipping?.id === opt.id ? 'is-selected' : ''}`}
                          style={{
                            boxSizing: 'border-box',
                            width: '100%',
                            maxWidth: '100%',
                            minWidth: 0
                          }}
                        >
                          <input 
                            type="radio" 
                            name="checkout-shipping" 
                            value={opt.id}
                            checked={selectedShipping?.id === opt.id}
                            onChange={() => setSelectedShipping(opt)}
                            style={{
                              width: 18,
                              height: 18,
                              minWidth: 18,
                              maxWidth: 18,
                              margin: 0,
                              flex: '0 0 18px',
                              flexShrink: 0,
                              accentColor: '#1748d8',
                              alignSelf: 'center'
                            }}
                          />
                          <div className="tkn-shipping-logo-wrap" style={{
                            width: 56,
                            height: 28,
                            flex: '0 0 56px',
                            flexShrink: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            overflow: 'hidden'
                          }}>
                            {logoUrl ? (
                              <img src={logoUrl} alt={displayName} style={{ maxWidth: 56, maxHeight: 26, width: 'auto', height: 'auto', objectFit: 'contain', display: 'block' }} />
                            ) : (
                              <Truck size={18} color="#64748b" />
                            )}
                          </div>
                          <div className="tkn-shipping-meta" style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden' }}>
                            <div className="tkn-shipping-title" style={{ fontWeight: 500, fontSize: '0.85rem', color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{displayName}</div>
                            <div className="tkn-shipping-subtitle" style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Entrega em até {opt.delivery_time} dias úteis</div>
                          </div>
                          <strong className={`tkn-shipping-price ${isFree ? 'is-free' : ''}`} style={{ fontSize: '0.92rem', fontWeight: 600, color: isFree ? '#16a34a' : '#0f172a', flex: '0 0 auto', flexShrink: 0, marginLeft: 'auto', whiteSpace: 'nowrap' }}>
                            {isFree ? 'Grátis' : money(Number(opt.price))}
                          </strong>
                        </label>
                      )
                    })}

                    {shippingOptions.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setShowAllShipping(prev => !prev)}
                        style={{
                          width: '100%',
                          marginTop: 4,
                          padding: '10px 14px',
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          borderRadius: 8,
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          color: '#1748d8',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          transition: 'all 0.15s ease'
                        }}
                      >
                        {showAllShipping ? (
                          <>
                            <span>Mostrar menos opções</span>
                            <ChevronUp size={15} />
                          </>
                        ) : (
                          <>
                            <span>Ver mais {shippingOptions.length - 3} opções de frete</span>
                            <ChevronDown size={15} />
                          </>
                        )}
                      </button>
                    )}

                    {!selectedShipping && shippingOptions.length > 0 && (
                      <div style={{ marginTop: 8, padding: '9px 14px', background: '#F7F7F7', border: '1px solid #e5e7eb', borderRadius: 8, color: '#1748d8', fontSize: '0.85rem', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>👉 Por favor, selecione uma das opções de frete acima para continuar com a compra.</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ padding: '12px 0', color: '#64748b', fontSize: '0.95rem' }}>
                    {editingAddress && (!draft.zipCode || draft.zipCode.replace(/\D/g, '').length < 8) 
                      ? 'Informe seu CEP completo para calcular as opções de frete.' 
                      : 'Nenhuma opção de frete disponível para este endereço.'}
                  </div>
                )}
              </div>
            </Editable>
            )}
            <section className="tkn-checkout-card" aria-labelledby="payment-title" data-widget-id="checkout-20">
              <Editable as="h2" widgetId="checkout-21" id="payment-title">Meios de pagamento</Editable>
              {availablePayments.map(({ id, name, detail, icon }) => <label key={id} className={'tkn-checkout-payment ' + (payment === id ? 'is-selected' : '')} style={{ display: 'flex', flex: '0 0 auto', height: 64, minHeight: 64, maxHeight: 64, alignItems: 'center', justifyContent: 'flex-start', gap: 10, overflow: 'hidden', boxSizing: 'border-box' }}><input type="radio" name="payment" value={id} checked={payment === id} onChange={() => { setPayment(id); setCardReady(false); setCardFormValid(false); setCardToken(''); setError('') }} /><img className="tkn-checkout-payment-icon" src={icon} alt="" style={{ flex: '0 0 32px', width: 32, height: 32 }} /><span style={{ display: 'block', flex: '1 1 auto', minWidth: 0, width: 'auto', height: 'auto', overflow: 'hidden' }}>{name}<small>{detail}</small></span></label>)}
              {availablePayments.length === 0 && <p role="alert">Nenhuma forma de pagamento está disponível no momento.</p>}

              {/* Credit card fields — shown inline when credit_card is selected */}
              {payment === 'credit_card' && (
                <CardFields
                  onToken={handleCardToken}
                  onError={handleCardError}
                  onValidityChange={setCardFormValid}
                  total={total}
                  busy={busy}
                  maxInstallments={paymentSettings.max_installments || 12}
                />
              )}
            </section>
            <Editable as="section" widgetId="checkout-22" className="tkn-checkout-card" aria-labelledby="billing-title">
              <Editable as="h2" widgetId="checkout-23" id="billing-title">Faturamento e contato</Editable>
              <div className="tkn-checkout-fields">
                <label>E-mail<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
                <label className="tkn-checkout-phone-field">
                  Celular com DDD
                  <div className="tkn-checkout-phone-row">
                    <span className="tkn-checkout-phone-prefix" title="Brasil">+55</span>
                    <input
                      type="tel"
                      autoComplete="tel-national"
                      required
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      placeholder="(00) 00000-0000"
                      inputMode="tel"
                    />
                  </div>
                </label>
                <label>Tipo de pessoa<select aria-label="Tipo de pessoa" value={taxType} onChange={e => { setTaxType(e.target.value as 'CPF' | 'CNPJ'); setTaxDoc(''); setCompany(''); setError('') }}><option value="CPF">Pessoa física</option><option value="CNPJ">Pessoa jurídica</option></select></label>
                <label><span>{taxType} {taxType === 'CNPJ' && loadingCnpj && <small style={{ color: '#059669', fontSize: 11, fontWeight: 500 }}>(Consultando...)</small>}</span><input inputMode="numeric" autoComplete="off" required value={formatTaxDocument(taxDoc, taxType)} maxLength={taxType === 'CPF' ? 14 : 18} placeholder={taxType === 'CNPJ' ? '00.000.000/0000-00' : '000.000.000-00'} onChange={e => void handleDocumentChange(e.target.value)} onBlur={handleDocumentBlur} /></label>
                {taxType === 'CNPJ' && <label className="tkn-checkout-wide"><span>Razão social {loadingCnpj && <small style={{ color: '#059669', fontSize: 11, fontWeight: 500 }}>(Buscando na Receita...)</small>}</span><input required value={company} placeholder={loadingCnpj ? 'Consultando Receita Federal...' : 'Razão social da empresa'} onChange={e => setCompany(e.target.value)} /></label>}
              </div>
            </Editable>
          </Editable>
          <Editable as="aside" widgetId="checkout-summary" label="Resumo da compra" widgetType="container" editorKind="container" renderContent={false} className="tkn-checkout-summary" aria-label="Resumo da compra">
            <Editable as="h2" widgetId="checkout-24">Resumo da compra</Editable>
            <button className="tkn-checkout-coupon" type="button" onClick={() => { setCouponNotice(''); setCouponOpen(true) }}><Ticket size={16} /> {coupon ? `Cupom ${coupon.code}` : 'Inserir código do cupom'}</button>
            <dl>
              <div><dt>Produtos</dt><dd>{money(activeTotalPrice)}</dd></div>
              <div><dt>Frete</dt><dd>{isOrderPurelyDigital ? 'Grátis (Digital)' : money(shippingCost)}</dd></div>
              {coupon && <div><dt>Desconto cupom</dt><dd>- {money(coupon.discount)}</dd></div>}
              {pixDiscountAmount > 0 && (
                <div style={{ color: '#059669', fontWeight: 600 }}>
                  <dt>Desconto Pix ({effectivePixPercent}%)</dt>
                  <dd>- {money(pixDiscountAmount)}</dd>
                </div>
              )}
              <div className="tkn-checkout-total"><dt><button type="button" onClick={() => setSummaryOpen(true)}>Total <ChevronUp size={14} /></button></dt><dd>{money(total)}</dd></div>
            </dl>
            {error && <Editable content={{}} as="p" widgetId="checkout-25" role="alert" className="tkn-checkout-error">{error}</Editable>}
            <button className="tkn-checkout-primary" type="submit" disabled={busy || loading || !availablePayments.length || (payment === 'credit_card' && !cardFormValid)}>
              {busy ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <RefreshCw size={15} className="tkn-pix-spin" />
                  <span>{checkoutStep || 'Processando com segurança…'}</span>
                </span>
              ) : (
                payment === 'pix' ? 'Pagar com Pix' : payment === 'credit_card' ? 'Pagar com Cartão' : 'Comprar agora'
              )}
            </button>
            {busy && (
              <div style={{
                marginTop: 8,
                padding: '7px 10px',
                borderRadius: 6,
                background: '#f5f5f7',
                border: '1px solid #e5e5ea',
                fontSize: 11.5,
                color: '#3a3a3c',
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}>
                <ShieldCheck size={13} style={{ color: '#008a7b', flexShrink: 0 }} />
                <span>Criptografia ponta a ponta ativa</span>
              </div>
            )}
            <Editable as="p" widgetId="checkout-26" className="tkn-checkout-safe"><ShieldCheck size={16} /> Confira os dados antes de continuar.</Editable>
            <a className="tkn-checkout-link" href={storeUrl('/sacola')}>Editar sacola</a>
          </Editable>
          </EditableFlow>
        </Editable>
      </>}
      </Editable>
      </EditableFlow>
    </main>
    {summaryOpen && <div className="tkn-checkout-overlay andes-bottom-sheet__overlay" role="dialog" aria-modal="true" aria-label="Resumo da compra"><Editable as="section" widgetId="checkout-27" className="tkn-checkout-sheet tkn-checkout-full-summary"><button className="tkn-checkout-close" type="button" onClick={() => setSummaryOpen(false)} aria-label="Fechar resumo"><X size={20} /></button><Editable as="h2" widgetId="checkout-28">Resumo da compra</Editable><dl><div><dt>Produtos</dt><dd>{money(activeTotalPrice)}</dd></div>{coupon && <div className="tkn-summary-discount"><dt>Desconto do produto</dt><dd>- {money(coupon.discount)}</dd></div>}{pixDiscountAmount > 0 && <div className="tkn-summary-discount" style={{ color: '#059669' }}><dt>Desconto Pix ({effectivePixPercent}%)</dt><dd>- {money(pixDiscountAmount)}</dd></div>}<div><dt>Frete</dt><dd>{money(shippingCost)}</dd></div></dl><button className="tkn-sheet-coupon" type="button" onClick={() => { setSummaryOpen(false); setCouponOpen(true) }}><Ticket size={16} /> Inserir código do cupom</button><dl><div><dt>Subtotal</dt><dd>{money(total)}</dd></div><div><dt>Você pagará</dt><dd>{money(total)}<small>{payment === 'pix' ? 'Pix' : payment === 'boleto' ? 'Boleto' : 'Cartão de crédito'}</small></dd></div><div className="tkn-checkout-total"><dt>Total</dt><dd>{money(total)}</dd></div></dl><button className="tkn-checkout-primary" type="submit" form="tkn-checkout-form" disabled={payment === 'credit_card' && !cardFormValid}>Comprar agora</button></Editable></div>}
    {couponOpen && <div className="tkn-checkout-overlay andes-bottom-sheet__overlay" role="dialog" aria-modal="true" aria-label="Cupons"><Editable content={{}} as="section" widgetId="checkout-29" className="tkn-checkout-sheet tkn-checkout-coupon-sheet"><button className="tkn-checkout-close" type="button" onClick={() => setCouponOpen(false)} aria-label="Fechar cupons"><X size={20} /></button><Editable as="h2" widgetId="checkout-30">Cupons</Editable><Editable as="p" widgetId="checkout-31">Insira um código cadastrado para aplicá-lo a esta compra.</Editable><div className="tkn-checkout-coupon-form"><input autoFocus value={couponCode} placeholder="Insira seu código aqui" onChange={e => setCouponCode(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void applyCoupon() }} /><button type="button" onClick={() => void applyCoupon()}>Inserir</button></div>{couponNotice && <Editable content={{}} as="p" widgetId="checkout-32" className="tkn-checkout-coupon-notice" role="status">{couponNotice}</Editable>}</Editable></div>}
    <Editable as="footer" widgetId="checkout-footer" label="Rodapé do checkout" widgetType="container" editorKind="container" renderContent={false} className="tkn-checkout-footer"><div className="tkn-checkout-shell"><a href={storeUrl('/ajuda')}>Contato e atendimento</a><a href={storeUrl('/sacola')}>Minha sacola</a><span>Tambli · Todos os direitos reservados.</span></div></Editable>
  </div>
}
