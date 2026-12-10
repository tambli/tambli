import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, supabaseAdmin } from '../lib/supabase'
import type { Product } from '../types/database'
import {
  ChevronLeft,
  Search,
  Zap,
  Star,
  Plus,
  X,
  Save,
  Loader2,
  Check,
  ChevronUp,
  ChevronDown,
  RefreshCw,
  Trash2,
  ShoppingBag,
  ArrowRightLeft,
  Tag,
  Percent
} from 'lucide-react'
import { notifyHub } from '../lib/hubNotifications'
import './Showcases.css'

function formatCurrency(val?: number | string | null) {
  const num = Number(val) || 0
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function normalizeStr(text?: string | null) {
  if (!text) return ''
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

interface ProductWithOffer extends Product {
  site_price?: number
  category?: string
  customPromoPrice?: number | string
  originalBasePrice?: number
}

export default function Showcases() {
  const navigate = useNavigate()
  const [flashSaleProducts, setFlashSaleProducts] = useState<ProductWithOffer[]>([])
  const [featuredProducts, setFeaturedProducts] = useState<ProductWithOffer[]>([])
  const [catalogProducts, setCatalogProducts] = useState<ProductWithOffer[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Modal de busca e seleção
  const [showSearchModal, setShowSearchModal] = useState(false)
  const [targetList, setTargetList] = useState<'flash_sale' | 'featured'>('flash_sale')
  const [searchQuery, setSearchQuery] = useState('')
  const [loadingCatalog, setLoadingCatalog] = useState(false)

  useEffect(() => {
    fetchShowcases()
  }, [])

  async function getDbClient() {
    return supabaseAdmin || supabase
  }

  async function fetchShowcases() {
    setLoading(true)
    try {
      const client = await getDbClient()
      const { data, error } = await client
        .from('products')
        .select('*, store_meta:product_store_metadata(id, sale_price, promotional_price)')
        .order('created_at', { ascending: false })

      if (error) throw error

      const items: ProductWithOffer[] = (data || []).map((p: any) => {
        const meta = Array.isArray(p.store_meta) ? p.store_meta[0] : p.store_meta
        const basePrice = Number(p.site_price || meta?.sale_price || p.price || 0)
        const promoPrice = meta?.promotional_price !== null && meta?.promotional_price !== undefined
          ? Number(meta.promotional_price)
          : (p.promo_price ? Number(p.promo_price) : undefined)

        return {
          ...p,
          originalBasePrice: basePrice,
          customPromoPrice: promoPrice || '',
          price: basePrice
        }
      })

      setCatalogProducts(items)
      setFlashSaleProducts(items.filter(p => p.flash_sale))
      setFeaturedProducts(items.filter(p => p.featured))
    } catch (e) {
      console.error('Erro ao buscar vitrines:', e)
      notifyHub('Erro ao carregar os dados das vitrines.', 'error')
    } finally {
      setLoading(false)
    }
  }

  // Abre o modal garantindo que os produtos estejam carregados
  async function handleOpenSearch(target: 'flash_sale' | 'featured') {
    setTargetList(target)
    setSearchQuery('')
    setShowSearchModal(true)

    if (catalogProducts.length === 0) {
      setLoadingCatalog(true)
      try {
        const client = await getDbClient()
        const { data, error } = await client
          .from('products')
          .select('*, store_meta:product_store_metadata(id, sale_price, promotional_price)')
          .order('created_at', { ascending: false })

        if (!error && data) {
          const items: ProductWithOffer[] = data.map((p: any) => {
            const meta = Array.isArray(p.store_meta) ? p.store_meta[0] : p.store_meta
            const basePrice = Number(p.site_price || meta?.sale_price || p.price || 0)
            const promoPrice = meta?.promotional_price !== null && meta?.promotional_price !== undefined
              ? Number(meta.promotional_price)
              : (p.promo_price ? Number(p.promo_price) : undefined)

            return {
              ...p,
              originalBasePrice: basePrice,
              customPromoPrice: promoPrice || '',
              price: basePrice
            }
          })
          setCatalogProducts(items)
        }
      } catch (e) {
        console.error('Erro ao carregar catálogo completo:', e)
      } finally {
        setLoadingCatalog(false)
      }
    }
  }

  // Filtragem flexível de produtos no modal
  const filteredCatalog = useMemo(() => {
    const q = normalizeStr(searchQuery)
    if (!q) return catalogProducts

    return catalogProducts.filter(p => {
      const name = normalizeStr(p.name)
      const sku = normalizeStr(p.sku)
      const category = normalizeStr(p.category)
      const brand = normalizeStr(p.brand)

      // Se usuário digitou "ferra", busca também "furadeira", "ferramenta", etc.
      if (q === 'ferra' || q.startsWith('ferra')) {
        return name.includes('furadeira') || name.includes('parafusadeira') || name.includes('ferramenta') || name.includes('broca') || name.includes('bits') || name.includes('lavadora') || name.includes(q)
      }

      return name.includes(q) || sku.includes(q) || category.includes(q) || brand.includes(q)
    })
  }, [catalogProducts, searchQuery])

  // Adicionar ou remover de Ofertas Relâmpago
  function handleToggleFlashSale(product: ProductWithOffer) {
    const exists = flashSaleProducts.some(p => p.id === product.id)
    if (exists) {
      setFlashSaleProducts(prev => prev.filter(p => p.id !== product.id))
    } else {
      // Remove de destaque se estiver lá
      setFeaturedProducts(prev => prev.filter(p => p.id !== product.id))
      // Sugere preço com 10% de desconto caso não tenha promo definida
      const base = Number(product.originalBasePrice || product.site_price || product.price || 0)
      const initialPromo = product.customPromoPrice
        ? product.customPromoPrice
        : base > 0 ? (base * 0.88).toFixed(2) : ''

      setFlashSaleProducts(prev => [...prev, { ...product, customPromoPrice: initialPromo }])
    }
  }

  // Adicionar ou remover de Destaques
  function handleToggleFeatured(product: ProductWithOffer) {
    const exists = featuredProducts.some(p => p.id === product.id)
    if (exists) {
      setFeaturedProducts(prev => prev.filter(p => p.id !== product.id))
    } else {
      // Remove de flash sale se estiver lá
      setFlashSaleProducts(prev => prev.filter(p => p.id !== product.id))
      setFeaturedProducts(prev => [...prev, product])
    }
  }

  // Remover produto
  function handleRemoveProduct(id: string, list: 'flash_sale' | 'featured') {
    if (list === 'flash_sale') {
      setFlashSaleProducts(prev => prev.filter(p => p.id !== id))
    } else {
      setFeaturedProducts(prev => prev.filter(p => p.id !== id))
    }
  }

  // Mover entre listas (de Relâmpago para Destaque ou vice-versa)
  function handleMoveBetweenLists(product: ProductWithOffer, from: 'flash_sale' | 'featured') {
    if (from === 'flash_sale') {
      setFlashSaleProducts(prev => prev.filter(p => p.id !== product.id))
      setFeaturedProducts(prev => [...prev, product])
      notifyHub(`"${product.name}" movido para Produtos em Destaque.`)
    } else {
      setFeaturedProducts(prev => prev.filter(p => p.id !== product.id))
      const base = Number(product.originalBasePrice || product.site_price || product.price || 0)
      const initialPromo = product.customPromoPrice
        ? product.customPromoPrice
        : base > 0 ? (base * 0.88).toFixed(2) : ''
      setFlashSaleProducts(prev => [...prev, { ...product, customPromoPrice: initialPromo }])
      notifyHub(`"${product.name}" movido para Ofertas Relâmpago. Defina o preço promocional.`)
    }
  }

  // Atualizar preço promocional da oferta
  function handleUpdatePromoPrice(productId: string, newPromoValue: string) {
    setFlashSaleProducts(prev =>
      prev.map(p => {
        if (p.id === productId) {
          return { ...p, customPromoPrice: newPromoValue }
        }
        return p
      })
    )
  }

  // Reordenação na vitrine
  function moveProduct(index: number, direction: 'up' | 'down', list: 'flash_sale' | 'featured') {
    const setList = list === 'flash_sale' ? setFlashSaleProducts : setFeaturedProducts
    setList(prev => {
      const copy = [...prev]
      const targetIndex = direction === 'up' ? index - 1 : index + 1
      if (targetIndex < 0 || targetIndex >= copy.length) return prev
      const temp = copy[index]
      copy[index] = copy[targetIndex]
      copy[targetIndex] = temp
      return copy
    })
  }

  // Salvar tudo no Supabase com garantia total
  async function handleSave() {
    setSaving(true)
    try {
      const client = await getDbClient()
      
      const { data: currentSelected } = await client
        .from('products')
        .select('id')
        .or('flash_sale.eq.true,featured.eq.true')
      
      const currentIds = (currentSelected || []).map((p: any) => p.id)
      const newFlashIds = flashSaleProducts.map(p => p.id)
      const newFeaturedIds = featuredProducts.map(p => p.id)
      const newIds = [...newFlashIds, ...newFeaturedIds]

      const toReset = currentIds.filter((id: string) => !newIds.includes(id))

      // 1. Reseta os produtos removidos
      if (toReset.length > 0) {
        await client.from('products').update({ flash_sale: false, featured: false }).in('id', toReset)
      }

      // 2. Atualiza produtos em Ofertas Relâmpago + salva preços promocionais
      for (const prod of flashSaleProducts) {
        const promoNum = prod.customPromoPrice ? Number(prod.customPromoPrice) : null

        // Atualiza na tabela products
        await client
          .from('products')
          .update({ flash_sale: true, featured: false })
          .eq('id', prod.id)

        // Atualiza ou insere preço promocional em product_store_metadata
        if (promoNum !== null && !isNaN(promoNum) && promoNum > 0) {
          const { data: existingMeta } = await client
            .from('product_store_metadata')
            .select('id')
            .eq('product_id', prod.id)
            .maybeSingle()

          if (existingMeta) {
            await client
              .from('product_store_metadata')
              .update({ promotional_price: promoNum, updated_at: new Date().toISOString() })
              .eq('id', existingMeta.id)
          } else {
            await client
              .from('product_store_metadata')
              .insert({ product_id: prod.id, promotional_price: promoNum })
          }
        }
      }

      // 3. Atualiza produtos em Destaque
      if (newFeaturedIds.length > 0) {
        await client
          .from('products')
          .update({ featured: true, flash_sale: false })
          .in('id', newFeaturedIds)
      }

      notifyHub('Vitrines e preços promocionais salvos com sucesso na loja!')
      await fetchShowcases()
    } catch (e) {
      console.error('Erro ao salvar destaques:', e)
      notifyHub('Erro ao salvar alterações. Tente novamente.', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="showcases-loading-state">
        <RefreshCw size={26} className="hub-spin" />
        <p>Carregando organização de vitrines...</p>
      </div>
    )
  }

  return (
    <div className="showcases-page-container">
      {/* ── Page Header Oficial do HUB ── */}
      <div className="showcases-page-header">
        <div className="showcases-header-left">
          <button
            type="button"
            className="btn-back"
            onClick={() => navigate('/hub/produtos')}
            title="Voltar aos produtos"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="showcases-title-group">
            <h1 className="showcases-title">Destaques e Vitrines</h1>
            <p className="showcases-subtitle">
              Configure as vitrines da página inicial: Ofertas Relâmpago (com preço promocional) e Produtos em Destaque.
            </p>
          </div>
        </div>

        <div className="showcases-header-actions">
          <button 
            type="button"
            className="btn btn-secondary"
            onClick={fetchShowcases}
            disabled={loading || saving}
            title="Recarregar vitrines do banco"
          >
            <RefreshCw size={14} className={loading ? 'hub-spin' : ''} />
            <span>Atualizar</span>
          </button>
          <button 
            type="button"
            className="btn btn-primary" 
            onClick={handleSave} 
            disabled={saving}
          >
            {saving ? <Loader2 size={15} className="hub-spin" /> : <Save size={15} />}
            <span>{saving ? 'Salvando...' : 'Salvar alterações'}</span>
          </button>
        </div>
      </div>

      {/* ── Grid de Vitrines (Padrão HUB) ── */}
      <div className="showcases-grid">
        
        {/* ── CARD 1: OFERTAS RELÂMPAGO ── */}
        <div className="showcase-card">
          <div className="showcase-card-header">
            <div className="showcase-card-info">
              <div className="showcase-badge-icon flash-sale">
                <Zap size={18} fill="currentColor" />
              </div>
              <div>
                <div className="showcase-title-row">
                  <h2 className="showcase-card-title">Ofertas Relâmpago</h2>
                  <span className="showcase-count-pill flash-sale">
                    {flashSaleProducts.length} {flashSaleProducts.length === 1 ? 'oferta' : 'ofertas'}
                  </span>
                </div>
                <p className="showcase-card-desc">
                  Exibido com cronômetro regressivo na Home. Você pode definir o preço promocional diretamente aqui.
                </p>
              </div>
            </div>

            <button 
              type="button" 
              className="btn btn-secondary btn-sm"
              onClick={() => handleOpenSearch('flash_sale')}
            >
              <Plus size={14} />
              <span>Adicionar produtos</span>
            </button>
          </div>

          <div className="showcase-card-body">
            {flashSaleProducts.length === 0 ? (
              <div className="showcase-empty-state">
                <div className="showcase-empty-icon-circle flash-sale">
                  <Zap size={22} />
                </div>
                <h3 className="showcase-empty-title">Nenhum produto em oferta relâmpago</h3>
                <p className="showcase-empty-desc">
                  Adicione produtos do catálogo e defina o valor promocional de oferta.
                </p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleOpenSearch('flash_sale')}
                >
                  <Plus size={14} /> Escolher do catálogo
                </button>
              </div>
            ) : (
              <div className="showcase-products-list">
                {flashSaleProducts.map((product, index) => {
                  const basePrice = Number(product.originalBasePrice || product.price || 0)
                  const promoPriceNum = Number(product.customPromoPrice) || 0
                  const hasDiscount = promoPriceNum > 0 && promoPriceNum < basePrice
                  const discountPct = hasDiscount ? Math.round(((basePrice - promoPriceNum) / basePrice) * 100) : 0

                  return (
                    <div key={product.id} className="showcase-product-row offer-row">
                      <div className="showcase-order-col">
                        <span className="showcase-order-index">{index + 1}º</span>
                        <div className="showcase-order-buttons">
                          <button 
                            type="button" 
                            disabled={index === 0} 
                            onClick={() => moveProduct(index, 'up', 'flash_sale')}
                            className="showcase-reorder-btn"
                            title="Mover para cima"
                          >
                            <ChevronUp size={13} />
                          </button>
                          <button 
                            type="button" 
                            disabled={index === flashSaleProducts.length - 1} 
                            onClick={() => moveProduct(index, 'down', 'flash_sale')}
                            className="showcase-reorder-btn"
                            title="Mover para baixo"
                          >
                            <ChevronDown size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="showcase-product-thumb-wrap">
                        <img 
                          src={product.image_url || '/placeholder.png'} 
                          alt={product.name} 
                          className="showcase-product-thumb-img"
                          onError={(e) => {
                            ;(e.currentTarget as HTMLImageElement).src = 'https://via.placeholder.com/80?text=Sem+Foto'
                          }}
                        />
                      </div>
                      
                      <div className="showcase-product-details">
                        <div className="showcase-product-top-line">
                          <span className="showcase-product-title" title={product.name}>
                            {product.name}
                          </span>
                        </div>

                        <div className="showcase-offer-input-container">
                          <div className="showcase-price-compare">
                            <span className="showcase-label-tiny">Normal:</span>
                            <span className="showcase-price-base">{formatCurrency(basePrice)}</span>
                          </div>

                          <div className="showcase-promo-field-box">
                            <label className="showcase-label-tiny highlight">
                              <Tag size={11} /> Preço Oferta (R$):
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              className="showcase-promo-input"
                              placeholder="Ex: 99.90"
                              value={product.customPromoPrice ?? ''}
                              onChange={e => handleUpdatePromoPrice(product.id, e.target.value)}
                            />
                            {hasDiscount && (
                              <span className="showcase-discount-badge">
                                -{discountPct}% OFF
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="showcase-item-actions">
                        <button
                          type="button"
                          className="showcase-switch-list-btn"
                          onClick={() => handleMoveBetweenLists(product, 'flash_sale')}
                          title="Mover para Produtos em Destaque"
                        >
                          <Star size={13} />
                          <span className="hidden-sm">Destaque</span>
                        </button>
                        <button 
                          type="button" 
                          onClick={() => handleRemoveProduct(product.id, 'flash_sale')} 
                          className="showcase-remove-btn"
                          title="Remover da vitrine"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* ── CARD 2: PRODUTOS EM DESTAQUE ── */}
        <div className="showcase-card">
          <div className="showcase-card-header">
            <div className="showcase-card-info">
              <div className="showcase-badge-icon featured">
                <Star size={18} fill="currentColor" />
              </div>
              <div>
                <div className="showcase-title-row">
                  <h2 className="showcase-card-title">Produtos em Destaque</h2>
                  <span className="showcase-count-pill featured">
                    {featuredProducts.length} {featuredProducts.length === 1 ? 'destaque' : 'destaques'}
                  </span>
                </div>
                <p className="showcase-card-desc">
                  Vitrine principal nobre da Home. Os produtos aparecem com destaque editorial e preço normal da loja.
                </p>
              </div>
            </div>

            <button 
              type="button" 
              className="btn btn-secondary btn-sm"
              onClick={() => handleOpenSearch('featured')}
            >
              <Plus size={14} />
              <span>Adicionar produtos</span>
            </button>
          </div>

          <div className="showcase-card-body">
            {featuredProducts.length === 0 ? (
              <div className="showcase-empty-state">
                <div className="showcase-empty-icon-circle featured">
                  <Star size={22} />
                </div>
                <h3 className="showcase-empty-title">Nenhum produto em destaque</h3>
                <p className="showcase-empty-desc">
                  Selecione os produtos protagonistas que devem brilhar no grid da página inicial.
                </p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleOpenSearch('featured')}
                >
                  <Plus size={14} /> Escolher do catálogo
                </button>
              </div>
            ) : (
              <div className="showcase-products-list">
                {featuredProducts.map((product, index) => (
                  <div key={product.id} className="showcase-product-row">
                    <div className="showcase-order-col">
                      <span className="showcase-order-index">{index + 1}º</span>
                      <div className="showcase-order-buttons">
                        <button 
                          type="button" 
                          disabled={index === 0} 
                          onClick={() => moveProduct(index, 'up', 'featured')}
                          className="showcase-reorder-btn"
                          title="Mover para cima"
                        >
                          <ChevronUp size={13} />
                        </button>
                        <button 
                          type="button" 
                          disabled={index === featuredProducts.length - 1} 
                          onClick={() => moveProduct(index, 'down', 'featured')}
                          className="showcase-reorder-btn"
                          title="Mover para baixo"
                        >
                          <ChevronDown size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="showcase-product-thumb-wrap">
                      <img 
                        src={product.image_url || '/placeholder.png'} 
                        alt={product.name} 
                        className="showcase-product-thumb-img"
                        onError={(e) => {
                          ;(e.currentTarget as HTMLImageElement).src = 'https://via.placeholder.com/80?text=Sem+Foto'
                        }}
                      />
                    </div>
                    
                    <div className="showcase-product-details">
                      <span className="showcase-product-title" title={product.name}>
                        {product.name}
                      </span>
                      <div className="showcase-product-meta-row">
                        {product.sku && (
                          <span className="showcase-sku-badge">SKU: {product.sku}</span>
                        )}
                        <span className="showcase-price-main">
                          {formatCurrency(product.originalBasePrice || product.site_price || product.price)}
                        </span>
                        <span className="showcase-status-badge featured">Destaque Oficial</span>
                      </div>
                    </div>

                    <div className="showcase-item-actions">
                      <button
                        type="button"
                        className="showcase-switch-list-btn offer"
                        onClick={() => handleMoveBetweenLists(product, 'featured')}
                        title="Transformar em Oferta Relâmpago"
                      >
                        <Zap size={13} />
                        <span className="hidden-sm">Oferta</span>
                      </button>
                      <button 
                        type="button" 
                        onClick={() => handleRemoveProduct(product.id, 'featured')} 
                        className="showcase-remove-btn"
                        title="Remover da vitrine"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>

      {/* ── MODAL DE SELEÇÃO RÁPIDA (COM CATÁLOGO IMEDIATO) ── */}
      {showSearchModal && (
        <div 
          className="showcase-modal-overlay"
          onClick={() => setShowSearchModal(false)}
        >
          <div 
            className="showcase-modal-box"
            onClick={e => e.stopPropagation()}
          >
            <div className="showcase-modal-header">
              <div>
                <h3 className="showcase-modal-title">
                  Catálogo de Produtos Tambli
                </h3>
                <span className="showcase-modal-subtitle">
                  Selecione os produtos para adicionar a <strong>{targetList === 'flash_sale' ? 'Ofertas Relâmpago' : 'Produtos em Destaque'}</strong>.
                </span>
              </div>
              <button 
                type="button"
                className="showcase-modal-close"
                onClick={() => setShowSearchModal(false)} 
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>
            
            {/* Campo de pesquisa instantânea */}
            <div className="showcase-modal-search-wrapper">
              <Search size={16} className="showcase-modal-search-icon" />
              <input 
                type="text" 
                placeholder="Buscar por nome, categoria ou SKU..." 
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="showcase-modal-search-input"
                autoFocus
              />
              {searchQuery && (
                <button
                  type="button"
                  className="showcase-modal-search-clear"
                  onClick={() => setSearchQuery('')}
                  title="Limpar busca"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Lista com TODOS os produtos imediatamente disponíveis */}
            <div className="showcase-modal-results-list">
              {loadingCatalog ? (
                <div className="showcase-modal-loading">
                  <Loader2 size={20} className="hub-spin" />
                  <span>Carregando catálogo de produtos...</span>
                </div>
              ) : filteredCatalog.length > 0 ? (
                filteredCatalog.map(product => {
                  const isFlash = flashSaleProducts.some(p => p.id === product.id)
                  const isFeatured = featuredProducts.some(p => p.id === product.id)
                  const isTargetSelected = targetList === 'flash_sale' ? isFlash : isFeatured

                  return (
                    <div 
                      key={product.id} 
                      className={`showcase-modal-item ${isTargetSelected ? 'selected' : ''}`}
                    >
                      <div className="showcase-modal-thumb-wrap">
                        <img 
                          src={product.image_url || '/placeholder.png'} 
                          alt={product.name} 
                          className="showcase-modal-thumb-img"
                          onError={(e) => {
                            ;(e.currentTarget as HTMLImageElement).src = 'https://via.placeholder.com/80?text=Sem+Foto'
                          }}
                        />
                      </div>

                      <div className="showcase-modal-item-info">
                        <strong className="showcase-modal-item-name" title={product.name}>
                          {product.name}
                        </strong>
                        <div className="showcase-modal-item-meta">
                          {product.sku && <span className="showcase-sku-badge">SKU: {product.sku}</span>}
                          <span>Preço: <strong>{formatCurrency(product.originalBasePrice || product.site_price || product.price)}</strong></span>
                          {isFlash && (
                            <span className="showcase-other-badge flash">
                              <Zap size={10} fill="currentColor" /> Oferta Relâmpago
                            </span>
                          )}
                          {isFeatured && (
                            <span className="showcase-other-badge featured">
                              <Star size={10} fill="currentColor" /> Em Destaque
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Botões de Ação Direta por Produto */}
                      <div className="showcase-modal-item-actions">
                        <button
                          type="button"
                          className={`btn-choose-badge flash ${isFlash ? 'active' : ''}`}
                          onClick={() => handleToggleFlashSale(product)}
                          title={isFlash ? 'Remover de Ofertas Relâmpago' : 'Adicionar a Ofertas Relâmpago'}
                        >
                          <Zap size={13} fill={isFlash ? 'currentColor' : 'none'} />
                          <span>{isFlash ? 'Na Oferta' : '+ Oferta'}</span>
                        </button>

                        <button
                          type="button"
                          className={`btn-choose-badge featured ${isFeatured ? 'active' : ''}`}
                          onClick={() => handleToggleFeatured(product)}
                          title={isFeatured ? 'Remover de Produtos em Destaque' : 'Adicionar a Produtos em Destaque'}
                        >
                          <Star size={13} fill={isFeatured ? 'currentColor' : 'none'} />
                          <span>{isFeatured ? 'No Destaque' : '+ Destaque'}</span>
                        </button>
                      </div>
                    </div>
                  )
                })
              ) : (
                <div className="showcase-modal-empty">
                  <ShoppingBag size={28} style={{ color: '#cbd5e1', marginBottom: 6 }} />
                  <p>Nenhum produto encontrado para "<strong>{searchQuery}</strong>".</p>
                  <button 
                    type="button" 
                    className="btn btn-secondary btn-sm" 
                    onClick={() => setSearchQuery('')}
                    style={{ marginTop: 8 }}
                  >
                    Ver todos os produtos
                  </button>
                </div>
              )}
            </div>

            {/* Rodapé do Modal */}
            <div className="showcase-modal-footer">
              <div className="showcase-modal-footer-info">
                <span>
                  {flashSaleProducts.length} em Oferta • {featuredProducts.length} em Destaque
                </span>
              </div>
              <button 
                type="button" 
                className="btn btn-primary"
                onClick={() => setShowSearchModal(false)}
              >
                Concluir seleção
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  )
}
