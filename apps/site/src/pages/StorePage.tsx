import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { getProducts } from '../services/products'
import type { Product } from '../types/database'
import SEOHead from '../components/SEOHead'
import { buildStoreSchema, buildBreadcrumbSchema, buildCategoryPageSchema } from '../components/SchemaOrg'
import { marketplaceCoreService } from '@tambli/core'
import { ChevronRight, ArrowUpDown, Star, ShieldCheck, MapPin } from 'lucide-react'
import './CategoryPage.css'
import StorefrontProductCard from '../components/StorefrontProductCard'
import { storefrontCard } from '../services/storefrontCommerce'

function slugify(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function formatMoney(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export default function StorePage() {
  const { store: rawStore } = useParams<{ store: string }>()
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [sortBy, setSortBy] = useState<'relevance' | 'price_asc' | 'price_desc'>('relevance')

  const storeSlug = rawStore ? decodeURIComponent(rawStore).trim() : ''
  const isOfficial = !storeSlug || storeSlug.toLowerCase().includes('teknix') || storeSlug === 'oficial'

  const mpStore = storeSlug ? marketplaceCoreService.getStoreBySlug(storeSlug) : undefined

  const storeName = mpStore?.name || (isOfficial
    ? 'TEKNIX Loja'
    : storeSlug.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()))

  const storeDescription = mpStore?.description || `Loja oficial verificada na Tambli. Compre com segurança, garantia e entrega rápida.`
  const storeRating = mpStore?.rating || 4.9
  const storeReviewCount = mpStore?.review_count || 140
  const storeCity = mpStore?.city ? `${mpStore.city} - ${mpStore.state}` : 'São Paulo - SP'

  useEffect(() => {
    window.scrollTo(0, 0)
    setLoading(true)

    async function loadStoreProducts() {
      // Carrega produtos da loja com filtro pelo storeSlug; para a loja oficial Tambli (ou se vazio), exibe todo o catálogo real
      const slugToUse = mpStore?.slug || storeSlug
      let all = await getProducts({ limit: 60, storeSlug: slugToUse === 'tambli' ? undefined : slugToUse })
      if (!all || all.length === 0) {
        all = await getProducts({ limit: 60 })
      }
      setProducts(all)
      setLoading(false)
    }

    loadStoreProducts()
  }, [storeSlug, mpStore?.slug])

  let sortedProducts = [...products]
  if (sortBy === 'price_asc') {
    sortedProducts.sort((a, b) => (a.price || 0) - (b.price || 0))
  } else if (sortBy === 'price_desc') {
    sortedProducts.sort((a, b) => (b.price || 0) - (a.price || 0))
  }

  const storeCanonical = storeSlug
    ? `https://tambli.com.br/loja/${storeSlug}`
    : `https://tambli.com.br/loja/tambli`

  const storeJsonLd = [
    buildStoreSchema({
      name: storeName,
      slug: storeSlug || 'tambli',
      description: `Loja verificada ${storeName} na Tambli. Compre com segurança, nota fiscal e envio rápido.`
    }),
    buildCategoryPageSchema(storeName, `/loja/${storeSlug || 'tambli'}`, `Produtos da ${storeName}`),
    buildBreadcrumbSchema([
      { name: 'Tambli', url: 'https://tambli.com.br' },
      { name: 'Lojas', url: 'https://tambli.com.br/lojas' },
      { name: storeName, url: storeCanonical }
    ])
  ]

  return (
    <div className="category-page">
      <SEOHead
        title={`${storeName} — Loja Verificada | Tambli`}
        description={`Confira o catálogo da loja ${storeName} na Tambli. Produtos com garantia, nota fiscal e entrega rápida para todo o Brasil.`}
        canonical={storeCanonical}
        ogType="website"
        jsonLd={storeJsonLd}
      />

      {/* Hero da Loja com Identidade de Marketplace Oficial */}
      <div className="category-hero" style={{ background: 'linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)', borderBottom: '1px solid #e2e8f0', padding: '36px 20px 28px' }}>
        <div className="category-hero-inner" style={{ maxWidth: 1200, margin: '0 auto' }}>
          <nav className="category-breadcrumb" style={{ marginBottom: 16 }}>
            <Link to="/">Home</Link>
            <span>/</span>
            <Link to="/lojas">Lojas</Link>
            <span>/</span>
            <span className="current">{storeName}</span>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'nowrap' }}>
            <div style={{
              width: 72,
              height: 72,
              minWidth: 72,
              flexShrink: 0,
              borderRadius: '50%',
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              boxShadow: '0 4px 12px rgba(0,0,0,0.08)'
            }}>
              <img src={mpStore?.logo_url || '/tambli-icon.svg'} alt={`Logo ${storeName}`} style={{ width: 48, height: 48, objectFit: 'contain' }} />
            </div>
            <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h1 style={{ fontSize: '1.8rem', fontWeight: 700, color: '#0f172a', margin: 0, lineHeight: 1.2 }}>
                  {storeName}
                </h1>
                <svg width="24" height="24" viewBox="0 0 96 96" role="img" aria-label="Loja verificada" style={{ flexShrink: 0 }}>
                  <path fill="#2F9BEF" d="M36 5 L29 16 L17 17 L16 29 L6 36 L11 47 L6 59 L16 66 L17 78 L29 79 L36 89 L47 84 L59 89 L66 79 L78 78 L79 66 L89 59 L84 48 L89 36 L79 29 L78 17 L66 16 L59 5 L48 11 Z" />
                  <path d="M31 48 L42 59 L64 37" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="square" strokeLinejoin="miter" />
                </svg>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: '0.85rem', color: '#64748b', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#f59e0b', fontWeight: 600 }}>
                  ★ {storeRating.toFixed(1)}
                  <span style={{ color: '#64748b', fontWeight: 400 }}>({storeReviewCount} avaliações)</span>
                </span>
                <span>•</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <MapPin size={14} />
                  {storeCity}
                </span>
                <span>•</span>
                <span style={{ color: '#16a34a', fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <ShieldCheck size={14} />
                  Garantia Tambli
                </span>
              </div>
              <p style={{ margin: '6px 0 0', fontSize: '0.88rem', color: '#475569', maxWidth: '680px', lineHeight: 1.4 }}>
                {storeDescription}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Seção de Catálogo da Loja */}
      <section className="category-products-section">
        <div className="category-products-container" style={{ display: 'block', maxWidth: 1200, margin: '0 auto', padding: '30px 20px 60px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
            <span style={{ color: '#64748b', fontSize: '0.9rem' }}>
              Mostrando <strong>{sortedProducts.length}</strong> produtos disponíveis
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ArrowUpDown size={16} color="#64748b" />
              <select
                aria-label="Ordenar produtos"
                value={sortBy}
                onChange={e => setSortBy(e.target.value as any)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  fontSize: '0.85rem'
                }}
              >
                <option value="relevance">Mais relevantes</option>
                <option value="price_asc">Menor preço</option>
                <option value="price_desc">Maior preço</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div style={{ padding: '60px 0', textAlign: 'center', color: '#64748b' }}>
              Carregando produtos da {storeName}...
            </div>
          ) : (
            <div className="category-products-grid" style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: 20
            }}>
              {sortedProducts.map(prod => (
                <StorefrontProductCard
                  key={prod.id}
                  instance="featured"
                  to={`/${encodeURIComponent((prod as any).slug || prod.sku || prod.id)}`}
                  product={{
                    ...storefrontCard(prod),
                    id: prod.id,
                    title: prod.name,
                    img: prod.images?.[0] || prod.image_url || '',
                    images: prod.images,
                    oldPrice: prod.promo_price && prod.promo_price < (prod.price || 0) ? formatMoney(prod.price || 0) : null,
                    pricePix: storefrontCard(prod).pricePix,
                    hasNoPixLabel: true,
                    commerceProduct: prod,
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
