import EditableFlow from './page-widgets/EditableFlow'
import { Editable, useWidgetEdit, usePageWidgetState } from './page-widgets/PageWidgets'
import { useState, useEffect, useRef, useMemo } from 'react'
import { Link } from 'react-router-dom'
import './StorefrontHome.css'

import TeknixHeader from './TeknixHeader'
import TeknixFooter from './TeknixFooter'
import CartTray from './CartTray'
import CompareTray from './CompareTray'
import { Ads } from './Ads'
import StorefrontProductCard, { type CbProductItem } from './StorefrontProductCard'
import { getProducts } from '../services/products'
import { fetchPublishedCategories } from '../services/categories'
import type { CentralCategory } from '../../../../packages/core/src/categoryRules'
import { storefrontCard } from '../services/storefrontCommerce'
import type { Product } from '../types/database'
import { DEFAULT_WHATSAPP_SETTINGS, loadWhatsappSettings, type WhatsappSettings } from '../services/storeSettings'
import { useCart } from '../context/CartContext'

interface MosaicoCategory {
  name: string
  link: string
  bgType: 'promo' | 'blue'
  iconUrl: string
  badge?: string
  badgeSub?: string
  is_cutout?: boolean
  promoBg?: string
  cardBg?: string
}

const DEFAULT_MOSAIC_CONTENT = {
  title: 'Explore do seu jeito',
  subtitle: 'Categorias para começar uma nova descoberta.',
  show_section_title: false,
  show_arrows: true,
  card_shape: 'rounded',
  card_size: 90,
  items: [
    {
      name: 'Tecnologia',
      link: '/produtos?q=tecnologia',
      bgType: 'normal',
      iconUrl: '/images/referencias/macaco-hidraulico.webp',
      is_cutout: true
    },
    {
      name: 'Casa',
      link: '/produtos?q=casa',
      bgType: 'normal',
      iconUrl: '/images/referencias/morsa-de-bancada.webp',
      is_cutout: true
    },
    {
      name: 'Ferramentas',
      link: '/produtos?q=ferramentas',
      bgType: 'normal',
      iconUrl: '/images/referencias/pistola-de-pintura.webp',
      is_cutout: true
    },
    {
      name: 'Beleza',
      link: '/produtos?q=beleza',
      bgType: 'normal',
      iconUrl: '/images/referencias/pistola-de-lavagem.webp',
      is_cutout: true
    },
    {
      name: 'Moda',
      link: '/produtos?q=moda',
      bgType: 'normal',
      iconUrl: '/images/referencias/parafusadeira.webp',
      is_cutout: true
    },
    {
      name: 'Automotivo',
      link: '/produtos?q=automotivo',
      bgType: 'normal',
      iconUrl: '/images/referencias/lixadeira.webp',
      is_cutout: true
    },
    {
      name: 'Esporte',
      link: '/produtos?q=esporte',
      bgType: 'normal',
      iconUrl: '/images/referencias/macaco-hidraulico.webp',
      is_cutout: true
    },
    {
      name: 'Ver mais',
      link: '/produtos',
      bgType: 'normal',
      iconUrl: '/images/referencias/parafusadeira.webp',
      is_cutout: true
    }
  ]
}

export default function StorefrontHome() {
  const { items: cartItems } = useCart()
  // State das vitrines oficiais
  const [toastMessage] = useState<string | null>(null)
  const [whatsappSettings, setWhatsappSettings] = useState<WhatsappSettings | null>(null)
  const [rawProducts, setRawProducts] = useState<Product[]>([])
  const [featuredProductsList, setFeaturedProductsList] = useState<CbProductItem[]>([])
  const [recommendedProductsList, setRecommendedProductsList] = useState<CbProductItem[]>([])
  const [recommendedTitle, setRecommendedTitle] = useState<string>('Achamos que você vai gostar')

  useEffect(() => {
    let cancelled = false

    const load = () => {
      getProducts({ limit: 60 }).then(products => {
        if (cancelled) return
        const published = products.filter(p => p.store_meta?.published !== false && (p as any).is_site_published !== false)
        setRawProducts(published)
        
        const allMapped = published.map(storefrontCard)

        // Score estilo Mercado Livre para "Mais vendidos / Destaques" (quando não há busca prévia)
        const rankScore = (p: Product) => {
          const base = Number(p.price || 0)
          const promo = Number((p as any).promotional_price ?? (p as any).promo_price ?? 0)
          const discountPct = base > 0 && promo > 0 && promo < base ? ((base - promo) / base) * 100 : 0
          const sales = Number((p as any).sales_count ?? (p as any).sold_count ?? 0)
          const rating = Number((p as any).rating ?? 0)
          const hasStock = p.manage_stock === false || Number(p.stock ?? 1) > 0
          return (
            (hasStock ? 100 : 0) +
            (p.featured ? 40 : 0) +
            ((p as any).flash_sale ? 25 : 0) +
            Math.min(discountPct, 50) +
            Math.min(sales, 100) * 0.5 +
            rating * 5
          )
        }

        const rankedByBest = [...published].sort((a, b) => rankScore(b) - rankScore(a))
        const featuredTop = rankedByBest.slice(0, 6)
        const featuredIds = new Set(featuredTop.map((p) => p.id))
        setFeaturedProductsList(featuredTop.length > 0 ? featuredTop.map(storefrontCard) : allMapped.slice(0, 6))

        // Curadoria personalizada estilo Mercado Livre (SEM repetir os produtos da 1ª vitrine):
        const lastSearch =
          typeof window !== 'undefined'
            ? (localStorage.getItem('tambli_last_search') || '').trim()
            : ''
        const lastCategory =
          typeof window !== 'undefined'
            ? (localStorage.getItem('teknix_last_category') || '').trim()
            : ''

        const remainingPool = rankedByBest.filter((p) => !featuredIds.has(p.id))
        let recommended: Product[] = []
        let nextRecommendedTitle = 'Mais produtos para você'

        if (lastSearch.length >= 2) {
          const q = lastSearch.toLowerCase()
          recommended = remainingPool.filter((p) => {
            const hay = `${p.name || ''} ${(p as any).brand || ''} ${(p as any).category || ''} ${p.description || ''}`.toLowerCase()
            return hay.includes(q)
          })
          if (recommended.length > 0) {
            nextRecommendedTitle = `Inspirado na sua busca por "${lastSearch}"`
          }
        }

        if (recommended.length === 0 && lastCategory) {
          const catQ = lastCategory.toLowerCase()
          recommended = remainingPool.filter((p) => {
            const cat = String((p as any).category || p.category_id || '').toLowerCase()
            return cat.includes(catQ)
          })
          if (recommended.length > 0) {
            nextRecommendedTitle = 'Baseado na sua última visita'
          }
        }

        if (recommended.length === 0) {
          // Visitante novo: exibe somente produtos diferentes dos da 1ª prateleira (nunca duplica)
          recommended = remainingPool
          nextRecommendedTitle = 'Mais produtos na Tambli'
        }

        setRecommendedTitle(nextRecommendedTitle)
        setRecommendedProductsList(recommended.slice(0, 6).map(storefrontCard))
      })
    }

    load()

    // Ouve notificações de sincronização de catálogo e foco da janela
    window.addEventListener('focus', load)
    window.addEventListener('tambli:catalog-synced', load)
    const interval = setInterval(load, 3000)

    return () => {
      cancelled = true
      window.removeEventListener('focus', load)
      window.removeEventListener('tambli:catalog-synced', load)
      clearInterval(interval)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    loadWhatsappSettings().then(settings => {
      if (!cancelled) setWhatsappSettings(settings)
    }).catch(() => {
      if (!cancelled) setWhatsappSettings(DEFAULT_WHATSAPP_SETTINGS)
    })
    return () => { cancelled = true }
  }, [])
  const mosaicoTrackRef = useRef<HTMLDivElement>(null)

  const scrollMosaico = (dir: 1 | -1) => {
    if (mosaicoTrackRef.current) {
      mosaicoTrackRef.current.scrollBy({ left: dir * 320, behavior: 'smooth' })
    }
  }

  // Configurações administráveis do Mosaico de Categorias (HUB Page Builder)
  const widgetState = usePageWidgetState()
  const mosaicEdit = useWidgetEdit('home-mosaic')
  const mc = (mosaicEdit?.content || {}) as Record<string, any>
  const ms = (mosaicEdit?.style || {}) as Record<string, any>

  // Categorias ativas cadastradas em store_categories
  const [dbCategories, setDbCategories] = useState<CentralCategory[]>([])

  useEffect(() => {
    let cancelled = false
    fetchPublishedCategories()
      .then(cats => {
        if (!cancelled && Array.isArray(cats)) setDbCategories(cats)
      })
      .catch(err => {
        console.warn('Falha ao carregar categorias dinâmicas para o mosaico:', err)
      })
    return () => { cancelled = true }
  }, [])

  const rawMosaicItems: any[] = useMemo(() => {
    if (Array.isArray(mc.items) && mc.items.length > 0) {
      return mc.items
    }
    return DEFAULT_MOSAIC_CONTENT.items
  }, [mc.items])

  const mosaicoCategories: MosaicoCategory[] = useMemo(() => {
    // 1. Categorias dinâmicas ativas cadastradas no Hub (store_categories)
    const dbMosaicItems: MosaicoCategory[] = dbCategories
      .filter(c => c.show_in_mosaic !== false && (c.mosaic_image_url || c.image_url))
      .map(c => ({
        name: c.mosaic_label || c.name,
        link: `/categoria/${c.slug}`,
        bgType: 'normal' as any,
        iconUrl: c.mosaic_image_url || c.image_url || '',
        is_cutout: true
      }))

    const cleaned = rawMosaicItems
      .map(item => ({
        ...item,
        name: String(item.name || item.title || '').replace(/\s*\((?:cópia|copia)\)/gi, '').trim()
      }))
      .filter(item => {
        const lower = item.name.toLowerCase()
        if (!item.name || lower === 'use: desconto') return false
        return true
      })
      .map(item => ({
        name: item.name,
        link: String(item.link || item.url || '/produtos'),
        bgType: (item.bgType === 'promo' ? 'promo' : 'blue') as 'promo' | 'blue',
        iconUrl: String(item.iconUrl || item.image || item.src || ''),
        badge: item.badge ? String(item.badge) : undefined,
        badgeSub: item.badgeSub ? String(item.badgeSub) : undefined,
        is_cutout: item.is_cutout !== false,
        promoBg: item.promoBg,
        cardBg: item.cardBg
      }))

    // Mantém a porta de entrada ampla do marketplace; categorias publicadas complementam o trilho.
    const mergedList = [
      ...cleaned,
      ...dbMosaicItems.filter(item => !cleaned.some(defaultItem => defaultItem.name.toLowerCase() === item.name.toLowerCase()))
    ]

    let list = mergedList.length > 0 ? mergedList : (DEFAULT_MOSAIC_CONTENT.items as unknown as MosaicoCategory[])

    // Garantir exatamente pelo menos 8 itens duplicando itens existentes conforme solicitado
    if (list.length > 0 && list.length < 8) {
      const needed = 8 - list.length
      const duplicates = list.slice(0, needed).map(item => ({ ...item }))
      list = [...list, ...duplicates]
    }

    return list
  }, [rawMosaicItems, dbCategories])

  // Vitrines usam apenas produtos reais do catálogo — sem fallback hardcoded


  // ── Renderizador das Vitrines Verticais 1:1 (Compre hoje e Retire em 2h / Ofertas Mais Vendidas do Mês) ──
  const renderCbVerticalShelf = (
    widgetKey: string,
    title: string,
    products: CbProductItem[]
  ) => {
    const shelfLabel = widgetKey === 'featured' ? 'Vitrine: Produtos em Destaque' : 'Vitrine: Explore Nossos Produtos'
    return (
      <Editable
        widgetId={`${widgetKey}-shelf`}
        key={widgetKey}
        label={shelfLabel}
        widgetType="storefrontShelf"
        editorKind="container"
        globalKey="component:product-shelf"
        className={`ui container fluid cb-shelf-section${widgetKey === 'recommended' ? ' cb-shelf-section--recommended' : ''}`}
        content={{ title, limit: products.length, columns: 4 }}
      >
        <div className="ui container">
          <div className="cb-shelf-header">
            <h2 className="cb-shelf-title">{title}</h2>
          </div>
          <div className="cb-shelf-track-wrapper">
            <div className="cb-shelf-cards-grid">
              {(products.length % 2 ? [...products, {...products[0], id: `${products[0].id}-repeat`}] : products).map((p) => (
                <StorefrontProductCard instance={widgetKey} key={p.id} product={p} to={p.to} />
              ))}
            </div>
            <button
              className="cb-shelf-next-arrow"
              onClick={(event) => {
                const track = event.currentTarget.previousElementSibling as HTMLElement
                track.scrollTo({ left: track.scrollLeft + track.clientWidth >= track.scrollWidth - 2 ? 0 : track.scrollLeft + track.clientWidth, behavior: 'smooth' })
              }}
              aria-label="Próximos produtos"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#0033c6" strokeWidth="2.5">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          </div>
        </div>
      </Editable>
    )
  }

  return (
    <div className="hagor-home-root"><EditableFlow id="home" label="Home">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="hagor-toast" role="status">
          <span>✓ {toastMessage}</span>
        </div>
      )}

      {/* ── 1. HEADER PADRÃO OFICIAL CASAS BAHIA / TEKNIX ── */}
      <Ads position="promo-bar" />
      <TeknixHeader />
      <Ads position="global-header" />

      {/* ── 2. BANNER PRINCIPAL: usa o encaixe nativo da campanha ── */}
      <Ads position="home-hero" />

      {/* ── 3. CARROSSEL DE MOSAICOS / CATEGORIAS ── */}
      <Editable
        as="div"
        widgetId="home-mosaic"
        label="Mosaico de Categorias"
        widgetType="categoryMosaic"
        className="ui container fluid dsvia-mosaic-section"
        content={DEFAULT_MOSAIC_CONTENT}
        style={{
          ...(ms.background_color ? { backgroundColor: ms.background_color } : {}),
          ...(ms.padding_top ? { paddingTop: typeof ms.padding_top === 'number' ? `${ms.padding_top}px` : ms.padding_top } : {}),
          ...(ms.padding_bottom ? { paddingBottom: typeof ms.padding_bottom === 'number' ? `${ms.padding_bottom}px` : ms.padding_bottom } : {})
        }}
      >
        <div className="ui container">
          {mc.show_section_title && (
            <div className="dsvia-mosaic-header-group" style={{ marginBottom: 12 }}>
              {mc.title && <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: ms.title_color || '#000000' }}>{mc.title}</h2>}
              {mc.subtitle && <p style={{ fontSize: 13, color: '#6b7280', margin: '4px 0 0' }}>{mc.subtitle}</p>}
            </div>
          )}

          <div
            className="dsvia-mosaic-wrapper"
            onClick={e => {
              if (widgetState?.preview) {
                if ((e.target as HTMLElement)?.closest?.('.dsvia-slider-arrow')) return
                e.preventDefault()
                e.stopPropagation()
                widgetState.select('home-mosaic')
              }
            }}
          >
            {mc.show_arrows !== false && (
              <button
                className="dsvia-slider-arrow prev"
                onClick={() => scrollMosaico(-1)}
                aria-label="Categorias anteriores"
                style={{
                  ...(ms.arrow_color ? { color: ms.arrow_color } : {}),
                  ...(ms.arrow_bg ? { backgroundColor: ms.arrow_bg } : {})
                }}
              >
                ‹
              </button>
            )}

            <div className="dsvia-mosaic-track" ref={mosaicoTrackRef}>
              {mosaicoCategories.map((cat, idx) => {
                const cardSize = Number(mc.card_size || 90)
                const cardBorderRadius = ms.card_border_radius
                  ? (typeof ms.card_border_radius === 'number' ? `${ms.card_border_radius}px` : ms.card_border_radius)
                  : (mc.card_shape === 'circle' ? '50%' : mc.card_shape === 'square' ? '8px' : '20px')

                const cardStyle: React.CSSProperties = {
                  width: `${cardSize}px`,
                  height: `${cardSize}px`,
                  borderRadius: cardBorderRadius,
                  ...(cat.bgType === 'promo'
                    ? {
                        backgroundColor: ms.promo_bg || cat.promoBg || undefined,
                        borderColor: ms.promo_border_color || undefined
                      }
                    : {
                        backgroundColor: ms.card_bg || cat.cardBg || undefined
                      })
                }

                return (
                  <Link
                    to={cat.link}
                    key={idx}
                    className="dsvia-mosaic-item"
                    style={{ width: `${Math.max(100, cardSize + 20)}px` }}
                    onClick={e => {
                      if (widgetState?.preview) {
                        e.preventDefault()
                        e.stopPropagation()
                        widgetState.select('home-mosaic')
                      }
                    }}
                  >
                    <div
                      className={`dsvia-mosaic-card ${cat.bgType === 'promo' ? 'promo' : ''} ${cat.is_cutout ? 'is-cutout' : ''}`}
                      style={cardStyle}
                    >
                      {cat.bgType === 'promo' ? (
                        <div className="mosaico-promo-inner">
                          <span className="mosaico-promo-badge">{cat.badge || 'PROMO'}</span>
                          <span className="mosaico-promo-off">{cat.badgeSub || 'OFF'}</span>
                        </div>
                      ) : (
                        cat.iconUrl ? <img src={cat.iconUrl} alt={cat.name} loading="lazy" /> : null
                      )}
                    </div>
                    <span
                      className="dsvia-mosaic-label"
                      style={{
                        ...(ms.label_color ? { color: ms.label_color } : {}),
                        ...(ms.label_font_size ? { fontSize: typeof ms.label_font_size === 'number' ? `${ms.label_font_size}px` : ms.label_font_size } : {}),
                        maxWidth: `${Math.max(100, cardSize + 20)}px`
                      }}
                    >
                      {cat.name}
                    </span>
                  </Link>
                )
              })}
            </div>

            {mc.show_arrows !== false && (
              <button
                className="dsvia-slider-arrow next"
                onClick={() => scrollMosaico(1)}
                aria-label="Próximas categorias"
                style={{
                  ...(ms.arrow_color ? { color: ms.arrow_color } : {}),
                  ...(ms.arrow_bg ? { backgroundColor: ms.arrow_bg } : {})
                }}
              >
                ›
              </button>
            )}
          </div>
        </div>
      </Editable>

      {/* ── 4. VITRINE OFICIAL: DESCOBERTAS PARA VOCÊ (LAYOUT OFICIAL DO SITE) ── */}
      {featuredProductsList.length > 0 && renderCbVerticalShelf('featured', 'Descobertas para você', featuredProductsList)}

      {/* ── 5. CONTINUIDADE DA DESCOBERTA (PERSONALIZADO OU MAIS VENDIDOS) ── */}
      {recommendedProductsList.length > 0 && renderCbVerticalShelf('recommended', recommendedTitle, recommendedProductsList)}

      {/* ── 5B. BASEADO NO SEU CARRINHO (QUANDO HÁ ITENS NA SACOLA) ── */}
      {(() => {
        if (!cartItems || cartItems.length === 0 || rawProducts.length === 0) return null
        const cartIds = new Set(cartItems.map((c) => c.id))
        const cartNames = cartItems.map((c) => c.name.toLowerCase())
        const cartRelated = rawProducts
          .filter((p) => !cartIds.has(p.id))
          .sort((a, b) => {
            const aMatch = cartNames.some((n) => n.split(' ').some((w) => w.length > 3 && (a.name || '').toLowerCase().includes(w))) ? 1 : 0
            const bMatch = cartNames.some((n) => n.split(' ').some((w) => w.length > 3 && (b.name || '').toLowerCase().includes(w))) ? 1 : 0
            return bMatch - aMatch
          })
          .slice(0, 6)
          .map(storefrontCard)
        if (cartRelated.length === 0) return null
        return renderCbVerticalShelf('cart-based', 'Baseado no seu carrinho', cartRelated)
      })()}

      {/* ── 6. VISTOS RECENTEMENTE (HISTÓRICO DO CLIENTE) ── */}
      {(() => {
        let recentIds: string[] = []
        try {
          const raw = localStorage.getItem('tambli_recently_viewed')
          recentIds = raw ? JSON.parse(raw) : []
        } catch {}
        if (recentIds.length === 0) return null
        const allShelfItems = [...featuredProductsList, ...recommendedProductsList]
        const byId = new Map(allShelfItems.map((item) => [item.id, item]))
        const recentItems = recentIds.map((id) => byId.get(id)).filter((item): item is CbProductItem => Boolean(item))
        if (recentItems.length === 0) return null
        return renderCbVerticalShelf('recent', 'Vistos recentemente', recentItems)
      })()}

      {/* ── 14. RODAPÉ OFICIAL CASAS BAHIA COMPLETO ── */}
      <Ads position="global-footer" />
      <TeknixFooter />

      {/* Cart Tray flutuante */}
      <CartTray />

      {/* Compare Tray flutuante */}
      <CompareTray />

      {/* ── 13. FLOATING WHATSAPP BUTTON ── */}
      {whatsappSettings?.enabled && /^\d{10,15}$/.test(whatsappSettings.phoneNumber.replace(/\D/g, '')) && (
        <a
          href={`https://api.whatsapp.com/send?phone=${whatsappSettings.phoneNumber.replace(/\D/g, '')}&text=${encodeURIComponent(whatsappSettings.defaultMessage)}`}
          target="_blank"
          rel="noreferrer"
          className={`floatingWpp floatingWpp-${whatsappSettings.position}`}
          title="Fale conosco no WhatsApp"
          aria-label="Fale conosco no WhatsApp"
        >
          <svg className="floatingWpp-mark" viewBox="0 0 32 32" aria-hidden="true">
            <path fill="#fff" d="M16 3.2A12.8 12.8 0 0 0 5.08 22.7L3.2 28.8l6.3-1.84A12.8 12.8 0 1 0 16 3.2Zm0 23.32a10.5 10.5 0 0 1-5.35-1.46l-.38-.23-3.74 1.09 1.12-3.63-.25-.4A10.5 10.5 0 1 1 16 26.52Zm5.76-7.86c-.31-.16-1.83-.9-2.11-1-.28-.1-.49-.16-.7.16-.21.31-.8 1-.98 1.2-.18.21-.36.23-.67.08-.31-.16-1.32-.49-2.51-1.56-.93-.83-1.56-1.86-1.74-2.17-.18-.31-.02-.48.14-.64.14-.14.31-.36.46-.54.15-.18.2-.31.31-.52.1-.21.05-.39-.03-.54-.08-.16-.7-1.68-.96-2.3-.25-.6-.51-.52-.7-.53h-.59c-.21 0-.54.08-.82.39-.28.31-1.07 1.05-1.07 2.57s1.09 2.98 1.24 3.19c.15.21 2.14 3.27 5.18 4.58.72.31 1.28.5 1.72.64.72.23 1.38.2 1.9.12.58-.09 1.83-.75 2.09-1.47.26-.72.26-1.34.18-1.47-.08-.13-.28-.21-.59-.36Z"/>
          </svg>
        </a>
      )}

      {/* Floating pill de pré-visualização quando ?ads-edit=1 */}
      {typeof window !== 'undefined' && (new URLSearchParams(window.location.search).get('ads-edit') === '1' || new URLSearchParams(window.location.search).get('editor') === '1') && (
        <aside className="teknix-ads-preview-floating-bar">
          <Editable as="span" widgetId="home-control-7">Visualização de Áreas de ADS Ativa (?ads-edit=1)</Editable>
          <a href="http://localhost:5174/hub/ads" className="teknix-ads-preview-return-hub">
            Voltar para o HUB
          </a>
        </aside>
      )}
    </EditableFlow>
    </div>
  )
}
