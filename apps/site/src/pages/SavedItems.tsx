import { useState, useEffect } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useFavorites } from '../context/FavoritesContext'
import { useCart } from '../context/CartContext'
import { ShoppingBag, Trash2, Check } from 'lucide-react'
import { Editable } from '../components/page-widgets/PageWidgets'
import EditableFlow from '../components/page-widgets/EditableFlow'
import StorefrontProductCard from '../components/StorefrontProductCard'
import { storefrontCard } from '../services/storefrontCommerce'
import { supabase } from '../lib/supabase'
import { getProducts } from '../services/products'
import type { Product } from '../types/database'
import './SavedItems.css'

const formatMoney = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

export default function SavedItems() {
  const { user, loading: authLoading } = useAuth()
  const { favorites, removeFavorite, clearFavorites } = useFavorites()
  const { addToCart, openCart } = useCart()
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({})
  const [productsMap, setProductsMap] = useState<Record<string, Product>>({})

  if (authLoading) {
    return (
      <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: 28, height: 28, border: '2px solid #e5e5ea', borderTopColor: '#000', borderRadius: '50%', animation: 'tknSpin 0.7s linear infinite' }} />
        <style>{`@keyframes tknSpin { to { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login?redirect=/itens-salvos" replace />
  }

  useEffect(() => {
    if (favorites.length === 0) {
      setProductsMap({})
      return
    }
    const ids = favorites.map(f => f.id).filter(Boolean)
    if (ids.length === 0) return

    getProducts({ manualProductIds: ids, onlyPublished: false })
      .then((prods) => {
        if (prods && prods.length > 0) {
          const map: Record<string, Product> = {}
          prods.forEach((p: any) => {
            map[p.id] = p
          })
          setProductsMap(map)
        }
      })
      .catch((err) => {
        console.warn('Erro ao carregar favoritos:', err)
      })
  }, [favorites])

  const handleAddToCart = (item: any) => {
    addToCart({
      id: item.id,
      name: item.name,
      price: Number(item.price || 0),
      image: item.image_url || (Array.isArray(item.images) ? item.images[0] : ''),
      sku: item.sku || item.id,
      slug: item.slug || item.id,
      stock: 99
    })
    setAddedIds(prev => ({ ...prev, [item.id]: true }))
    setTimeout(() => {
      setAddedIds(prev => ({ ...prev, [item.id]: false }))
    }, 2000)
    openCart()
  }

  const handleAddAllToCart = () => {
    favorites.forEach(item => {
      const p = productsMap[item.id] || item
      addToCart({
        id: p.id,
        name: p.name,
        price: Number(p.price || 0),
        image: p.image_url || (Array.isArray(p.images) ? p.images[0] : '') || '',
        sku: p.sku || p.id,
        slug: p.slug || p.id,
        stock: 99
      })
    })
    openCart()
  }

  return (
    <div className="apple-saved-page">
      <div className="apple-saved-container">
        <EditableFlow id="saved-page" label="Estrutura dos itens salvos">
          {/* ── Breadcrumb ── */}
          <Editable as="div" widgetId="saved-breadcrumb" label="Navegação dos itens salvos" widgetType="container" editorKind="container" renderContent={false} className="apple-saved-breadcrumb">
            <Link to="/" className="breadcrumb-home">Início</Link>
            <span className="breadcrumb-sep">&gt;</span>
            <Link to="/conta" className="breadcrumb-home">Minha conta</Link>
            <span className="breadcrumb-sep">&gt;</span>
            <span className="breadcrumb-current">Itens salvos</span>
          </Editable>

          {/* ── Header TEKNIX ── */}
          <Editable as="div" widgetId="saved-header" label="Cabeçalho dos itens salvos" widgetType="container" editorKind="container" renderContent={false} className="apple-saved-header">
            <div className="apple-saved-header-main">
              <div className="apple-saved-header-text">
                <div className="apple-saved-title-row">
                  <Editable as="h1" widgetId="saveditems-1" className="apple-saved-title">Itens salvos</Editable>
                  {favorites.length > 0 && (
                    <span className="apple-saved-count-badge">
                      {favorites.length} {favorites.length === 1 ? 'item salvo' : 'itens salvos'}
                    </span>
                  )}
                </div>
              </div>

              {favorites.length > 0 && (
                <div className="apple-saved-header-actions">
                  <button
                    type="button"
                    className="apple-saved-btn-add-all"
                    onClick={handleAddAllToCart}
                    title="Mover todos para a sacola"
                    aria-label="Mover todos para a sacola"
                  >
                    <ShoppingBag size={18} />
                  </button>
                  <button
                    type="button"
                    className="apple-saved-btn-clear"
                    onClick={clearFavorites}
                    title="Limpar todos os favoritos"
                    aria-label="Limpar todos os favoritos"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              )}
            </div>
          </Editable>

          {/* ── Content Area: Empty State OR Grid ── */}
          {favorites.length === 0 ? (
            <Editable as="div" widgetId="saved-empty" label="Estado vazio dos itens salvos" widgetType="container" editorKind="container" renderContent={false} className="apple-saved-empty-view">
              <img
                className="apple-saved-empty-illustration"
                src="/saved-items-empty-tambli.webp"
                alt="Ilustração Tambli de itens salvos"
              />
              <Editable as="h2" widgetId="saveditems-3" className="apple-saved-empty-heading">Sua lista de salvos está vazia</Editable>
              <Editable as="p" widgetId="saveditems-4" className="apple-saved-empty-desc">
                Salve produtos para consultar depois.
              </Editable>
              <Link to="/produtos" className="apple-saved-empty-shop-link">
                Explorar Catálogo Tambli
              </Link>

              {/* Categorias Rápidas */}
              <div className="apple-saved-empty-suggestions">
                <span className="suggestions-label">Ou navegue por departamento:</span>
                <div className="suggestions-pills">
                  <Link to="/produtos?q=parafusadeira" className="suggestion-pill">Parafusadeiras</Link>
                  <Link to="/produtos?q=furadeira" className="suggestion-pill">Furadeiras & Marteletes</Link>
                  <Link to="/produtos?q=macaco" className="suggestion-pill">Linha Automotiva</Link>
                  <Link to="/produtos?q=ferramentas" className="suggestion-pill">Kits de Ferramentas</Link>
                </div>
              </div>
            </Editable>
          ) : (
            <Editable as="div" widgetId="saved-grid" label="Grade de itens salvos" widgetType="grid" editorKind="container" renderContent={false} className="apple-saved-items-grid">
              <EditableFlow id="saved-items" label="Cards dos itens salvos" compact>
                {favorites.map(item => {
                  const dbProd = productsMap[item.id]
                  const fullProduct: Product = dbProd || {
                    id: item.id,
                    name: item.name,
                    price: item.price,
                    promo_price: item.promo_price ?? null,
                    image_url: item.image_url || '',
                    images: item.image_url ? [item.image_url] : [],
                    slug: item.slug || item.id,
                    sku: item.sku || item.id,
                    created_at: '',
                    updated_at: ''
                  } as any

                  const isAdded = addedIds[item.id]

                  return (
                    <div key={item.id} className="apple-saved-card-wrapper">
                      <div style={{ flex: 1 }}>
                        <StorefrontProductCard
                          instance="saved"
                          to={`/${encodeURIComponent((fullProduct as any).slug || fullProduct.sku || fullProduct.id)}`}
                          product={{
                            ...storefrontCard(fullProduct),
                            id: fullProduct.id,
                            title: fullProduct.name,
                            img: fullProduct.images?.[0] || fullProduct.image_url || '',
                            images: fullProduct.images,
                            oldPrice: fullProduct.promo_price && fullProduct.promo_price < (fullProduct.price || 0) ? formatMoney(fullProduct.price || 0) : null,
                            pricePix: storefrontCard(fullProduct).pricePix,
                            hasNoPixLabel: true,
                            commerceProduct: fullProduct,
                          }}
                        />
                      </div>
                      <div className="apple-saved-card-actions">
                        <button
                          type="button"
                          className={`apple-saved-btn-buy ${isAdded ? 'is-added' : ''}`}
                          onClick={() => handleAddToCart(fullProduct)}
                        >
                          {isAdded ? (
                            <>
                              <Check size={16} />
                              <span>Adicionado!</span>
                            </>
                          ) : (
                            <>
                              <ShoppingBag size={16} />
                              <span>Mover para a sacola</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          className="apple-saved-btn-remove"
                          onClick={() => removeFavorite(item.id)}
                          title="Remover dos salvos"
                          aria-label="Remover dos salvos"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </EditableFlow>
            </Editable>
          )}
        </EditableFlow>
      </div>
    </div>
  )
}
