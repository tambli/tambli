import { Editable } from '../components/page-widgets/PageWidgets'
import EditableFlow from '../components/page-widgets/EditableFlow'
/* ==========================================================================
   TEKNIX SITE — PÁGINA DE RESULTADOS DE BUSCA (1:1 PADRÃO HAGOR)
   ========================================================================== */

import { useState, useEffect, useMemo, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams, Link } from 'react-router-dom'
import { getProducts } from '../services/products'
import type { Product as ProductType } from '../types/database'
import StorefrontProductCard from '../components/StorefrontProductCard'
import { storefrontCard } from '../services/storefrontCommerce'
import SEOHead from '../components/SEOHead'
import TambliLoader from '../components/TambliLoader'
import './SearchResults.css'

function formatMoney(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}


export default function SearchResults() {
  const [searchParams, setSearchParams] = useSearchParams()
  const searchTerm = searchParams.get('q') || searchParams.get('search') || ''
  const brandFilter = searchParams.get('brand') || searchParams.get('marca') || ''
  const sortParam = searchParams.get('sort') || 'newest'

  const [products, setProducts] = useState<ProductType[]>([])
  const [loading, setLoading] = useState(true)
  const [priceRange, setPriceRange] = useState({ min: 0, max: 50000 })
  const [onlyDiscounted, setOnlyDiscounted] = useState(false)
  const [selectedBrand, setSelectedBrand] = useState(brandFilter)
  const [selectedSort, setSelectedSort] = useState(sortParam)

  useEffect(() => {
    let active = true
    const fetchList = () => {
      setLoading(true)
      getProducts({
        search: searchTerm || undefined,
        brand: selectedBrand || undefined,
        limit: 48,
        onlyPublished: true
      })
        .then(data => { if (active) setProducts(data) })
        .finally(() => { if (active) setLoading(false) })
    }

    fetchList()

    const handleSync = () => fetchList()
    window.addEventListener('tambli:catalog-synced', handleSync)
    window.addEventListener('focus', handleSync)
    return () => {
      active = false
      window.removeEventListener('tambli:catalog-synced', handleSync)
      window.removeEventListener('focus', handleSync)
    }
  }, [searchTerm, selectedBrand])

  const sortedAndFilteredProducts = useMemo(() => {
    const getDiscountPct = (p: ProductType) => {
      const base = Number(p.price || 0)
      const promo = Number(p.promo_price || 0)
      return base > 0 && promo > 0 && promo < base ? ((base - promo) / base) * 100 : 0
    }

    let result = [...products].filter((p) => {
      const effective = p.promo_price && p.promo_price > 0 && p.promo_price < (p.price || 0) ? p.promo_price : (p.price || 0)
      if (effective < priceRange.min || effective > priceRange.max) return false
      if (onlyDiscounted && getDiscountPct(p) <= 0) return false
      return true
    })

    switch (selectedSort) {
      case 'discount_desc':
        result.sort((a, b) => getDiscountPct(b) - getDiscountPct(a))
        break
      case 'price_asc':
        result.sort((a, b) => (a.promo_price || a.price || 0) - (b.promo_price || b.price || 0))
        break
      case 'price_desc':
        result.sort((a, b) => (b.promo_price || b.price || 0) - (a.promo_price || a.price || 0))
        break
      case 'newest':
      default:
        result.sort((a, b) => new Date(b.created_at || '').getTime() - new Date(a.created_at || '').getTime())
        break
    }

    return result
  }, [products, priceRange, onlyDiscounted, selectedSort])

  const uniqueBrands = useMemo(() => {
    const brands = new Set(products.map((p) => p.brand).filter(Boolean))
    return Array.from(brands).sort()
  }, [products])

  const handleBrandChange = (brand: string) => {
    const newBrand = selectedBrand === brand ? '' : brand
    setSelectedBrand(newBrand)
    if (newBrand) {
      searchParams.set('brand', newBrand)
    } else {
      searchParams.delete('brand')
    }
    setSearchParams(searchParams)
  }

  const handleSortChange = (sort: string) => {
    setSelectedSort(sort)
    searchParams.set('sort', sort)
    setSearchParams(searchParams)
  }

  const handlePriceChange = (type: 'min' | 'max', value: number) => {
    setPriceRange((prev) => ({ ...prev, [type]: value }))
  }

  return (
    <div className="search-results-page">
      <SEOHead
        title={searchTerm ? `Busca: "${searchTerm}" | TEKNIX` : 'Catálogo de Produtos | TEKNIX'}
        description={searchTerm ? `Resultados da busca por "${searchTerm}" na Tambli.` : 'Catálogo completo de produtos Tambli.'}
        noindex={true}
      />
      <EditableFlow id="catalog-page" label="Catálogo de produtos">
      {/* ── BREADCRUMB ── */}
      <Editable as="div" widgetId="catalog-breadcrumb" label="Breadcrumb do catálogo" widgetType="container" editorKind="container" className="search-breadcrumb" renderContent={false}>
        <div className="ui container">
          <Link to="/">Home</Link>
          <span className="divider">/</span>
          <span>{searchTerm ? `Busca: "${searchTerm}"` : 'Catálogo de Produtos'}</span>
        </div>
      </Editable>

      {/* ── CONTAINER PRINCIPAL ── */}
      <Editable as="div" widgetId="catalog-main" label="Conteúdo principal do catálogo" widgetType="container" editorKind="container" className="search-results-container" renderContent={false}>
        <Editable as="div" widgetId="catalog-columns" label="Colunas do catálogo" widgetType="container" editorKind="container" className="ui container" renderContent={false}>
          <EditableFlow id="catalog-columns" label="Colunas do catálogo" compact>
          {/* ── SIDEBAR DE FILTROS (ESQUERDA) ── */}
          <Editable as="aside" widgetId="catalog-filters" label="Filtros do catálogo" widgetType="container" editorKind="container" className="search-filters" renderContent={false}>
            <EditableFlow id="catalog-filters" label="Grupos de filtros" compact>
            <Editable as="div" widgetId="catalog-filter-sort" label="Filtro de ordenação" widgetType="container" editorKind="container" className="filter-group" renderContent={false}>
              <Editable as="h3" widgetId="searchresults-1" className="filter-title">Ordenar</Editable>
              <div className="filter-options">
                {[
                  ['newest', 'Mais recentes'],
                  ['price_asc', 'Menor preço'],
                  ['price_desc', 'Maior preço']
                ].map(([value, text], index) => (
                  <Editable as="label" key={value} widgetId={`catalog-sort-option-${index}`} label={`Opção ${text}`} widgetType="container" editorKind="container" renderContent={false}>
                    <Editable as="input" widgetId={`catalog-sort-input-${index}`} label={`Seletor ${text}`} widgetType="input" content={{ input_type: 'radio' }} type="radio" name="sort" value={value} checked={selectedSort === value} onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleSortChange(e.target.value)} />
                    <Editable as="span" widgetId={`catalog-sort-label-${index}`}>{text}</Editable>
                  </Editable>
                ))}
              </div>
            </Editable>

            {/* ── FILTRO DE MARCA ── */}
            {uniqueBrands.length > 0 && (
              <Editable as="div" widgetId="catalog-filter-brand" label="Filtro de marcas" widgetType="container" editorKind="container" className="filter-group" renderContent={false}>
                <Editable as="h3" widgetId="searchresults-2" className="filter-title">Marca</Editable>
                <div className="filter-options">
                  {uniqueBrands.map((brand, index) => (
                    <Editable as="label" key={brand} widgetId={`catalog-brand-option-${index}`} label={`Marca ${brand}`} widgetType="container" editorKind="container" renderContent={false}>
                      <Editable as="input" widgetId={`catalog-brand-input-${index}`} label={`Seletor da marca ${brand}`} widgetType="input" content={{ input_type: 'checkbox' }} type="checkbox" checked={selectedBrand === (brand || '')} onChange={() => handleBrandChange(brand || '')} />
                      <Editable as="span" widgetId={`catalog-brand-label-${index}`}>{brand}</Editable>
                    </Editable>
                  ))}
                </div>
              </Editable>
            )}

            {/* ── FILTRO DE PREÇO ── */}
            <Editable as="div" widgetId="catalog-filter-price" label="Filtro de preço" widgetType="container" editorKind="container" className="filter-group" renderContent={false}>
              <Editable as="h3" widgetId="searchresults-3" className="filter-title">Preço</Editable>
              <div className="price-range">
                <div
                  className="price-slider-track"
                  style={{
                    '--price-min': `${(priceRange.min / 50000) * 100}%`,
                    '--price-max': `${(priceRange.max / 50000) * 100}%`,
                  } as CSSProperties}
                >
                  <Editable as="input" widgetId="catalog-price-min" label="Preço mínimo" widgetType="input" content={{ input_type: 'range' }}
                    type="range"
                    min="0"
                    max="50000"
                    step="100"
                    value={priceRange.min}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => handlePriceChange('min', Number(e.target.value))}
                    className="price-slider price-slider--min"
                  />
                  <Editable as="input" widgetId="catalog-price-max" label="Preço máximo" widgetType="input" content={{ input_type: 'range' }}
                    type="range"
                    min="0"
                    max="50000"
                    step="100"
                    value={priceRange.max}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => handlePriceChange('max', Number(e.target.value))}
                    className="price-slider price-slider--max"
                  />
                </div>
                <Editable as="div" widgetId="catalog-price-display" label="Valores do filtro de preço" widgetType="container" editorKind="container" className="price-display" renderContent={false}>
                  <span>{formatMoney(priceRange.min)}</span>
                  <span> - </span>
                  <span>{formatMoney(priceRange.max)}</span>
                </Editable>
              </div>
            </Editable>
            </EditableFlow>
          </Editable>

          {/* ── GRID DE PRODUTOS (DIREITA) ── */}
          <Editable as="section" widgetId="catalog-results" label="Resultados do catálogo" widgetType="container" editorKind="container" className="search-results-content" renderContent={false}>
            <EditableFlow id="catalog-results" label="Conteúdo dos resultados" compact>
            <Editable as="div" widgetId="catalog-results-header" label="Cabeçalho dos resultados" widgetType="container" editorKind="container" className="results-header" renderContent={false}>
              <div className="results-header-info">
                <Editable as="h1" widgetId="searchresults-6">
                  {searchTerm ? (
                    <>Resultados para "<strong>{searchTerm}</strong>"</>
                  ) : (
                    <>Catálogo de Produtos</>
                  )}
                </Editable>
                <Editable as="span" widgetId="catalog-results-count" className="results-count">
                  {sortedAndFilteredProducts.length} {sortedAndFilteredProducts.length === 1 ? 'produto encontrado' : 'produtos encontrados'}
                </Editable>
              </div>

              <div className="results-header-sort">
                <button
                  type="button"
                  onClick={() => setOnlyDiscounted((prev) => !prev)}
                  style={{
                    height: 34,
                    padding: '0 12px',
                    borderRadius: 6,
                    border: onlyDiscounted ? '1px solid #1d5eff' : '1px solid #e2e8f0',
                    background: onlyDiscounted ? '#eff6ff' : '#ffffff',
                    color: onlyDiscounted ? '#1d5eff' : '#334155',
                    fontSize: 12.5,
                    fontWeight: 500,
                    cursor: 'pointer',
                    marginRight: 8,
                  }}
                >
                  Em oferta
                </button>
                <span className="results-sort-label">Ordenar:</span>
                <select
                  value={selectedSort}
                  onChange={(e) => handleSortChange(e.target.value)}
                  className="results-sort-select"
                >
                  <option value="newest">Mais recentes</option>
                  <option value="discount_desc">Maior desconto</option>
                  <option value="price_asc">Menor preço</option>
                  <option value="price_desc">Maior preço</option>
                </select>
              </div>
            </Editable>

            {loading ? null : sortedAndFilteredProducts.length > 0 ? (
              <Editable as="div" widgetId="catalog-products-grid" label="Grade de produtos" widgetType="grid" editorKind="container" className="products-grid" renderContent={false}>
                <EditableFlow id="catalog-products" label="Produtos do catálogo" compact>
                {sortedAndFilteredProducts.map((product) => (
                  <Editable as="div" key={product.id} widgetId={`catalog-product-${product.id}`} label={`Produto ${product.name}`} widgetType="storefrontCard" editorKind="container" style={{ display: 'contents' }} renderContent={false}>
                    <StorefrontProductCard
                      to={`/${encodeURIComponent(product.slug || product.sku || product.id)}`}
                      product={{
                        ...storefrontCard(product),
                        id: product.id,
                        signals: storefrontCard(product).signals,
                        title: product.name,
                        img: product.image_url || '',
                        reviews: '',
                        oldPrice: product.promo_price && product.promo_price < (product.price || 0) ? formatMoney(product.price || 0) : null,
                        pricePix: storefrontCard(product).pricePix,
                        hasNoPixLabel: true,
                        bottomTags: storefrontCard(product).bottomTags,
                        commerceProduct: product,
                      }} />
                  </Editable>
                ))}
                </EditableFlow>
              </Editable>
            ) : (
              <Editable as="div" widgetId="catalog-empty" label="Catálogo vazio" widgetType="container" editorKind="container" className="no-results-modern" renderContent={false}>
                <div
                  className="no-results-icon-wrap"
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: '50%',
                    background: '#f5f5f7',
                    border: '1px solid #e5e7eb',
                    display: 'grid',
                    placeItems: 'center',
                    margin: '0 auto 16px',
                  }}
                >
                  <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#6b7280" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                </div>
                <Editable as="h2" widgetId="searchresults-8">
                  {searchTerm ? 'Nenhum produto encontrado' : 'Nenhum produto publicado'}
                </Editable>
                <p style={{ margin: '6px 0 20px', fontSize: 14, color: '#6b7280', maxWidth: 360 }}>
                  Tente ajustar os filtros ou explorar todo o catálogo disponível.
                </p>
                <Link to="/produtos" className="no-results-action-btn">
                  Ver todo o catálogo
                  <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d="M4 10h11" />
                    <path d="m11 5 5 5-5 5" />
                  </svg>
                </Link>
              </Editable>
            )}
            </EditableFlow>
          </Editable>
          </EditableFlow>
        </Editable>
      </Editable>
      </EditableFlow>
      {loading && typeof document !== 'undefined' && createPortal(
        <div className="search-loading-overlay" aria-live="polite" aria-label="Carregando produtos">
          <TambliLoader compact active size={88} />
        </div>,
        document.body
      )}
    </div>
  )
}
