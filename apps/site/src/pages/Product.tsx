import EditableFlow from '../components/page-widgets/EditableFlow'
import { Editable, PageWidgets } from '../components/page-widgets/PageWidgets'
/* ==========================================================================
   TEKNIX SITE — PÁGINA OFICIAL DE DETALHES DO PRODUTO (1:1 PADRÃO HAGOR/TEKNIX)
   ========================================================================== */

import { useState, useEffect, useRef, useMemo } from 'react'
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getProductBySku, getProductById, getProducts } from '../services/products'
import { useCart } from '../context/CartContext'
import { useFavorites } from '../context/FavoritesContext'
import { useAuth } from '../hooks/useAuth'
import type { Product as ProductType } from '../types/database'
import ProductReviewsAndQA from '../components/ProductReviewsAndQA'
import './Product.css'
import { Ads } from '../components/Ads'
import { FileText, ShieldCheck, Truck, RotateCcw, Headphones, Zap, BatteryCharging, Wrench, ChevronDown, ChevronUp, CheckCircle2, Search, ChevronRight, Download, Share2, ZoomIn, X, Check, Award, List } from 'lucide-react'
import StorefrontProductCard from '../components/StorefrontProductCard'
import TambliLoader from '../components/TambliLoader'
import StockNotifyModal from '../components/StockNotifyModal'
import BuyBoxOffersCard from '../components/BuyBoxOffersCard'
import { recordOfferView } from '@tambli/core'
import { productPricing, cleanProductTitle, summarizeBreadcrumbTitle, normalizeShowcase, type ProductEditorialShowcase } from '../../../../packages/core/src/productCommerce'
import { resolveCategoryDisplayName, resolveCategorySlug } from '../services/categories'
import { commerceSignals } from '../services/storefrontCommerce'
import { calculateMelhorEnvioQuote, type MelhorEnvioQuote } from '../services/melhorEnvioTest'
import { remainingOfferTime } from '../services/productPresentation'
import SEOHead from '../components/SEOHead'
import { buildProductSchema, buildBreadcrumbSchema, buildFAQSchema } from '../components/SchemaOrg'
import { marketplaceCoreService } from '@tambli/core'


function renderBenefitIcon(iconName?: string) {
  switch (iconName) {
    case 'battery':
      return <BatteryCharging size={15} />
    case 'shield':
      return <ShieldCheck size={15} />
    case 'wrench':
      return <Wrench size={15} />
    case 'truck':
      return <Truck size={15} />
    case 'zap':
    default:
      return <Zap size={15} />
  }
}

function formatMoney(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function getCarrierLogo(company?: string, serviceName?: string): string | null {
  const comp = (company || '').toLowerCase()
  const srv = (serviceName || '').toLowerCase()
  const combined = `${comp} ${srv}`

  if (combined.includes('jadlog')) {
    return '/images/carriers/jadlog.png'
  }
  if (combined.includes('loggi')) {
    return '/images/carriers/loggi.png'
  }
  if (combined.includes('sedex') || combined.includes('correios') || combined.includes('pac')) {
    return '/images/carriers/sedex.png'
  }
  if (combined.includes('total express') || combined.includes('total')) {
    return '/images/carriers/total-express.png'
  }
  if (combined.includes('azul cargo') || combined.includes('azul')) {
    return '/images/carriers/azul-cargo.png'
  }
  if (combined.includes('j&t') || combined.includes('jet') || combined.includes('jt express')) {
    return '/images/carriers/jet.webp'
  }

  return null
}

function conciseDescription(value?: string) {
  const clean = value?.replace(/[-–—_]{3,}/g, ' ').replace(/\s+/g, ' ').trim() || ''
  if (!clean) return 'Produto desenvolvido para profissionais que precisam de desempenho, segurança e durabilidade no dia a dia.'
  if (clean.length <= 440) return clean
  const excerpt = clean.slice(0, 440)
  const ending = Math.max(excerpt.lastIndexOf('. '), excerpt.lastIndexOf('; '), excerpt.lastIndexOf(', '))
  return `${excerpt.slice(0, ending > 180 ? ending + 1 : 440).trim()}…`
}

function OfferCountdownParts({ seconds }: { seconds: number }) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  const parts = [hours, minutes, secs].map(n => String(Math.max(0, n)).padStart(2, '0'))

  return (
    <div className="ml-pdp-timer-boxes">
      <span className="ml-pdp-timer-box">{parts[0]}</span>
      <b className="ml-pdp-timer-sep">:</b>
      <span className="ml-pdp-timer-box">{parts[1]}</span>
      <b className="ml-pdp-timer-sep">:</b>
      <span className="ml-pdp-timer-box">{parts[2]}</span>
    </div>
  )
}

function isDirectVideoUrl(url?: string) {
  if (!url) return false
  return Boolean(url.match(/\.(mp4|webm|mov|m4v)(\?.*)?$/i) || url.startsWith('blob:') || url.startsWith('data:video/'))
}

function getEmbedVideoUrl(url?: string) {
  if (!url) return null
  const ytMatch = url.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/)
  if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`
  const vimeoMatch = url.match(/vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/([^\/]*)\/videos\/|album\/(\d+)\/video\/|)(\d+)/)
  if (vimeoMatch) return `https://player.vimeo.com/video/${vimeoMatch[3]}`
  return null
}

function getYoutubeVideoId(url?: string) {
  if (!url) return null
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/
  const match = url.match(regExp)
  return (match && match[2].length === 11) ? match[2] : null
}

export default function Product() {
  const params = useParams<{ sku?: string; slug?: string; categoria?: string; segmento?: string }>()
  const productId = params.slug || params.categoria || params.sku || ''
  const navigate = useNavigate()

  const [product, setProduct] = useState<ProductType | null>(null)
  const [related, setRelated] = useState<ProductType[]>([])
  const [loading, setLoading] = useState(true)
  const [showProductLoader, setShowProductLoader] = useState(true)
  const [isProductLoaderLeaving, setIsProductLoaderLeaving] = useState(false)
  const productLoaderStartedAt = useRef(0)
  const [activeImageIndex, setActiveImageIndex] = useState(0)
  const [showVideoMain, setShowVideoMain] = useState(false)
  const [isVideoPlaying, setIsVideoPlaying] = useState(false)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [isZooming, setIsZooming] = useState(false)
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 })
  const [shareCopied, setShareCopied] = useState(false)
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({})
  const { user } = useAuth()
  const [showGiftModal, setShowGiftModal] = useState(false)
  const [liveRating, setLiveRating] = useState<{ score: number; count: number } | null>(null)
  const [userGiftLists, setUserGiftLists] = useState<Array<{ id: string; name: string; isPublic: boolean; createdAt: string; itemIds: string[] }>>([])
  const [quickListName, setQuickListName] = useState('')
  const videoRef = useRef<HTMLVideoElement>(null)

  const giftListsKey = user ? `tambli_gift_lists_${user.id}` : 'tambli_gift_lists_guest'

  const openGiftListPicker = () => {
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`)
      return
    }
    try {
      const raw = localStorage.getItem(giftListsKey)
      setUserGiftLists(raw ? JSON.parse(raw) : [])
    } catch {
      setUserGiftLists([])
    }
    setShowGiftModal(true)
  }

  const toggleProductInGiftList = (listId: string) => {
    if (!product?.id) return
    const next = userGiftLists.map((l) => {
      if (l.id !== listId) return l
      const exists = l.itemIds.includes(product.id)
      return {
        ...l,
        itemIds: exists ? l.itemIds.filter((id) => id !== product.id) : [...l.itemIds, product.id],
      }
    })
    setUserGiftLists(next)
    try { localStorage.setItem(giftListsKey, JSON.stringify(next)) } catch {}
  }

  const createQuickGiftList = (e: React.FormEvent) => {
    e.preventDefault()
    const name = quickListName.trim()
    if (!name || !product?.id) return
    const created = {
      id: `lst-${Date.now().toString(36)}`,
      name,
      isPublic: true,
      createdAt: new Date().toLocaleDateString('pt-BR'),
      itemIds: [product.id],
    }
    const next = [created, ...userGiftLists]
    setUserGiftLists(next)
    setQuickListName('')
    try { localStorage.setItem(giftListsKey, JSON.stringify(next)) } catch {}
  }

  const [isMuted, setIsMuted] = useState(true)

  const handleToggleVideoPlay = () => {
    if (!videoRef.current) return
    if (videoRef.current.paused) {
      videoRef.current.play()
      setIsVideoPlaying(true)
    } else {
      videoRef.current.pause()
      setIsVideoPlaying(false)
    }
  }

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!videoRef.current) return
    const nextMuted = !videoRef.current.muted
    videoRef.current.muted = nextMuted
    setIsMuted(nextMuted)
  }

  const handleShareProduct = async () => {
    const shareUrl = window.location.href
    const shareTitle = product?.name || 'Produto Tambli'
    try {
      if (navigator.share) {
        await navigator.share({ title: shareTitle, url: shareUrl })
        return
      }
      await navigator.clipboard.writeText(shareUrl)
      setShareCopied(true)
      window.setTimeout(() => setShareCopied(false), 2400)
    } catch {
      // Usuário cancelou ou clipboard indisponível
    }
  }

  useEffect(() => {
    if (!showVideoMain && videoRef.current) {
      videoRef.current.pause()
      videoRef.current.muted = true
      setIsVideoPlaying(false)
    }
  }, [showVideoMain])

  // Salva produto no histórico "Vistos recentemente" e registra telemetria real de visualização
  useEffect(() => {
    if (!product?.id) return
    try {
      const raw = localStorage.getItem('tambli_recently_viewed')
      const list: string[] = raw ? JSON.parse(raw) : []
      const next = [product.id, ...list.filter((id) => id !== product.id)].slice(0, 8)
      localStorage.setItem('tambli_recently_viewed', JSON.stringify(next))
    } catch {}
    recordOfferView({
      sellerId: 'seller-teknix-001',
      productId: product.id,
      sku: product.sku || product.id,
      channel: 'site',
    }).catch(() => {})
  }, [product?.id])
  const [quantity, setQuantity] = useState(1)
  const [cep, setCep] = useState(() => {
    try {
      return localStorage.getItem('tambli_user_cep') || localStorage.getItem('teknix_user_cep') || ''
    } catch {
      return ''
    }
  })
  const [freightCalculated, setFreightCalculated] = useState(false)
  const [freightLoading, setFreightLoading] = useState(false)
  const [freightOptions, setFreightOptions] = useState<MelhorEnvioQuote[]>([])
  const [showAllFreight, setShowAllFreight] = useState(false)
  const sortedFreight = useMemo(() => {
    return [...freightOptions].sort((a, b) => Number(a.price) - Number(b.price))
  }, [freightOptions])
  const displayedFreight = showAllFreight ? sortedFreight : sortedFreight.slice(0, 3)
  const [freightError, setFreightError] = useState('')
  const [cepPreview, setCepPreview] = useState<{ city: string; state: string; neighborhood?: string; street?: string } | null>(null)
  const [showFreightCalc, setShowFreightCalc] = useState(false)
  const [showCepModal, setShowCepModal] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [showPaymentPopover, setShowPaymentPopover] = useState(false)
  const [paymentTab, setPaymentTab] = useState<'credit' | 'pix' | 'boleto'>('credit')
  const paymentPopoverRef = useRef<HTMLDivElement>(null)
  const [deliveryCep, setDeliveryCep] = useState(() => (localStorage.getItem('tambli_user_cep') || localStorage.getItem('teknix_user_cep')) || '')
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false)
  const [activeOverviewTab, setActiveOverviewTab] = useState<'desc' | 'specs'>('desc')
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [showStickyNav, setShowStickyNav] = useState(false)
  const [mobileStickyNavOpen, setMobileStickyNavOpen] = useState(false)
  const [activeSection, setActiveSection] = useState('overview')
  const [showStockNotifyModal, setShowStockNotifyModal] = useState(false)
  const [pricingTime,setPricingTime] = useState(Date.now)
  useEffect(()=>{
    if (!product?.commerce?.offerEnabled) return
    const timer=window.setInterval(()=>setPricingTime(Date.now()),1000)
    return ()=>clearInterval(timer)
  },[product?.commerce?.offerEnabled])

  useEffect(() => {
    const handlePopClickOutside = (e: MouseEvent) => {
      if (paymentPopoverRef.current && !paymentPopoverRef.current.contains(e.target as Node)) {
        setShowPaymentPopover(false)
      }
    }
    if (showPaymentPopover) {
      document.addEventListener('mousedown', handlePopClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handlePopClickOutside)
    }
  }, [showPaymentPopover])
  useEffect(() => {
    const handleCepChange = (event: Event) => {
      const detail = (event as CustomEvent<{ cep?: string }>).detail
      if (!detail?.cep) return
      setDeliveryCep(detail.cep)
      setCep(detail.cep)
      setFreightCalculated(true)
    }
    window.addEventListener('tambli:cep-changed', handleCepChange)
    window.addEventListener('teknix:cep-changed', handleCepChange)
    return () => {
      window.removeEventListener('tambli:cep-changed', handleCepChange)
      window.removeEventListener('teknix:cep-changed', handleCepChange)
    }
  }, [])

  const { addToCart, clearCart } = useCart()
  const { isFavorite, toggleFavorite } = useFavorites()

  useEffect(() => {
    window.scrollTo(0, 0)
    if (!productId) return
    productLoaderStartedAt.current = Date.now()
    setShowProductLoader(true)
    setIsProductLoaderLeaving(false)
    setLoading(true)
    let cancelled = false

    async function load() {
      let data = await getProductById(productId)
      if (cancelled) return
      setProduct(data)
      setLoading(false)

      if (data) {
        const rel = await getProducts({ limit: 4, category: data.category || data.category_id })
        if (!cancelled) setRelated(rel.filter((p) => p.id !== data!.id))
      }
    }

    load()
    return () => { cancelled = true }
  }, [productId])

  useEffect(() => {
    if (loading) return
    const elapsed = productLoaderStartedAt.current ? Date.now() - productLoaderStartedAt.current : 1260
    const remainingConstruction = Math.max(0, 1260 - elapsed)
    const leaveTimer = window.setTimeout(() => setIsProductLoaderLeaving(true), remainingConstruction)
    const removeTimer = window.setTimeout(() => setShowProductLoader(false), remainingConstruction + 160)
    return () => { window.clearTimeout(leaveTimer); window.clearTimeout(removeTimer) }
  }, [loading])

  useEffect(() => {
    if (!product) return
    const availableStock = Math.max(0, Math.floor(Number(product.stock) || 0))
    setQuantity(currentQuantity => availableStock > 0
      ? Math.min(Math.max(1, currentQuantity), availableStock)
      : 1
    )
  }, [product?.id, product?.stock])

  useEffect(() => {
    const updateStickyNav = () => {
      const isVisible = window.scrollY > 420
      setShowStickyNav(isVisible)
      if (!isVisible) setMobileStickyNavOpen(false)
      const sections = ['overview', 'specifications']
      const current = sections.filter(id => {
        const el = document.getElementById(id)
        return el && el.getBoundingClientRect().top <= 150
      }).at(-1)
      setActiveSection(current || 'overview')
    }

    updateStickyNav()
    window.addEventListener('scroll', updateStickyNav, { passive: true })
    return () => window.removeEventListener('scroll', updateStickyNav)
  }, [])

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3000)
  }

  if (loading || showProductLoader) {
    return (
      <TambliLoader fullScreen isLeaving={isProductLoaderLeaving} active={loading} />
    )
  }

  if (!product) return <div className="ui container" style={{paddingBlock:48}}><Editable as="h1" widgetId="product-2">Produto não encontrado</Editable><Link to="/produtos">Ver produtos</Link></div>
  const currentProduct = product
  const availableStock = Math.max(0, Math.floor(Number(currentProduct.stock) || 0))
  const normalizedQuantity = availableStock > 0
    ? Math.min(Math.max(1, quantity), availableStock)
    : 1

  const pricing = productPricing(currentProduct.price,currentProduct.promo_price,currentProduct.commerce,pricingTime)
  const {base:basePrice,current:finalPrice,pix:pixPrice,discount:discountPercent,commerce} = pricing
  const oldPrice=basePrice
  const cardPrice=finalPrice

  const currentSignals = commerceSignals(currentProduct, pricingTime)
  const remSec = remainingOfferTime(currentSignals?.offerEndsAt, pricingTime)
  // O contador só pode aparecer quando existe uma oferta ativa com prazo válido.
  // Não usar um prazo demonstrativo aqui, pois isso fazia todo produto parecer em oferta.
  const remainingSeconds = remSec > 0 ? remSec : 0
  const pixInt = Math.floor(pixPrice).toLocaleString('pt-BR')
  const pixCents = (pixPrice % 1).toFixed(2).substring(2)

  const productImages = (currentProduct.images && currentProduct.images.length > 0)
    ? currentProduct.images
    : [currentProduct.image_url || '']

  const fav = isFavorite(currentProduct.id)

  const productTypeStr = String((currentProduct as any).product_type || (currentProduct as any).type || (currentProduct as any).store_meta?.product_type || '').toLowerCase()
  const isDigProduct = Boolean((currentProduct as any).is_digital || (currentProduct as any).digital)
  const isDigitalProduct = productTypeStr === 'digital' || productTypeStr === 'servico' || productTypeStr === 'service' || isDigProduct

  const handleAddToCart = () => {
    addToCart({
      id: currentProduct.id,
      name: currentProduct.name,
      sku: currentProduct.sku || currentProduct.id,
      slug: currentProduct.slug || currentProduct.id,
      price: basePrice,
      promo_price: finalPrice < basePrice ? finalPrice : undefined,
      commerce: currentProduct.commerce,
      image: displayProductImages[0] || productImages[0],
      quantity: normalizedQuantity,
      stock: availableStock,
      product_type: isDigitalProduct ? 'digital' : 'physical',
      digital_download_url: (currentProduct as any).digital_url || (currentProduct as any).download_url || (currentProduct as any).file_url || ''
    })
    showToast(`Adicionado à sacola (${normalizedQuantity}x)`)
  }

  const handleOneClickBuy = () => {
    const candidateCep = (deliveryCep || cep || '').replace(/\D/g, '')
    if (candidateCep.length === 8) {
      try {
        localStorage.setItem('tambli_user_cep', candidateCep)
        localStorage.setItem('teknix_user_cep', candidateCep)
      } catch {}
    }

    const productCode = currentProduct.sku || (currentProduct as any).slug || currentProduct.id
    // Isola esta compra para o produto específico (não acumula itens anteriores)
    clearCart()
    addToCart({
      id: currentProduct.id,
      name: currentProduct.name,
      sku: currentProduct.sku || currentProduct.id,
      slug: currentProduct.slug || currentProduct.id,
      price: basePrice,
      promo_price: finalPrice < basePrice ? finalPrice : undefined,
      commerce: currentProduct.commerce,
      image: displayProductImages[0] || productImages[0],
      quantity: normalizedQuantity,
      stock: availableStock,
      product_type: isDigitalProduct ? 'digital' : 'physical',
      digital_download_url: (currentProduct as any).digital_url || (currentProduct as any).download_url || (currentProduct as any).file_url || ''
    })

    const isProd = typeof window !== 'undefined' && (
      window.location.hostname === 'tambli.com.br' ||
      window.location.hostname === 'www.tambli.com.br' ||
      window.location.hostname.endsWith('tambli.com.br') ||
      window.location.hostname === 'tamblibrasil.com.br' ||
      window.location.hostname === 'www.tamblibrasil.com.br' ||
      window.location.hostname.endsWith('tamblibrasil.com.br') ||
      window.location.hostname === 'teknixbrasil.com.br' ||
      window.location.hostname === 'www.teknixbrasil.com.br' ||
      window.location.hostname.endsWith('teknixbrasil.com.br')
    )

    if (isProd) {
      const playHost = 'https://play.tambli.com.br'
      window.location.href = `${playHost}/${encodeURIComponent(productCode)}`
    } else {
      const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      window.location.href = isLocal
        ? `http://localhost:5176/${encodeURIComponent(productCode)}`
        : `https://play.tambli.com.br/${encodeURIComponent(productCode)}`
    }
  }

  const handleCepInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.replace(/\D/g, '')
    if (val.length > 5) val = `${val.slice(0, 5)}-${val.slice(5)}`
    setCep(val)
    setFreightError('')

    const clean = val.replace(/\D/g, '')
    if (clean.length === 8) {
      setFreightLoading(true)
      try {
        const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`)
        const data = await res.json()
        if (data.erro) {
          setFreightError('CEP não encontrado.')
          setCepPreview(null)
        } else {
          setCepPreview({
            city: data.localidade || '',
            state: data.uf || '',
            neighborhood: data.bairro || '',
            street: data.logradouro || ''
          })
        }
      } catch {
        setFreightError('Não foi possível validar o CEP.')
      } finally {
        setFreightLoading(false)
      }
    } else {
      setCepPreview(null)
    }
  }

  const handleCalculateFreight = async (e?: React.FormEvent, overrideCep?: string) => {
    if (e) e.preventDefault()
    const cleanCep = (overrideCep || cep).replace(/\D/g, '')
    if (cleanCep.length < 8) return
    setFreightLoading(true)
    setFreightError('')

    // Auto lookup address preview if not yet populated
    if (cleanCep.length === 8) {
      fetch(`https://viacep.com.br/ws/${cleanCep}/json/`)
        .then(r => r.json())
        .then(data => {
          if (!data.erro) {
            setCepPreview({
              city: data.localidade || '',
              state: data.uf || '',
              neighborhood: data.bairro || '',
              street: data.logradouro || ''
            })
          }
        })
        .catch(() => {})
    }

    try {
      const options = await calculateMelhorEnvioQuote(cleanCep)
      setFreightOptions(options)
      setFreightCalculated(true)
      setShowCepModal(false)
      window.dispatchEvent(new CustomEvent('tambli:cep-changed', { detail: { cep: cleanCep } }))
      window.dispatchEvent(new CustomEvent('teknix:cep-changed', { detail: { cep: cleanCep } }))
    } catch (err) {
      setFreightError('Não foi possível calcular o frete.')
    } finally {
      setFreightLoading(false)
    }
  }

  const editorialHeroTitle = (() => {
    let clean = cleanProductTitle(currentProduct.name || '')
    clean = clean.replace(/\s*(cor\s+[a-z]+|frequ[eê]ncia[^,]*|127\/220v|50hz\/60|bivolt|voltagem[^,]*).*/i, '').trim()
    if (!clean || clean.length < 5) return currentProduct.name || 'este equipamento'
    return clean
  })()

  const rawShowcase = (currentProduct as any)?.editorial_showcase || (currentProduct.store_meta?.specifications as any)?.editorial_showcase
  const showcase: ProductEditorialShowcase = normalizeShowcase(rawShowcase, editorialHeroTitle, productImages)
  const presentationImages = ((rawShowcase as any)?.presentation_images || []).filter((image: unknown): image is string => typeof image === 'string' && image.trim().length > 0).slice(0, 3)
  const displayProductImages = (() => {
    const filtered = productImages.filter((image) => !presentationImages.includes(image))
    return filtered.length > 0 ? filtered : productImages
  })()
  const customFaqs = ((rawShowcase as any)?.custom_faqs || []).filter((item: any) => item?.question?.trim() && item?.answer?.trim())
  const displayFaqs = customFaqs

  const productSeoTitle = `${cleanProductTitle(currentProduct.name)} | Tambli Ferramentas`
  const productSeoDescription = conciseDescription(currentProduct.description)
  const productSeoImage = (currentProduct.images?.[0] || currentProduct.image_url) ?? undefined

  const slugify = (text: string) => text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  const productSlug = currentProduct.slug || currentProduct.sku || currentProduct.id
  const productCanonical = `https://tambli.com.br/${productSlug}`
  const isProductIndexable = currentProduct.status === 'active' && currentProduct.store_meta?.published !== false
  const displayCategory = resolveCategoryDisplayName(currentProduct.category)
  const categorySlug = resolveCategorySlug(currentProduct.category)
  const brandSlug = currentProduct.brand ? slugify(currentProduct.brand) : 'tambli'
  const isDefaultBrand = !currentProduct.brand || brandSlug === 'tambli'
  // Resolução dinâmica da Loja/Vendedor via Única Fonte da Verdade do Marketplace
  const storeId = (currentProduct as any).store_id
  const resolvedStore = storeId ? marketplaceCoreService.getStoreById(storeId) : undefined
  const sellerName = resolvedStore?.name || (currentProduct as any).store_name || (currentProduct as any).seller_name || 'Tambli Loja'
  const sellerSlug = resolvedStore?.slug || (currentProduct as any).store_slug || slugify(sellerName)
  const fullCleanTitle = cleanProductTitle(currentProduct.name)
  const breadcrumbProductTitle = summarizeBreadcrumbTitle(fullCleanTitle, 35)

  const productFaqs = [
    {
      question: `O ${currentProduct.name} possui garantia?`,
      answer: `Sim, todos os produtos comercializados na Tambli possuem garantia de fábrica, nota fiscal eletrônica e suporte técnico dedicado.`
    },
    {
      question: `Qual o prazo e forma de entrega de ${currentProduct.name}?`,
      answer: `O envio é realizado para todo o território nacional com código de rastreamento enviado em tempo real por e-mail e WhatsApp.`
    },
    {
      question: `Acompanha nota fiscal no meu nome ou empresa?`,
      answer: `Sim, 100% das vendas emitidas pela Tambli contam com emissão imediata de Nota Fiscal Eletrônica (NF-e) para pessoa física (CPF) ou jurídica (CNPJ).`
    },
    {
      question: `Quais são as condições de pagamento aceitas?`,
      answer: `Aceitamos Pix com aprovação imediata e condições especiais, além de cartão de crédito parcelado em até 12x sem burocracia.`
    }
  ]
  const faqSchema = buildFAQSchema(productFaqs)

  const productJsonLd = [
    buildProductSchema({
      id: currentProduct.id,
      name: currentProduct.name,
      description: productSeoDescription,
      image: productSeoImage,
      images: currentProduct.images,
      price: currentProduct.price ?? 0,
      promo_price: currentProduct.promo_price ?? undefined,
      sku: currentProduct.sku ?? undefined,
      slug: currentProduct.slug ?? undefined,
      brand: (currentProduct as any).brand || 'Tambli',
      seller: sellerName,
      seller_url: `https://tambli.com.br/loja/${sellerSlug}`,
      stock: currentProduct.stock ?? 0,
      category: currentProduct.category ?? undefined,
      product_type: (currentProduct as any).product_type || 'physical',
      ean: currentProduct.ean || undefined
    }),
    buildBreadcrumbSchema([
      { name: 'Tambli', url: 'https://tambli.com.br' },
      ...(displayCategory ? [{ name: displayCategory, url: `https://tambli.com.br/categoria/${categorySlug}` }] : []),
      { name: fullCleanTitle, url: productCanonical }
    ]),
    ...(faqSchema ? [faqSchema] : [])
  ]

  return (
    <PageWidgets key={currentProduct.id} scope={`product:${currentProduct.id}`} product={currentProduct}><div className="product-detail-page-root">
      <SEOHead
        title={productSeoTitle}
        description={productSeoDescription}
        image={productSeoImage}
        canonical={productCanonical}
        noindex={!isProductIndexable}
        ogType="product"
        jsonLd={productJsonLd}
      />

      {showCepModal && (
        <div className="pdp-cep-modal" role="dialog" aria-modal="true" aria-labelledby="pdp-cep-title" onMouseDown={() => setShowCepModal(false)}>
          <div className="pdp-cep-modal-card" onMouseDown={event => event.stopPropagation()}>
            <button type="button" className="pdp-cep-modal-close" onClick={() => setShowCepModal(false)} aria-label="Fechar">×</button>
            <h2 id="pdp-cep-title">Onde vamos entregar?</h2>
            <form onSubmit={handleCalculateFreight}>
              <label htmlFor="pdp-cep-modal-input">Enviar para</label>
              <div className="pdp-cep-modal-input-row">
                <span aria-hidden="true">⌖</span>
                <input id="pdp-cep-modal-input" type="tel" inputMode="numeric" placeholder="CEP" maxLength={9} value={cep} onChange={handleCepInputChange} autoFocus />
                <a href="https://buscacepinter.correios.com.br/app/endereco/index.php" target="_blank" rel="noreferrer">Não sei o meu CEP</a>
              </div>
              {freightError && <div style={{ color: '#ef4444', fontSize: '12px', marginTop: 8 }}>{freightError}</div>}
              {cepPreview && (
                <div style={{ marginTop: 16, padding: '12px 16px', background: '#F7F7F7', borderRadius: 8, fontSize: '13px', color: '#334155', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontWeight: 600, color: '#0f172a' }}>{cepPreview.street || 'Endereço encontrado'}</span>
                  <span>{cepPreview.neighborhood ? `${cepPreview.neighborhood} - ` : ''}{cepPreview.city}, {cepPreview.state}</span>
                </div>
              )}
              <button type="submit" disabled={freightLoading || cep.replace(/\D/g, '').length < 8} style={{ marginTop: cepPreview ? 16 : 22 }}>
                {freightLoading ? 'Calculando…' : 'Confirmar'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL DE MEIOS DE PAGAMENTO (1:1 MERCADO LIVRE / TEKNIX) ── */}
      {showPaymentModal && (
        <div className="pdp-payment-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="pdp-payment-title" onMouseDown={() => setShowPaymentModal(false)}>
          <div className="pdp-payment-modal-card" onMouseDown={event => event.stopPropagation()}>
            <div className="pdp-payment-modal-header">
              <div>
                <h2 id="pdp-payment-title" className="pdp-payment-modal-title">Meios de pagamento</h2>
                <p className="pdp-payment-modal-subtitle">Condições oficiais e simulação de parcelas para este produto</p>
              </div>
              <button type="button" className="pdp-payment-modal-close" onClick={() => setShowPaymentModal(false)} aria-label="Fechar">✕</button>
            </div>

            {/* Abas */}
            <div className="pdp-payment-tabs">
              <button
                type="button"
                className={`pdp-payment-tab ${paymentTab === 'credit' ? 'active' : ''}`}
                onClick={() => setPaymentTab('credit')}
              >
                Cartão de crédito
              </button>
              <button
                type="button"
                className={`pdp-payment-tab ${paymentTab === 'pix' ? 'active' : ''}`}
                onClick={() => setPaymentTab('pix')}
              >
                Pix <span className="pdp-tab-discount">{discountPercent > 0 ? `-${discountPercent}%` : 'Desconto'}</span>
              </button>
              <button
                type="button"
                className={`pdp-payment-tab ${paymentTab === 'boleto' ? 'active' : ''}`}
                onClick={() => setPaymentTab('boleto')}
              >
                Boleto Bancário
              </button>
            </div>

            {/* Conteúdo */}
            <div className="pdp-payment-tab-content">
              {paymentTab === 'credit' && (
                <div className="pdp-payment-credit-panel">
                  <div className="pdp-payment-flags-row">
                    <img className="pdp-flag-logo" src="https://http2.mlstatic.com/storage/logos-api-admin/a5f047d0-9be0-11ec-aad4-c3381f368aaf-m.svg" alt="Visa" />
                    <img className="pdp-flag-logo" src="https://http2.mlstatic.com/storage/logos-api-admin/9cf818e0-723a-11f0-a459-cf21d0937aeb-m.svg" alt="Mastercard" />
                    <img className="pdp-flag-logo" src="https://http2.mlstatic.com/storage/logos-api-admin/bb7c7bb0-adec-11f0-92e6-59fb0bcb38c2-m.svg" alt="Elo" />
                    <img className="pdp-flag-logo" src="https://http2.mlstatic.com/storage/logos-api-admin/b2c93a40-f3be-11eb-9984-b7076edb0bb7-m.svg" alt="American Express" />
                    <img className="pdp-flag-logo" src="https://http2.mlstatic.com/storage/logos-api-admin/f3e8e940-f549-11ef-bad6-e9962bcd76e5-m.svg" alt="Mercado Crédito" />
                  </div>
                  <div className="pdp-payment-installments-list">
                    {Array.from({ length: Math.min(commerce.installments || 10, 12) }, (_, i) => i + 1).map(n => {
                      const installmentPrice = cardPrice / n
                      return (
                        <div className="pdp-installment-row" key={n}>
                          <span className="pdp-installment-times"><strong>{n}x</strong> de {formatMoney(installmentPrice)}</span>
                          <span className="pdp-installment-tag">sem juros</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {paymentTab === 'pix' && (
                <div className="pdp-payment-pix-panel">
                  <div className="pdp-pix-price-highlight">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <img src="https://http2.mlstatic.com/storage/logos-api-admin/f99fcca0-f3bd-11eb-9984-b7076edb0bb7-m.svg" alt="Pix" style={{ height: 26 }} />
                      <span className="pdp-pix-total">{formatMoney(pixPrice)}</span>
                    </div>
                    <span className="pdp-pix-badge">Aprovação imediata</span>
                  </div>
                  <ul className="pdp-pix-instructions">
                    <li>✓ Pagamento à vista com o menor preço garantido.</li>
                    <li>✓ O código Pix e o QR Code são gerados na etapa de checkout.</li>
                    <li>✓ Liberação e separação do estoque com máxima prioridade.</li>
                  </ul>
                </div>
              )}

              {paymentTab === 'boleto' && (
                <div className="pdp-payment-boleto-panel">
                  <div className="pdp-boleto-price-highlight">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <img src="https://http2.mlstatic.com/storage/logos-api-admin/00174300-571e-11e8-8364-bff51f08d440-m.svg" alt="Boleto" style={{ height: 24 }} />
                      <span className="pdp-boleto-total">{formatMoney(cardPrice)}</span>
                    </div>
                    <span className="pdp-boleto-sub">à vista no boleto</span>
                  </div>
                  <ul className="pdp-boleto-instructions">
                    <li>✓ Pague em qualquer banco, casa lotérica ou internet banking.</li>
                    <li>✓ Vencimento do boleto em até 3 dias corridos.</li>
                    <li>✓ A compensação bancária é realizada de 1 a 2 dias úteis.</li>
                  </ul>
                </div>
              )}
            </div>

            {/* Rodapé Seguro */}
            <div className="pdp-payment-modal-footer">
              <div className="pdp-security-note">
                <ShieldCheck size={16} />
                <span>Transação 100% segura com criptografia ponta a ponta e proteção ao comprador Tambli.</span>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Modal de Aviso de Produto Esgotado */}
      {showStockNotifyModal && currentProduct && (
        <StockNotifyModal
          productId={currentProduct.id}
          productName={currentProduct.name || ''}
          onClose={() => setShowStockNotifyModal(false)}
        />
      )}
      <EditableFlow id="product-page" label="Página do produto">
      <Ads position="product-header" />
      {/* Toast Notification */}
      {toastMessage && (
        <div className="hagor-toast" role="status">
          <span>✓ {toastMessage}</span>
        </div>
      )}


      {/* ── 1. BREADCRUMBS OFICIAIS ── */}
      <div className="ui container fluid bread-detail">
        <div className="ui container">
          <div className="flex">
            <ul className="ui breadcrumb">
              <li>
                <Link to="/" title="Home">Home</Link>
                <Editable as="span" widgetId="product-control-1" className="divider">/</Editable>
              </li>
              <li>
                <Link to="/produtos" title="Produtos">Produtos</Link>
                <Editable as="span" widgetId="product-control-2" className="divider">/</Editable>
              </li>
              {displayCategory && (
                <li>
                  <Link to={`/categoria/${categorySlug}`} title={displayCategory}>
                    {displayCategory}
                  </Link>
                  <Editable as="span" widgetId="product-control-3" className="divider">/</Editable>
                </li>
              )}
              {!isDefaultBrand && currentProduct.brand && (
                <li>
                  <Link to={`/marca/${brandSlug}`} title={currentProduct.brand}>
                    {currentProduct.brand}
                  </Link>
                  <Editable as="span" widgetId="product-control-brand-div" className="divider">/</Editable>
                </li>
              )}
              <li className="active-breadcrumb" title={fullCleanTitle}>{breadcrumbProductTitle}</li>
            </ul>
          </div>
        </div>
      </div>

      {/* ── 2. CONTAINER PRINCIPAL DO PRODUTO (IMAGENS + INFO) ── */}
      <div className="ui container fluid container-detail" id="overview">
        <div className="ui container">
          <div className="flex details-product-row">

            {/* LADO ESQUERDO: FOTO PRINCIPAL + MINIATURAS ABAIXO (ESTILO SANDISK) */}
            <div className="container-image">
              <Editable as="div" widgetId="product-control-4" className="jet-product-images">
                {/* Foto Principal em Destaque com Zoom */}
                <div className="main-image-container">
                  <Editable as="button" widgetId="product-control-5"
                    type="button"
                    className="main-image-nav prev"
                    onClick={() => {
                      setShowVideoMain(false)
                      setActiveImageIndex((activeImageIndex - 1 + displayProductImages.length) % displayProductImages.length)
                    }}
                    aria-label="Imagem anterior"
                        hidden={displayProductImages.length < 2}
                  >
                    ‹
                  </Editable>
                  <Editable as="button" widgetId="product-control-15"
                    type="button"
                    className={`ml-pdp-fav-btn ml-pdp-image-fav ${fav ? 'active' : ''}`}
                    onClick={() => toggleFavorite({
                      id: currentProduct.id,
                      name: currentProduct.name,
                      price: pixPrice,
                      promo_price: pixPrice,
                      image_url: productImages[0],
                      sku: currentProduct.sku
                    })}
                    title={fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                    aria-label="Favoritar produto"
                  >
                    <svg className="ml-pdp-fav-icon" viewBox="0 0 24 24" fill={fav ? '#1748D8' : 'none'} stroke={fav ? '#D7DFEC' : '#111111'} strokeWidth="1.8" aria-hidden="true">
                      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                    </svg>
                  </Editable>
                  <button
                    type="button"
                    className={`tkn-pdp-share-btn ${shareCopied ? 'copied' : ''}`}
                    onClick={handleShareProduct}
                    title={shareCopied ? 'Link copiado!' : 'Compartilhar produto'}
                    aria-label="Compartilhar produto"
                  >
                    {shareCopied ? <Check size={16} /> : <Share2 size={16} />}
                  </button>
                  <div
                    className={`main-image-frame ${!showVideoMain ? 'is-zoomable' : ''} ${isZooming ? 'is-zooming' : ''}`}
                    style={{ position: 'relative' }}
                    onMouseEnter={() => { if (!showVideoMain) setIsZooming(true) }}
                    onMouseLeave={() => setIsZooming(false)}
                    onMouseMove={(e) => {
                      if (showVideoMain) return
                      const rect = e.currentTarget.getBoundingClientRect()
                      const x = ((e.clientX - rect.left) / rect.width) * 100
                      const y = ((e.clientY - rect.top) / rect.height) * 100
                      setZoomPos({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) })
                    }}
                    onClick={() => { if (!showVideoMain) setLightboxOpen(true) }}
                  >
                    {showVideoMain && currentProduct.video_url ? (
                      isDirectVideoUrl(currentProduct.video_url) ? (
                        <div className="product-video-wrapper" style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', maxWidth: '100%' }}>
                          <video
                            ref={videoRef}
                            src={currentProduct.video_url}
                            controls
                            muted={isMuted}
                            autoPlay={false}
                            preload="metadata"
                            playsInline
                            controlsList="nodownload"
                            onPlay={() => setIsVideoPlaying(true)}
                            onPause={() => setIsVideoPlaying(false)}
                            onEnded={() => setIsVideoPlaying(false)}
                            onVolumeChange={() => setIsMuted(videoRef.current?.muted ?? true)}
                            onContextMenu={(e) => e.preventDefault()}
                            className="product-main-video"
                            style={{
                              maxWidth: '100%',
                              maxHeight: 520,
                              width: 'auto',
                              height: 'auto',
                              objectFit: 'contain',
                              background: 'transparent',
                              borderRadius: 8,
                              boxShadow: '0 4px 20px rgba(0, 0, 0, 0.08)'
                            }}
                          />

                          {/* Botão de Som Explícito (Ativar Som / Silenciar) */}
                          <Editable as="button" widgetId="product-control-6"
                            type="button"
                            className="product-video-sound-btn"
                            onClick={handleToggleMute}
                            aria-label={isMuted ? 'Ativar som' : 'Desativar som'}
                            title={isMuted ? 'Clique para ativar som' : 'Clique para silenciar'}
                          >
                            {isMuted ? (
                              <>
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                                  <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" />
                                </svg>
                                <Editable as="span" widgetId="product-control-7">Ativar som</Editable>
                              </>
                            ) : (
                              <>
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                                  <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
                                </svg>
                                <Editable as="span" widgetId="product-control-8">Som ligado</Editable>
                              </>
                            )}
                          </Editable>

                          {/* Botão Central de Play (quando pausado) */}
                          {!isVideoPlaying && (
                            <Editable as="button" widgetId="product-control-9"
                              type="button"
                              className="product-video-center-play-btn"
                              onClick={handleToggleVideoPlay}
                              aria-label="Dar Play no vídeo"
                              title="Reproduzir vídeo"
                            >
                              <span className="product-video-center-play-icon">
                                <svg viewBox="0 0 24 24" width="30" height="30" fill="#1748d8">
                                  <polygon points="6 3 20 12 6 21 6 3" />
                                </svg>
                              </span>
                            </Editable>
                          )}
                        </div>
                      ) : getEmbedVideoUrl(currentProduct.video_url) ? (
                        <iframe
                          src={getEmbedVideoUrl(currentProduct.video_url)!}
                          title={`Vídeo demonstrativo - ${currentProduct.name}`}
                          style={{ width: '100%', height: '100%', border: 'none', minHeight: 340, borderRadius: 8 }}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      ) : null
                    ) : (
                      <>
                        <Editable as="img" widgetId={activeImageIndex === 0 ? 'product-3' : `product-photo-${activeImageIndex}`}
                          src={displayProductImages[activeImageIndex] || displayProductImages[0]}
                          alt={currentProduct.name}
                          className="main-product-img"
                          style={isZooming ? { transform: 'scale(1.85)', transformOrigin: `${zoomPos.x}% ${zoomPos.y}%` } : undefined}
                        />
                        <span className="tkn-pdp-zoom-hint" aria-hidden="true">
                          <ZoomIn size={14} /> Ampliar
                        </span>
                      </>
                    )}
                  </div>
                  <Editable as="button" widgetId="product-control-10"
                    type="button"
                    className="main-image-nav next"
                    onClick={() => {
                      setShowVideoMain(false)
                      setActiveImageIndex((activeImageIndex + 1) % displayProductImages.length)
                    }}
                    aria-label="Próxima imagem"
                    hidden={displayProductImages.length < 2}
                  >
                    ›
                  </Editable>
                </div>

                {/* Miniaturas Horizontais (abaixo da foto principal) */}
                <div className="thumbs-horizontal-wrapper">
                  <div className="thumbs-horizontal-list">
                    {displayProductImages.map((imgUrl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className={`thumb-item-btn ${!showVideoMain && idx === activeImageIndex ? 'active' : ''}`}
                        onClick={() => {
                          setShowVideoMain(false)
                          setActiveImageIndex(idx)
                        }}
                        onMouseEnter={() => {
                          if (!showVideoMain) {
                            setActiveImageIndex(idx)
                          }
                        }}
                        aria-label={`Ver imagem ${idx + 1}`}
                      >
                        <img src={imgUrl} alt={`${currentProduct.name} - foto ${idx + 1}`} />
                      </button>
                    ))}

                    {/* Miniatura do Vídeo na Galeria com CAPA REAL DO VÍDEO */}
                    {currentProduct.video_url && (
                      <Editable as="button" widgetId="product-control-11"
                        type="button"
                        className={`thumb-item-btn thumb-video-btn ${showVideoMain ? 'active' : ''}`}
                        onClick={() => setShowVideoMain(true)}
                        title="Assistir ao vídeo do produto"
                        aria-label="Ver vídeo do produto"
                        style={{ position: 'relative', overflow: 'hidden' }}
                      >
                        {getYoutubeVideoId(currentProduct.video_url) ? (
                          <div style={{ position: 'relative', width: '100%', height: '100%' }}>
                            <Editable as="img" widgetId="product-4"
                              src={`https://img.youtube.com/vi/${getYoutubeVideoId(currentProduct.video_url)}/hqdefault.jpg`}
                              alt="Capa do Vídeo"
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                            <div className="thumb-video-overlay">
                              <div className="thumb-video-play-badge">
                                <svg viewBox="0 0 24 24" width="13" height="13" fill="#1748d8" style={{ marginLeft: 1 }}>
                                  <polygon points="6 3 20 12 6 21 6 3" />
                                </svg>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div style={{ position: 'relative', width: '100%', height: '100%', background: '#F7F7F7' }}>
                            <video
                              src={`${currentProduct.video_url}#t=0.2`}
                              preload="metadata"
                              muted
                              playsInline
                              autoPlay={false}
                              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', pointerEvents: 'none' }}
                            />
                            <div className="thumb-video-overlay">
                              <div className="thumb-video-play-badge">
                                <svg viewBox="0 0 24 24" width="13" height="13" fill="#1748d8" style={{ marginLeft: 1 }}>
                                  <polygon points="6 3 20 12 6 21 6 3" />
                                </svg>
                              </div>
                            </div>
                          </div>
                        )}
                      </Editable>
                    )}
                  </div>
                </div>
              </Editable>

              {/* TABS ABAIXO DA GALERIA: DESCRIÇÃO E ESPECIFICAÇÃO (COM RESUMO E BOTÃO VER MAIS) */}
              <div className="pdp-gallery-description-block" id="pdp-main-description">
                <div className="pdp-tabs-nav" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeOverviewTab === 'desc'}
                    className={`pdp-tab-btn ${activeOverviewTab === 'desc' ? 'active' : ''}`}
                    onClick={() => setActiveOverviewTab('desc')}
                  >
                    Descrição
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeOverviewTab === 'specs'}
                    className={`pdp-tab-btn ${activeOverviewTab === 'specs' ? 'active' : ''}`}
                    onClick={() => setActiveOverviewTab('specs')}
                  >
                    Especificações
                  </button>
                </div>

                <div className="pdp-tabs-content">
                  {/* TAB 1: DESCRIÇÃO */}
                  {activeOverviewTab === 'desc' && (() => {
                    const descText = currentProduct.description || 'Experimente a máxima potência e versatilidade! Produto com alto desempenho e qualidade.'
                    const isLongDesc = descText.length > 380
                    return (
                      <div className="pdp-gallery-description-content">
                        <div className={`pdp-tab-collapsible-wrapper ${isLongDesc && !isDescriptionExpanded ? 'collapsed' : ''}`}>
                          <div className="pdp-gallery-description-text" style={{ whiteSpace: 'pre-wrap', color: 'rgba(0,0,0,0.82)', fontSize: '15px', lineHeight: 1.65 }}>
                            {descText}
                          </div>
                          {isLongDesc && !isDescriptionExpanded && <div className="pdp-tab-fade-overlay" />}
                        </div>

                        {isLongDesc && (
                          <button
                            type="button"
                            className="pdp-tab-toggle-btn"
                            onClick={() => setIsDescriptionExpanded(!isDescriptionExpanded)}
                            aria-expanded={isDescriptionExpanded}
                          >
                            {isDescriptionExpanded ? (
                              <>
                                <span>Ver menos</span>
                                <ChevronDown size={14} style={{ transform: 'rotate(180deg)' }} />
                              </>
                            ) : (
                              <>
                                <span>Ver mais</span>
                                <ChevronDown size={14} />
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )
                  })()}

                  {/* Especificações reais do produto, com o design da tabela comparativa. */}
                  {activeOverviewTab === 'specs' && (
                    <div className="pdp-tab-specs-pane">
                      <div className="pdp-specs-compare-block">
                        <h3 className="pdp-specs-compare-title">Dados do produto</h3>
                        <div className="teknix-ref-table-wrap">
                          <table className="teknix-ref-compare-table pdp-real-specs-table">
                            <thead><tr><th scope="col" className="th-attr">Característica</th><th scope="col" className="th-model">Detalhes do produto</th></tr></thead>
                            <tbody>
                                <tr>
                                  <th>Marca</th>
                                  <td>
                                    <Link to={`/marca/${brandSlug}`} style={{ color: '#1748d8', textDecoration: 'none', fontWeight: 500 }}>
                                      {currentProduct.brand || 'Tambli'}
                                    </Link>
                                  </td>
                                </tr>
                              <tr>
                                <th>Modelo</th>
                                <td>{currentProduct.model || currentProduct.name}</td>
                              </tr>
                              <tr>
                                <th>SKU / Código</th>
                                <td><code>{currentProduct.sku}</code></td>
                              </tr>
                              {Array.isArray(currentProduct.specifications) && currentProduct.specifications.length > 0 ? (
                                currentProduct.specifications.map((spec: any, idx: number) => {
                                  let label = '';
                                  let value = '';
                                  if (typeof spec === 'string') {
                                    const parts = spec.split(':');
                                    label = parts[0];
                                    value = parts.slice(1).join(':').trim();
                                  } else if (spec && typeof spec === 'object') {
                                    label = spec.label || spec.name || '';
                                    value = spec.value || '';
                                  }
                                  
                                  if (!label) return null;
                                  return (
                                    <tr key={idx}>
                                      <th>{label}</th>
                                      <td>{value}</td>
                                    </tr>
                                  );
                                })
                              ) : (
                                <tr>
                                  <td colSpan={2} style={{ textAlign: 'center', color: '#666', padding: '20px' }}>
                                    Nenhuma especificação adicional cadastrada para este produto.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="tkn-pdp-reviews-desktop-only">
                <ProductReviewsAndQA productKey={product.sku || product.id || product.slug || 'produto'} productName={product.name || 'este produto'} baseRatingScore={pricing.commerce.ratingScore ?? 0} baseRatingCount={pricing.commerce.ratingCount ?? 0} onRatingChange={(score, count) => setLiveRating({ score, count })} />
              </div>
            </div>

            {/* LADO DIREITO: INFORMAÇÕES, PREÇOS, QUANTIDADE, BOTÕES E FRETE */}
            {/* LADO DIREITO: INFORMAÇÕES, PREÇOS, QUANTIDADE, BOTÕES E FRETE (PADRÃO 1:1 MERCADO LIVRE) */}
            {/* LADO DIREITO: INFORMAÇÕES DO PRODUTO E CARD DE COMPRA COMPACTO (1:1 MERCADO LIVRE) */}
            <Editable as="div" widgetId="product-control-12" className="container-info ml-pdp-container">
              <EditableFlow id="product-info-column" label="Informações do produto" compact>

              {/* 1. Linha superior: Condição, Vendas, Selo e Favoritar */}
              <div className="ml-pdp-top-line">
                <div className="ml-pdp-status-tags">
                  <span className="ml-pdp-condition-sold">
                    {commerce?.condition || (currentProduct as any).condition || 'Novo'}
                    <Editable as="span" widgetId="product-control-13" className="ml-pdp-sep">|</Editable>
                    {commerce?.soldCount || (currentProduct as any).sold_count || '+10 mil vendidos'}
                  </span>
                </div>

              </div>

              {/* 2. Título do Produto */}
              <Editable as="h1" widgetId="product-5" className="ml-pdp-title notranslate">{cleanProductTitle(currentProduct.name)}</Editable>

              {pricing.offerActive && remainingSeconds > 0 && (
                <div className="ml-pdp-flash-ribbon">
                  <Editable as="span" widgetId="product-control-24" className="ml-pdp-flash-tag">
                    OFERTA RELÂMPAGO
                  </Editable>
                  <OfferCountdownParts seconds={remainingSeconds} />
                </div>
              )}

              {/* Marca & Loja / Vendedor - Links Internos Oficiais */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2, marginBottom: 6, flexWrap: 'wrap', fontSize: '0.75rem', lineHeight: 1.3 }}>
                <span style={{ color: '#64748b' }}>
                  Marca:{' '}
                  <Link to={`/marca/${brandSlug}`} style={{ color: '#1748d8', fontWeight: 500, textDecoration: 'none' }}>
                    {currentProduct.brand || 'Tambli'}
                  </Link>
                </span>
                <span style={{ color: '#cbd5e1' }}>•</span>
                <span style={{ color: '#64748b' }}>
                  Vendido por:{' '}
                  <Link to={`/loja/${sellerSlug}`} style={{ color: '#1748d8', fontWeight: 500, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    {sellerName.replace(' Oficial', '')}
                    <svg width="16" height="16" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" aria-label="Loja verificada" style={{ display: 'inline-block', flexShrink: 0, position: 'relative', top: '-0.5px' }}>
                      <path fill="#2F9BEF" d="M36 5 L29 16 L17 17 L16 29 L6 36 L11 47 L6 59 L16 66 L17 78 L29 79 L36 89 L47 84 L59 89 L66 79 L78 78 L79 66 L89 59 L84 48 L89 36 L79 29 L78 17 L66 16 L59 5 L48 11 Z"/>
                      <path d="M31 48 L42 59 L64 37" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="square" strokeLinejoin="miter"/>
                    </svg>
                  </Link>
                </span>
              </div>

              {/* 3. Avaliação Estrelas */}
              {((liveRating?.score ?? pricing.commerce.ratingScore ?? 0) > 0) && (
                <Editable as="div" widgetId="product-rating" widgetType="productRating" editorKind="widget" renderContent={false} className="ml-pdp-rating-row">
                  <span className="ml-pdp-rating-num">{(liveRating?.score ?? pricing.commerce.ratingScore ?? 0).toFixed(1)}</span>
                  <div className="ml-pdp-stars">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <span key={i} style={{ opacity: i < Math.round(liveRating?.score ?? pricing.commerce.ratingScore ?? 0) ? 1 : 0.3 }}>★</span>
                    ))}
                  </div>
                  <span className="ml-pdp-rating-count">({liveRating?.count ?? pricing.commerce.ratingCount})</span>
                </Editable>
              )}

              {/* 4. Bloco de Preço e Oferta Compacto */}
              <Editable as="div" widgetId="product-control-23" className="ml-pdp-price-section">
                {/* Preço Original Riscado */}
                {discountPercent > 0 && (
                  <span className="ml-pdp-old-price">{formatMoney(oldPrice)}</span>
                )}

                <div className="ml-pdp-main-price-row">
                  <span className="ml-pdp-price-amount">
                    R$ {pixInt}<sup className="ml-pdp-price-cents">{pixCents}</sup>
                  </span>
                  {discountPercent > 0 && (
                    <span className="ml-pdp-discount-badge">{discountPercent}% OFF</span>
                  )}
                </div>

                <div className="ml-pdp-installment-line">
                  ou {formatMoney(cardPrice)} em <strong style={{ color: '#059669' }}>{commerce.installments || 10}x {formatMoney(pricing.installment || (cardPrice / (commerce.installments || 10)))} sem juros</strong>
                </div>

                <div className="ml-pdp-payment-wrapper" ref={paymentPopoverRef}>
                  <div className="ml-pdp-payment-trigger-row">
                    <div
                      className="ml-pdp-mini-flags"
                      onClick={() => setShowPaymentPopover(!showPaymentPopover)}
                      title="Ver opções de pagamento"
                    >
                      <img src="https://http2.mlstatic.com/storage/logos-api-admin/a5f047d0-9be0-11ec-aad4-c3381f368aaf-m.svg" alt="Visa" className="ml-mini-flag" />
                      <img src="https://http2.mlstatic.com/storage/logos-api-admin/9cf818e0-723a-11f0-a459-cf21d0937aeb-m.svg" alt="Mastercard" className="ml-mini-flag" />
                      <img src="https://http2.mlstatic.com/storage/logos-api-admin/bb7c7bb0-adec-11f0-92e6-59fb0bcb38c2-m.svg" alt="Elo" className="ml-mini-flag" />
                      <img src="https://http2.mlstatic.com/storage/logos-api-admin/b2c93a40-f3be-11eb-9984-b7076edb0bb7-m.svg" alt="American Express" className="ml-mini-flag" />
                      <img src="https://http2.mlstatic.com/storage/logos-api-admin/f99fcca0-f3bd-11eb-9984-b7076edb0bb7-m.svg" alt="Pix" className="ml-mini-flag" />
                    </div>
                    <button
                      type="button"
                      className="ml-pdp-payment-link"
                      onClick={() => setShowPaymentPopover(!showPaymentPopover)}
                      aria-expanded={showPaymentPopover}
                    >
                      Ver meios de pagamento
                    </button>
                  </div>

                  {/* POPUP / POPOVER LOGO ABAIXO */}
                  {showPaymentPopover && (
                    <div className="ml-pdp-payment-popover" role="dialog" aria-label="Opções de pagamento">
                      <div className="ml-pdp-popover-header">
                        <strong>Opções de pagamento</strong>
                        <button
                          type="button"
                          className="ml-pdp-popover-close"
                          onClick={() => setShowPaymentPopover(false)}
                          aria-label="Fechar popup de pagamento"
                        >
                          ✕
                        </button>
                      </div>

                      <div className="ml-pdp-popover-body">
                        <div className="ml-pdp-popover-item">
                          <span className="ml-pdp-popover-item-title">Cartão de crédito</span>
                          <span className="ml-pdp-popover-item-desc">
                            Em até <strong>{commerce.installments || 10}x {formatMoney(pricing.installment || (cardPrice / (commerce.installments || 10)))} sem juros</strong>
                          </span>
                          <div className="ml-pdp-popover-flags">
                            <img src="https://http2.mlstatic.com/storage/logos-api-admin/a5f047d0-9be0-11ec-aad4-c3381f368aaf-m.svg" alt="Visa" />
                            <img src="https://http2.mlstatic.com/storage/logos-api-admin/9cf818e0-723a-11f0-a459-cf21d0937aeb-m.svg" alt="Mastercard" />
                            <img src="https://http2.mlstatic.com/storage/logos-api-admin/bb7c7bb0-adec-11f0-92e6-59fb0bcb38c2-m.svg" alt="Elo" />
                            <img src="https://http2.mlstatic.com/storage/logos-api-admin/b2c93a40-f3be-11eb-9984-b7076edb0bb7-m.svg" alt="American Express" />
                          </div>
                        </div>

                        <div className="ml-pdp-popover-item">
                          <span className="ml-pdp-popover-item-title">Pix à vista</span>
                          <span className="ml-pdp-popover-item-desc">
                            <strong style={{ color: '#059669' }}>{formatMoney(pixPrice)}</strong> com aprovação imediata
                          </span>
                        </div>

                        <div className="ml-pdp-popover-item">
                          <span className="ml-pdp-popover-item-title">Boleto bancário</span>
                          <span className="ml-pdp-popover-item-desc">
                            <strong>{formatMoney(cardPrice)}</strong> à vista (vencimento em 3 dias)
                          </span>
                        </div>
                      </div>

                      <div className="ml-pdp-popover-footer">
                        <button
                          type="button"
                          className="ml-pdp-popover-saiba-mais-btn"
                          onClick={() => {
                            setShowPaymentPopover(false)
                            setShowPaymentModal(true)
                          }}
                        >
                          Saiba mais
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </Editable>

              {/* 5. CARD DE COMPRA RESUMIDO & MODERNO */}
              {(() => {
                const variantKeys = ['Voltagem', 'Tensão', 'Cor', 'Tamanho', 'Capacidade']
                const specs = currentProduct.specifications && typeof currentProduct.specifications === 'object' && !Array.isArray(currentProduct.specifications)
                  ? (currentProduct.specifications as unknown as Record<string, unknown>)
                  : {}
                const variantGroups = variantKeys
                  .map((key) => {
                    const matchedKey = Object.keys(specs).find((k) => k.toLowerCase() === key.toLowerCase())
                    if (!matchedKey) return null
                    const rawVal = String(specs[matchedKey] ?? '').trim()
                    const options = rawVal.split(/[|,;/]+/).map((s) => s.trim()).filter(Boolean)
                    if (options.length < 2) return null
                    return { label: matchedKey, options }
                  })
                  .filter(Boolean) as { label: string; options: string[] }[]

                if (variantGroups.length === 0) return null
                return (
                  <div className="tkn-pdp-variants" aria-label="Variações do produto">
                    {variantGroups.map((group) => {
                      const activeOpt = selectedVariants[group.label] || group.options[0]
                      return (
                        <div key={group.label} className="tkn-pdp-variant-group">
                          <div className="tkn-pdp-variant-label">
                            {group.label}: <strong>{activeOpt}</strong>
                          </div>
                          <div className="tkn-pdp-variant-pills">
                            {group.options.map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                className={`tkn-pdp-variant-pill ${activeOpt === opt ? 'active' : ''}`}
                                onClick={() => setSelectedVariants((prev) => ({ ...prev, [group.label]: opt }))}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              })()}

              <div className="ml-pdp-buy-box">
                {availableStock > 0 && (
                  <div style={{ fontSize: 13, fontWeight: 500, color: availableStock <= 5 ? '#b45309' : '#15803d', marginBottom: 10 }}>
                    {availableStock <= 5
                      ? `Últimas ${availableStock} ${availableStock === 1 ? 'unidade disponível' : 'unidades disponíveis'}`
                      : `Estoque disponível (${availableStock} unidades)`}
                  </div>
                )}
                {/* 1. Botões de Compra (Layout da Plataforma Jet) */}
                {availableStock > 0 ? (
                  <div className="flex buy-wish" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
                    <div className="jet-product-quantity" style={{ display: 'flex', border: '1px solid #e5e7eb', borderRadius: 8, height: 48, background: '#fff' }}>
                      <Editable as="button" widgetId="product-control-32" type="button" className="minus" aria-label="Menos" disabled={normalizedQuantity <= 1} onClick={() => setQuantity(q => Math.max(1, q - 1))} style={{ width: 40, border: 'none', background: 'transparent', fontSize: '1.2rem', cursor: normalizedQuantity <= 1 ? 'not-allowed' : 'pointer', opacity: normalizedQuantity <= 1 ? 0.45 : 1 }}>-</Editable>
                      <input aria-label="Quantidade" id="quantityItemDetail" className="quantity" type="tel" inputMode="numeric" min="1" max={availableStock} value={normalizedQuantity} onChange={e => {
                        const digits = e.target.value.replace(/\D/g, '')
                        const enteredQuantity = Number(digits)
                        setQuantity(digits ? Math.min(Math.max(1, enteredQuantity), availableStock) : 1)
                      }} style={{ width: 40, border: 'none', textAlign: 'center', fontWeight: 600, fontSize: '1rem', color: '#111827' }} />
                      <Editable as="button" widgetId="product-control-33" type="button" className="plus" aria-label="Mais" disabled={normalizedQuantity >= availableStock} onClick={() => setQuantity(q => Math.min(availableStock, q + 1))} style={{ width: 40, border: 'none', background: 'transparent', fontSize: '1.2rem', cursor: normalizedQuantity >= availableStock ? 'not-allowed' : 'pointer', opacity: normalizedQuantity >= availableStock ? 0.45 : 1 }}>+</Editable>
                    </div>

                    <div className="jet-product-add-cart" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <div className="btn-one-click" style={{ flex: 1 }}>
                        <Editable as="button" widgetId="product-control-34" type="button" className="one-click" onClick={handleOneClickBuy} style={{ width: '100%', height: 48, background: '#1748d8', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, fontSize: '1rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s' }} onMouseOver={(e: any) => e.currentTarget.style.background = '#1034b5'} onMouseOut={(e: any) => e.currentTarget.style.background = '#1748d8'}>
                          Comprar <ChevronRight size={18} style={{ marginLeft: 6 }} />
                        </Editable>
                      </div>
                      <div className="btn-buy" style={{ width: '100%' }}>
                        <Editable as="button" widgetId="product-control-35" type="button" className="add-cart" onClick={handleAddToCart} style={{ width: '100%', height: 48, background: '#fff', color: '#1748d8', border: '1px solid #1748d8', borderRadius: 8, fontWeight: 700, fontSize: '1rem', cursor: 'pointer', transition: 'background 0.2s' }} onMouseOver={(e: any) => e.currentTarget.style.background = '#F7F7F7'} onMouseOut={(e: any) => e.currentTarget.style.background = '#fff'}>
                          Adicionar ao Carrinho
                        </Editable>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="tkx-out-of-stock-banner">
                    <p>Produto esgotado, clique no botão abaixo para ser avisado quando chegar</p>
                    <button type="button" className="tkx-btn-notify-stock" onClick={() => setShowStockNotifyModal(true)}>Quero ser avisado</button>
                  </div>
                )}

                {/* 2. Frete (Físico) ou Entrega Digital Imediata (Digital / Serviço) */}
                {isDigitalProduct ? (
                  <div className="tkx-digital-delivery-card" style={{ 
                    marginBottom: 24, 
                    background: '#ffffff', 
                    border: '1px solid #e2e8f0', 
                    borderRadius: 12, 
                    padding: '16px 18px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div style={{ 
                        width: 42, 
                        height: 42, 
                        borderRadius: 10, 
                        background: '#ecfdf5', 
                        color: '#059669', 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center', 
                        flexShrink: 0 
                      }}>
                        <Download size={22} />
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                          <strong style={{ fontSize: '0.95rem', color: '#0f172a', fontWeight: 700 }}>
                            Produto Digital / Download Imediato
                          </strong>
                          <span style={{ fontSize: '0.72rem', background: '#dcfce7', color: '#15803d', padding: '2px 8px', borderRadius: 4, fontWeight: 700 }}>
                            SEM FRETE
                          </span>
                        </div>
                        <p style={{ fontSize: '0.82rem', color: '#64748b', margin: 0, lineHeight: 1.4 }}>
                          Sem custo de envio. O acesso e os arquivos ficam disponíveis instantaneamente para baixar na sua conta Tambli após a confirmação do pagamento.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="jet-product-freight-calculation" style={{ 
                  marginBottom: 24, 
                  background: '#ffffff', 
                  border: '1px solid #e2e8f0', 
                  borderRadius: 12, 
                  padding: '16px 18px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.95rem', fontWeight: 600, color: '#000000' }}>
                      <Truck size={18} style={{ color: '#1748d8' }} />
                      <span>Calcular frete e prazo</span>
                    </div>
                    <a 
                      href="https://buscacepinter.correios.com.br/app/endereco/index.php" 
                      target="_blank" 
                      rel="noreferrer" 
                      style={{ fontSize: '0.8rem', color: '#000000', textDecoration: 'none', fontWeight: 600 }}
                    >
                      Não sei meu CEP
                    </a>
                  </div>

                  <div className="freight-container">
                    <form 
                      className="freight-input" 
                      onSubmit={handleCalculateFreight} 
                      style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        position: 'relative', 
                        background: '#F7F7F7', 
                        border: '1.5px solid #cbd5e1', 
                        borderRadius: 8, 
                        overflow: 'hidden', 
                        height: 44, 
                        padding: '2px 4px 2px 14px',
                        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
                        transition: 'border-color 0.2s'
                      }}
                    >
                      <input 
                        type="tel" 
                        placeholder="00000-000" 
                        maxLength={9} 
                        id="zipcode"
                        value={cep} 
                        onChange={e => {
                          const val = e.target.value.replace(/\D/g, '')
                          let formatted = val
                          if (val.length > 5) {
                            formatted = `${val.slice(0, 5)}-${val.slice(5, 8)}`
                          }
                          setCep(formatted)
                          if (val.length === 8) {
                            handleCalculateFreight(undefined, val)
                          }
                        }} 
                        style={{ 
                          flex: 1, 
                          background: 'transparent', 
                          border: 'none', 
                          padding: '0', 
                          fontWeight: 600, 
                          fontSize: '0.95rem', 
                          color: '#0f172a', 
                          outline: 'none',
                          letterSpacing: '0.5px'
                        }}
                      />
                      <button 
                        type="submit" 
                        disabled={freightLoading || cep.replace(/\D/g, '').length < 8} 
                        style={{ 
                          background: (freightLoading || cep.replace(/\D/g, '').length < 8) ? '#d1d5db' : '#1748d8',
                          color: (freightLoading || cep.replace(/\D/g, '').length < 8) ? '#6b7280' : '#ffffff',
                          border: 'none', 
                          borderRadius: 6,
                          height: 36,
                          padding: '0 16px',
                          fontSize: '0.85rem',
                          fontWeight: 600,
                          cursor: (freightLoading || cep.replace(/\D/g, '').length < 8) ? 'not-allowed' : 'pointer',
                          opacity: (freightLoading || cep.replace(/\D/g, '').length < 8) ? 0.6 : 1,
                          display: 'flex', 
                          alignItems: 'center',
                          gap: 6,
                          transition: 'background 0.2s'
                        }}
                      >
                        {freightLoading ? (
                          <>
                            <TambliLoader compact active size={16} />
                            <span>Calculando...</span>
                          </>
                        ) : (
                          <>
                            <Search size={15} />
                            <span>Calcular</span>
                          </>
                        )}
                      </button>
                    </form>

                    {cepPreview && (
                      <div style={{ marginTop: 6, fontSize: '0.8rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <CheckCircle2 size={14} style={{ color: '#16a34a', flexShrink: 0 }} />
                        <span>Entrega para: <strong>{cepPreview.neighborhood ? `${cepPreview.neighborhood}, ` : ''}{cepPreview.city} - {cepPreview.state}</strong></span>
                      </div>
                    )}

                    {freightError && (
                      <div style={{ color: '#ef4444', fontSize: '0.82rem', marginTop: 8 }}>
                        {freightError}
                      </div>
                    )}
                    
                    {freightCalculated && sortedFreight.length > 0 && (
                      <div className="result" style={{ marginTop: 14 }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {displayedFreight.map((opt, i) => {
                            const companyName = typeof opt.company === 'object' ? opt.company?.name : opt.company
                            const isFree = Number(opt.price) === 0
                            const days = parseInt(String(opt.delivery_time || '0')) || 0
                            const logoUrl = getCarrierLogo(companyName, opt.name)
                            const displayName = opt.name?.toLowerCase().includes((companyName || '').toLowerCase())
                              ? opt.name
                              : `${companyName || ''} ${opt.name || ''}`.trim()

                            return (
                              <div 
                                key={i} 
                                style={{ 
                                  display: 'flex', 
                                  alignItems: 'center', 
                                  justifyContent: 'space-between', 
                                  padding: '12px 14px', 
                                  background: '#ffffff', 
                                  border: '1px solid #e2e8f0', 
                                  borderRadius: 8, 
                                  gap: 12,
                                  transition: 'all 0.15s ease'
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                                  <div style={{ 
                                    width: 68, 
                                    height: 32, 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    justifyContent: 'center', 
                                    flexShrink: 0
                                  }}>
                                    {logoUrl ? (
                                      <img 
                                        src={logoUrl} 
                                        alt={displayName} 
                                        style={{ maxWidth: 68, maxHeight: 30, objectFit: 'contain', display: 'block' }} 
                                      />
                                    ) : (
                                      <Truck size={20} color="#64748b" />
                                    )}
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                                    <span style={{ 
                                      fontWeight: 500, 
                                      fontSize: '0.88rem', 
                                      color: '#1e293b', 
                                      whiteSpace: 'nowrap', 
                                      overflow: 'hidden', 
                                      textOverflow: 'ellipsis' 
                                    }}>
                                      {displayName}
                                    </span>
                                    <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 400 }}>
                                      {days === 0 ? 'Entrega expressa' : `Chega em até ${days} ${days === 1 ? 'dia útil' : 'dias úteis'}`}
                                    </span>
                                  </div>
                                </div>

                                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                  <span style={{ 
                                    fontWeight: 600, 
                                    fontSize: '0.95rem', 
                                    color: isFree ? '#16a34a' : '#0f172a' 
                                  }}>
                                    {isFree ? 'Grátis' : formatMoney(Number(opt.price))}
                                  </span>
                                </div>
                              </div>
                            )
                          })}
                        </div>

                        {sortedFreight.length > 3 && (
                          <button
                            type="button"
                            onClick={() => setShowAllFreight(!showAllFreight)}
                            style={{
                              width: '100%',
                              marginTop: 10,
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
                            {showAllFreight ? (
                              <>
                                <span>Mostrar menos opções</span>
                                <ChevronUp size={15} />
                              </>
                            ) : (
                              <>
                                <span>Ver mais {sortedFreight.length - 3} opções de entrega</span>
                                <ChevronDown size={15} />
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}
                    {freightCalculated && sortedFreight.length === 0 && (
                      <p style={{ marginTop: 12, fontSize: 13, color: '#64748b' }}>
                        {commerce.freeShipping ? `✓ Frete grátis confirmado para ${deliveryCep || cep}!` : `Nenhuma opção de frete encontrada para ${deliveryCep || cep}.`}
                      </p>
                    )}
                  </div>
                </div>
                )}

                {/* 3. Ações Extras de Contato / Disponibilidade */}
                <div className="tkx-extra-actions">
                  <button type="button" className="tkx-btn-immediate">Disponível</button>
                  <a href={`https://api.whatsapp.com/send?phone=5511920505472&text=${encodeURIComponent(`Olá, tenho dúvidas sobre o produto: ${currentProduct.name} - Código: ${currentProduct.sku || '58'}`)}`} target="_blank" rel="noreferrer" className="tkx-btn-whatsapp">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" style={{ flexShrink: 0 }}><path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2z"/></svg>
                    Dúvidas
                  </a>
                </div>

                {/* 4. Selos de Garantia e Proteção Tambli */}
                <div className="tkn-pdp-guarantees" aria-label="Garantias da compra">
                  <div className="tkn-pdp-guarantee-item">
                    <RotateCcw size={16} className="tkn-pdp-guarantee-icon" />
                    <div>
                      <strong>Devolução grátis.</strong> Você tem 30 dias a partir da data de recebimento.
                    </div>
                  </div>
                  <div className="tkn-pdp-guarantee-item">
                    <ShieldCheck size={16} className="tkn-pdp-guarantee-icon" />
                    <div>
                      <strong>Compra Garantida Tambli.</strong> Receba o produto que espera ou devolvemos seu dinheiro.
                    </div>
                  </div>
                  <div className="tkn-pdp-guarantee-item">
                    <Award size={16} className="tkn-pdp-guarantee-icon" />
                    <div>
                      <strong>Garantia de fábrica.</strong> Cobertura oficial com Nota Fiscal Eletrônica (NF-e).
                    </div>
                  </div>
                </div>

                {/* 5. Adicionar à Lista de Presentes */}
                <button
                  type="button"
                  onClick={openGiftListPicker}
                  style={{
                    marginTop: 14,
                    width: '100%',
                    height: 38,
                    borderRadius: 8,
                    border: '1px solid #e5e7eb',
                    background: '#f5f5f7',
                    color: '#111827',
                    fontSize: 13,
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    cursor: 'pointer',
                  }}
                >
                  <List size={15} />
                  <span>Adicionar a uma lista</span>
                </button>
              </div>

              {/* Destaques rápidos do produto (O que você precisa saber) */}
              {(() => {
                const specEntries = currentProduct.specifications && typeof currentProduct.specifications === 'object'
                  ? Object.entries(currentProduct.specifications)
                      .filter(([, val]) => val !== null && val !== undefined && String(val).trim() !== '')
                      .slice(0, 4)
                  : []
                const fallbackHighlights = [
                  currentProduct.brand ? `Marca oficial ${currentProduct.brand}` : null,
                  'Envio rápido com rastreamento e Nota Fiscal (NF-e)',
                  'Pagamento seguro com desconto exclusivo no Pix',
                ].filter(Boolean) as string[]
                const items = specEntries.length > 0
                  ? specEntries.map(([k, v]) => `${k}: ${String(v)}`)
                  : fallbackHighlights
                if (items.length === 0) return null
                return (
                  <div className="tkn-pdp-highlights">
                    <h3 className="tkn-pdp-highlights-title">O que você precisa saber</h3>
                    <ul className="tkn-pdp-highlights-list">
                      {items.map((text, idx) => (
                        <li key={idx}>{text}</li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      className="tkn-pdp-highlights-link"
                      onClick={() => {
                        setActiveOverviewTab('specs')
                        document.getElementById('pdp-main-description')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }}
                    >
                      Ver especificações completas
                    </button>
                  </div>
                )
              })()}

              <aside className="ml-pdp-store-card" aria-label={`Informações da loja ${sellerName}`}>
                <h2>Informações da loja</h2>
                <div className="ml-pdp-store-heading">
                  <div className="ml-pdp-store-logo" aria-hidden="true">
                    <img src="/tambli-icon.svg" alt={`Logo ${sellerName}`} />
                  </div>
                  <div>
                    <strong>{sellerName.replace(' Oficial', '')}</strong>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      Loja Oficial
                      <svg width="16" height="16" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" aria-label="Loja verificada" style={{ display: 'inline-block', flexShrink: 0, position: 'relative', top: '-0.5px' }}>
                        <path fill="#2F9BEF" d="M36 5 L29 16 L17 17 L16 29 L6 36 L11 47 L6 59 L16 66 L17 78 L29 79 L36 89 L47 84 L59 89 L66 79 L78 78 L79 66 L89 59 L84 48 L89 36 L79 29 L78 17 L66 16 L59 5 L48 11 Z"/>
                        <path d="M31 48 L42 59 L64 37" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="square" strokeLinejoin="miter"/>
                      </svg>
                    </span>
                  </div>
                </div>
                <div className="ml-pdp-store-actions">
                  <a href="https://api.whatsapp.com/send?phone=5511920505472" target="_blank" rel="noreferrer">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" /><path d="M8 10h8M8 14h5" /></svg>
                    Fale conosco
                  </a>
                  <a href="https://www.instagram.com/tambli/" target="_blank" rel="noreferrer">+ Seguir</a>
                </div>
                <div className="ml-pdp-store-meter" aria-label="Reputação excelente"><span /></div>
                <div className="ml-pdp-store-metrics">
                  <div><b>Verificada</b><span>Loja oficial</span></div>
                  <div><b>Entrega</b><span>No prazo</span></div>
                  <div><b>Atendimento</b><span>Responde rápido</span></div>
                </div>
                <Link to={`/loja/${sellerSlug}`} className="ml-pdp-store-link">Ver mais sobre a loja</Link>
              </aside>
              <BuyBoxOffersCard
                productId={product.id}
                productName={product.name}
                productEan={(product as any).ean || (product as any).gtin || null}
                productSku={product.sku || null}
                onSelectOffer={(rankedOffer) => {
                  addToCart({
                    id: `${product.id}__${rankedOffer.offer.id}`,
                    sku: rankedOffer.offer.sellerSku || product.sku || product.id,
                    slug: product.slug || undefined,
                    name: `${product.name} (${rankedOffer.sellerName})`,
                    price: rankedOffer.effectivePrice,
                    image: (Array.isArray(product.images) && product.images[0]) || product.image_url || '',
                    stock: rankedOffer.stock,
                    quantity: Math.min(quantity, rankedOffer.stock),
                    seller_id: rankedOffer.offer.sellerId,
                    seller_name: rankedOffer.sellerName,
                    offer_id: rankedOffer.offer.id,
                  })
                  navigate('/sacola')
                }}
              />
              </EditableFlow>
            </Editable>
          </div>
        </div>
      </div>

      {presentationImages.length > 0 && (
        <section className="teknix-product-presentation-images" aria-label="Apresentação do produto">
          <div className="teknix-ref-container" style={{ width: '100%', maxWidth: 1292, padding: 0 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 0, width: '100%' }}>
              {presentationImages.map((image: string, index: number) => (
                <img key={`${image}-${index}`} src={image} alt={`${currentProduct.name} — imagem ${index + 1}`} style={{ width: '100%', maxWidth: '100%', height: 'auto', display: 'block', objectFit: 'contain' }} />
              ))}
            </div>
          </div>
        </section>
      )}

      {displayFaqs.length > 0 && (
        <section className="teknix-product-questions" aria-label="Perguntas e respostas">
          <div className="teknix-ref-container" style={{ padding: '64px 24px 32px', boxSizing: 'border-box' }}>
            <h2 className="teknix-questions-title">Perguntas e respostas sobre o produto</h2>
            <div style={{ display: 'grid', gap: 12 }}>
              {displayFaqs.map((item: any, index: number) => (
                <details key={index} style={{ borderBottom: '1px solid #e5e7eb', padding: '12px 0' }}>
                  <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{item.question || item.q}</summary>
                  <p style={{ margin: '10px 0 0', lineHeight: 1.6, color: '#4b5563' }}>{item.answer || item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Showcase editorial — ativo para visualização */}
      {true && <Editable as="div" widgetId="product-control-36" className="ui container fluid description-section product-specifications-section" id="specifications">
        <div className="teknix-ref-showcase-root">
          






          {/* SEÇÃO 7.5: PRODUTOS RELACIONADOS (PADRÃO TAMBLI — SEM COMPETIR ACIMA DA DESCRIÇÃO) */}
          {related.length > 0 && (
            <section className="tkn-pdp-related-section" aria-label="Produtos relacionados">
              <div className="ui container">
                <div className="tkn-pdp-related-header">
                  <h2 className="tkn-pdp-related-title">Produtos relacionados</h2>
                </div>
                <div className="tkn-pdp-related-grid">
                  {related.slice(0, 6).map((relProduct) => {
                    const relPricing = productPricing(Number(relProduct.price || 0), relProduct.promo_price ?? null, relProduct.specifications)
                    const relImages = Array.isArray(relProduct.images) && relProduct.images.length > 0
                      ? relProduct.images
                      : [relProduct.image_url || '/placeholder.png']
                    const relItem = {
                      id: relProduct.id,
                      title: cleanProductTitle(relProduct.name),
                      img: relImages[0],
                      images: relImages,
                      reviews: relPricing.commerce.ratingCount ? `(${relPricing.commerce.ratingCount})` : '',
                      rating: relPricing.commerce.ratingScore,
                      ratingCount: relPricing.commerce.ratingCount,
                      pricePix: formatMoney(relPricing.pix),
                      oldPrice: relPricing.discount > 0 ? formatMoney(relPricing.base) : null,
                      discountBadge: relPricing.discount > 0 ? `${relPricing.discount}% OFF` : null,
                      commerceProduct: relProduct,
                      to: `/produto/${relProduct.sku || relProduct.id}`,
                    }
                    return <StorefrontProductCard key={relProduct.id} product={relItem} to={relItem.to} />
                  })}
                </div>
              </div>
            </section>
          )}

          {/* SEÇÃO 8: NOTAS LEGAIS E ISENÇÕES TÉCNICAS (FUNDO CINZA CLARO #F5F5F7) */}
          <div className="ui container tkn-pdp-reviews-mobile-only">
            <ProductReviewsAndQA productKey={product.sku || product.id || product.slug || 'produto'} productName={product.name || 'este produto'} baseRatingScore={pricing.commerce.ratingScore ?? 0} baseRatingCount={pricing.commerce.ratingCount ?? 0} onRatingChange={(score, count) => setLiveRating({ score, count })} />
          </div>

        </div>
      </Editable>}


      {/* MODAL: ADICIONAR À LISTA DE PRESENTES */}
      {showGiftModal && product && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.52)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Adicionar à lista de presentes"
          onClick={() => setShowGiftModal(false)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 420,
              background: '#ffffff',
              borderRadius: 16,
              padding: 24,
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.2)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: '#111827' }}>Adicionar a uma lista</h2>
              <button
                type="button"
                onClick={() => setShowGiftModal(false)}
                aria-label="Fechar"
                style={{ width: 32, height: 32, borderRadius: 999, border: 'none', background: '#f5f5f7', color: '#52525b', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>

            {userGiftLists.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16, maxHeight: 220, overflowY: 'auto' }}>
                {userGiftLists.map((list) => {
                  const isInList = list.itemIds.includes(product.id)
                  return (
                    <button
                      key={list.id}
                      type="button"
                      onClick={() => toggleProductInGiftList(list.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 14px',
                        borderRadius: 10,
                        border: `1px solid ${isInList ? '#1D5EFF' : '#e5e7eb'}`,
                        background: isInList ? '#eef2ff' : '#ffffff',
                        color: '#111827',
                        fontSize: 14,
                        fontWeight: 500,
                        cursor: 'pointer',
                      }}
                    >
                      <span>{list.name} <small style={{ color: '#6b7280' }}>({list.itemIds.length})</small></span>
                      {isInList ? <Check size={16} color="#1D5EFF" /> : <span style={{ fontSize: 12, color: '#1D5EFF', fontWeight: 600 }}>+ Adicionar</span>}
                    </button>
                  )
                })}
              </div>
            )}

            <form onSubmit={createQuickGiftList} style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                maxLength={40}
                placeholder="Nova lista (ex: Aniversário)"
                value={quickListName}
                onChange={(e) => setQuickListName(e.target.value)}
                style={{ flex: 1, height: 40, padding: '0 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
              />
              <button
                type="submit"
                disabled={!quickListName.trim()}
                style={{ height: 40, padding: '0 14px', borderRadius: 8, border: 'none', background: '#1D5EFF', color: '#ffffff', fontSize: 13, fontWeight: 600, cursor: 'pointer', opacity: quickListName.trim() ? 1 : 0.45 }}
              >
                Criar
              </button>
            </form>
          </div>
        </div>
      )}

      {/* BARRA FIXA DE COMPRA AO ROLAR (STICKY BUY BAR — PADRÃO TAMBLI) */}
      {showStickyNav && availableStock > 0 && (
        <div className="tkn-pdp-sticky-bar" role="region" aria-label="Compra rápida">
          <div className="tkn-pdp-sticky-inner">
            <div className="tkn-pdp-sticky-product">
              <img
                src={displayProductImages[0] || '/placeholder.png'}
                alt={currentProduct.name}
                className="tkn-pdp-sticky-thumb"
              />
              <div className="tkn-pdp-sticky-meta">
                <strong className="tkn-pdp-sticky-title">{cleanProductTitle(currentProduct.name)}</strong>
                <span className="tkn-pdp-sticky-price">
                  {formatMoney(pixPrice)} <small>no Pix</small>
                </span>
              </div>
            </div>
            <div className="tkn-pdp-sticky-actions">
              <button type="button" className="tkn-pdp-sticky-cart-btn" onClick={handleAddToCart}>
                Adicionar
              </button>
              <button type="button" className="tkn-pdp-sticky-buy-btn" onClick={handleOneClickBuy}>
                Comprar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LIGHTBOX EM TELA CHEIA DA GALERIA (PADRÃO TAMBLI) */}
      {lightboxOpen && displayProductImages.length > 0 && (
        <div
          className="tkn-pdp-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Visualização ampliada da imagem"
          onClick={() => setLightboxOpen(false)}
        >
          <div className="tkn-pdp-lightbox-topbar" onClick={(e) => e.stopPropagation()}>
            <span className="tkn-pdp-lightbox-counter">
              {activeImageIndex + 1} / {displayProductImages.length}
            </span>
            <button
              type="button"
              className="tkn-pdp-lightbox-close"
              onClick={() => setLightboxOpen(false)}
              aria-label="Fechar visualização"
            >
              <X size={20} />
            </button>
          </div>

          <div className="tkn-pdp-lightbox-stage" onClick={(e) => e.stopPropagation()}>
            {displayProductImages.length > 1 && (
              <button
                type="button"
                className="tkn-pdp-lightbox-nav prev"
                onClick={() => setActiveImageIndex((activeImageIndex - 1 + displayProductImages.length) % displayProductImages.length)}
                aria-label="Imagem anterior"
              >
                ‹
              </button>
            )}
            <img
              src={displayProductImages[activeImageIndex] || displayProductImages[0]}
              alt={currentProduct.name}
              className="tkn-pdp-lightbox-img"
            />
            {displayProductImages.length > 1 && (
              <button
                type="button"
                className="tkn-pdp-lightbox-nav next"
                onClick={() => setActiveImageIndex((activeImageIndex + 1) % displayProductImages.length)}
                aria-label="Próxima imagem"
              >
                ›
              </button>
            )}
          </div>
        </div>
      )}

    </EditableFlow></div></PageWidgets>
  )
}
