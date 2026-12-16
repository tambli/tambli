import { useState, useEffect } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useFavorites } from '../context/FavoritesContext'
import { useCart } from '../context/CartContext'
import { ShoppingBag, Trash2, Check, Plus, Share2, List, X, Link2, MoreVertical, LayoutGrid, ArrowLeft } from 'lucide-react'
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

interface GiftList {
  id: string
  name: string
  ownerName?: string
  message?: string
  isPublic: boolean
  createdAt: string
  itemIds: string[]
}

function encodeGiftPayload(payload: { n: string; o: string; m: string; i: string[] }) {
  try {
    const json = JSON.stringify(payload)
    return btoa(unescape(encodeURIComponent(json)))
  } catch {
    return ''
  }
}

function decodeGiftPayload(raw: string): { n: string; o: string; m: string; i: string[] } | null {
  try {
    const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))
    const json = new TextDecoder().decode(bytes)
    const parsed = JSON.parse(json)
    if (parsed && typeof parsed.n === 'string' && Array.isArray(parsed.i)) {
      return { n: parsed.n, o: String(parsed.o || 'Amigo Tambli'), m: String(parsed.m || ''), i: parsed.i }
    }
    return null
  } catch {
    return null
  }
}

export default function SavedItems() {
  const { user, loading: authLoading } = useAuth()
  const { favorites, removeFavorite, clearFavorites } = useFavorites()
  const { addToCart, openCart } = useCart()
  const [searchParams, setSearchParams] = useSearchParams()
  const sharedListId = searchParams.get('lista')
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({})
  const [productsMap, setProductsMap] = useState<Record<string, Product>>({})
  const [activeTab, setActiveTab] = useState<'saved' | 'lists'>('saved')
  const [giftLists, setGiftLists] = useState<GiftList[]>([])
  const [sharedList, setSharedList] = useState<GiftList | null>(null)
  const [sharedProducts, setSharedProducts] = useState<Product[]>([])
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newListName, setNewListName] = useState('')
  const [newListMessage, setNewListMessage] = useState('')
  const [newListPublic, setNewListPublic] = useState(true)
  const [copiedListId, setCopiedListId] = useState<string | null>(null)
  const [openMenuListId, setOpenMenuListId] = useState<string | null>(null)
  const [openSavedMenuId, setOpenSavedMenuId] = useState<string | null>(null)
  const [sharedViewMode, setSharedViewMode] = useState<'grid' | 'list'>('grid')
  const [pickingGiftProductId, setPickingGiftProductId] = useState<string | null>(null)
  const sharedPayloadParam = searchParams.get('d')

  // Carrega lista compartilhada (?lista=...&d=...) mesmo em aba anônima ou outro celular
  useEffect(() => {
    if (!sharedListId) {
      setSharedList(null)
      setSharedProducts([])
      return
    }
    let found: GiftList | null = null
    if (sharedPayloadParam) {
      const decoded = decodeGiftPayload(sharedPayloadParam)
      if (decoded) {
        found = {
          id: sharedListId,
          name: decoded.n,
          ownerName: decoded.o,
          message: decoded.m,
          isPublic: true,
          createdAt: '',
          itemIds: decoded.i,
        }
      }
    }
    if (!found) {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i)
          if (!k || !k.startsWith('tambli_gift_lists_')) continue
          const parsed: GiftList[] = JSON.parse(localStorage.getItem(k) || '[]')
          const match = parsed.find((l) => l.id === sharedListId)
          if (match) {
            found = match
            break
          }
        }
      } catch {}
    }
    setSharedList(found)
    if (found && found.itemIds.length > 0) {
      const idSet = new Set(found.itemIds)
      getProducts({ manualProductIds: found.itemIds, onlyPublished: false })
        .then((prods) => setSharedProducts(Array.isArray(prods) ? prods.filter((p) => idSet.has(p.id)) : []))
        .catch(() => setSharedProducts([]))
    } else {
      setSharedProducts([])
    }
  }, [sharedListId, sharedPayloadParam])

  const listsStorageKey = user ? `tambli_gift_lists_${user.id}` : 'tambli_gift_lists_guest'

  useEffect(() => {
    try {
      const raw = localStorage.getItem(listsStorageKey)
      if (raw) setGiftLists(JSON.parse(raw))
    } catch {}
  }, [listsStorageKey])

  const saveGiftLists = (next: GiftList[]) => {
    setGiftLists(next)
    try { localStorage.setItem(listsStorageKey, JSON.stringify(next)) } catch {}
  }

  const ownerDisplayName = String(user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email?.split('@')[0] || 'Tambli')

  const buildShareUrl = (list: GiftList) => {
    const encoded = encodeGiftPayload({
      n: list.name,
      o: list.ownerName || ownerDisplayName,
      m: list.message || '',
      i: list.itemIds || [],
    })
    return `${window.location.origin}/itens-salvos?lista=${encodeURIComponent(list.id)}${encoded ? `&d=${encodeURIComponent(encoded)}` : ''}`
  }

  const handleCreateGiftList = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newListName.trim()
    if (!trimmed) return
    const created: GiftList = {
      id: `lst-${Date.now().toString(36)}`,
      name: trimmed,
      ownerName: ownerDisplayName,
      message: newListMessage.trim(),
      isPublic: newListPublic,
      createdAt: new Date().toLocaleDateString('pt-BR'),
      itemIds: favorites.map((f) => f.id),
    }
    saveGiftLists([created, ...giftLists])
    setNewListName('')
    setNewListMessage('')
    setNewListPublic(true)
    setShowCreateModal(false)
    setActiveTab('lists')
  }

  const handleDeleteGiftList = (id: string) => {
    saveGiftLists(giftLists.filter((l) => l.id !== id))
  }

  const toggleProductInList = (listId: string, productId: string) => {
    const next = giftLists.map((l) => {
      if (l.id !== listId) return l
      const exists = l.itemIds.includes(productId)
      return {
        ...l,
        itemIds: exists ? l.itemIds.filter((id) => id !== productId) : [...l.itemIds, productId],
      }
    })
    saveGiftLists(next)
  }

  const handleCopyListLink = async (list: GiftList) => {
    const shareUrl = buildShareUrl(list)
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopiedListId(list.id)
      window.setTimeout(() => setCopiedListId((curr) => (curr === list.id ? null : curr)), 2400)
    } catch {}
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

  if (authLoading) {
    return (
      <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: 28, height: 28, border: '2px solid #e5e5ea', borderTopColor: '#000', borderRadius: '50%', animation: 'tknSpin 0.7s linear infinite' }} />
        <style>{`@keyframes tknSpin { to { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  // Visualização pública de lista compartilhada (?lista=...) — não exige login
  if (sharedListId) {
    return (
      <div className="apple-saved-page">
        <div className="apple-saved-container">
          {!sharedList ? (
            <div className="apple-saved-empty-view">
              <div style={{ width: 72, height: 72, borderRadius: '999px', background: '#EAEAEA', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
                <List size={32} strokeWidth={1.5} color="#333333" />
              </div>
              <h2 className="apple-saved-empty-heading">Lista não encontrada</h2>
              <p className="apple-saved-empty-desc">Este link de lista de presentes pode ter sido removido ou está privado.</p>
            </div>
          ) : (
            <div>
              <header
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  flexWrap: 'wrap',
                  marginTop: 32,
                  paddingBottom: 20,
                  borderBottom: '1px solid rgba(0, 0, 0, 0.08)',
                  marginBottom: 24,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <button
                    type="button"
                    onClick={() => setSearchParams({})}
                    title="Voltar para minhas listas"
                    aria-label="Voltar para minhas listas"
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
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: '#111827', letterSpacing: '-0.02em' }}>
                    {sharedList.name}
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyListLink(sharedList)}
                  title={copiedListId === sharedList.id ? 'Link copiado' : 'Compartilhar lista'}
                  aria-label={copiedListId === sharedList.id ? 'Link copiado' : 'Compartilhar lista'}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: '999px',
                    border: '1px solid rgba(0, 0, 0, 0.08)',
                    background: copiedListId === sharedList.id ? '#ecfdf5' : '#f5f5f7',
                    color: copiedListId === sharedList.id ? '#059669' : '#111827',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  {copiedListId === sharedList.id ? <Check size={17} /> : <Share2 size={17} />}
                </button>
              </header>

              {sharedProducts.length === 0 ? (
                <div className="apple-saved-empty-view">
                  <div style={{ width: 72, height: 72, borderRadius: '999px', background: '#EAEAEA', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
                    <List size={32} strokeWidth={1.5} color="#333333" />
                  </div>
                  <h2 className="apple-saved-empty-heading">Esta lista ainda não tem produtos</h2>
                  <p className="apple-saved-empty-desc">Assim que o dono adicionar produtos, eles aparecerão aqui prontos para presentear.</p>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
                    <span style={{ fontSize: 13, fontWeight: 500, color: '#52525b' }}>
                      {sharedProducts.length} {sharedProducts.length === 1 ? 'produto nesta lista' : 'produtos nesta lista'}
                    </span>
                    <div className="tkn-saved-tabs" style={{ marginTop: 0 }} role="group" aria-label="Modo de visualização">
                      <button
                        type="button"
                        className={`tkn-saved-tab ${sharedViewMode === 'grid' ? 'active' : ''}`}
                        onClick={() => setSharedViewMode('grid')}
                        title="Visualizar em cards"
                      >
                        <LayoutGrid size={15} />
                        <span>Cards</span>
                      </button>
                      <button
                        type="button"
                        className={`tkn-saved-tab ${sharedViewMode === 'list' ? 'active' : ''}`}
                        onClick={() => setSharedViewMode('list')}
                        title="Visualizar em lista"
                      >
                        <List size={15} />
                        <span>Lista</span>
                      </button>
                    </div>
                  </div>

                  {sharedViewMode === 'list' ? (
                    <div className="tkn-shared-list-rows">
                      {sharedProducts.map((prod) => {
                        const card = storefrontCard(prod)
                        const prodUrl = `/${encodeURIComponent((prod as any).slug || prod.sku || prod.id)}`
                        return (
                          <div key={prod.id} className="tkn-shared-list-row">
                            <Link to={prodUrl} className="tkn-shared-list-thumb">
                              <img src={card.img} alt={prod.name} />
                            </Link>
                            <div className="tkn-shared-list-info">
                              <Link to={prodUrl} className="tkn-shared-list-title">{prod.name}</Link>
                              <div className="tkn-shared-list-price">
                                <strong>{card.pricePix}</strong>
                                <span>no Pix</span>
                              </div>
                            </div>
                            <div className="tkn-shared-list-action" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <button
                                type="button"
                                className="tkn-create-list-btn"
                                onClick={() => handleAddToCart(prod)}
                                title="Adicionar à sacola"
                                aria-label="Adicionar à sacola"
                                style={{ width: 40, height: 40, padding: 0, justifyContent: 'center', borderRadius: 10 }}
                              >
                                <ShoppingBag size={18} />
                              </button>
                              {giftLists.some((l) => l.id === sharedList.id) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    saveGiftLists(
                                      giftLists.map((l) =>
                                        l.id === sharedList.id
                                          ? { ...l, itemIds: l.itemIds.filter((id) => id !== prod.id) }
                                          : l
                                      )
                                    )
                                  }}
                                  title="Remover da lista"
                                  aria-label="Remover da lista"
                                  style={{
                                    width: 40,
                                    height: 40,
                                    padding: 0,
                                    borderRadius: 10,
                                    border: '1px solid rgba(0, 0, 0, 0.08)',
                                    background: '#ffffff',
                                    color: '#dc2626',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <Trash2 size={17} />
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="tkn-shared-gift-grid">
                      {sharedProducts.map((prod) => (
                        <div key={prod.id} className="tkn-shared-gift-card">
                          <div className="tkn-shared-gift-card-body">
                            <StorefrontProductCard product={storefrontCard(prod)} />
                          </div>
                          <div className="tkn-shared-gift-card-footer">
                            <button
                              type="button"
                              className="tkn-create-list-btn"
                              style={{ width: '100%', justifyContent: 'center' }}
                              onClick={() => handleAddToCart(prod)}
                            >
                              <ShoppingBag size={15} />
                              <span>Adicionar à sacola</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login?redirect=/itens-salvos" replace />
  }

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

              <div className="apple-saved-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  className="tkn-create-list-btn"
                  onClick={() => setShowCreateModal(true)}
                >
                  <Plus size={16} />
                  <span>Criar lista</span>
                </button>
                {activeTab === 'saved' && favorites.length > 0 && (
                  <>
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
                  </>
                )}
              </div>
            </div>

            {/* Abas: Meus salvos | Listas de presentes (Segmented Control Tambli) */}
            <div className="tkn-saved-tabs" role="tablist" aria-label="Alternar entre salvos e listas de presentes">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'saved'}
                className={`tkn-saved-tab ${activeTab === 'saved' ? 'active' : ''}`}
                onClick={() => setActiveTab('saved')}
              >
                Meus salvos <span className="tkn-saved-tab-count">{favorites.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'lists'}
                className={`tkn-saved-tab ${activeTab === 'lists' ? 'active' : ''}`}
                onClick={() => setActiveTab('lists')}
              >
                Minhas listas <span className="tkn-saved-tab-count">{giftLists.length}</span>
              </button>
            </div>
          </Editable>

          {/* ── Content Area: Listas de Presentes OR Meus Salvos ── */}
          {activeTab === 'lists' ? (
            giftLists.length === 0 ? (
              <div className="apple-saved-empty-view">
                <div
                  aria-hidden="true"
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: '999px',
                    background: '#EAEAEA',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 20,
                  }}
                >
                  <List size={32} strokeWidth={1.5} color="#333333" />
                </div>
                <h2 className="apple-saved-empty-heading">Crie sua primeira lista</h2>
                <p className="apple-saved-empty-desc">
                  Organize seus produtos favoritos e compartilhe o link com quem quiser.
                </p>
                <button
                  type="button"
                  className="tkn-create-list-btn"
                  onClick={() => setShowCreateModal(true)}
                >
                  <Plus size={16} />
                  <span>Criar lista</span>
                </button>
              </div>
            ) : (
              <div className="tkn-gift-lists-grid">
                {giftLists.map((list) => {
                  const shareUrl = buildShareUrl(list)
                  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`Confira minha lista "${list.name}" na Tambli: ${shareUrl}`)}`
                  const isCopied = copiedListId === list.id
                  const firstItem = list.itemIds[0] ? (productsMap[list.itemIds[0]] || favorites.find((f) => f.id === list.itemIds[0])) : null
                  const firstImg = firstItem ? ((firstItem as any).images?.[0] || (firstItem as any).image_url || '') : ''
                  const isMenuOpen = openMenuListId === list.id
                  return (
                    <article
                      key={list.id}
                      className="tkn-gift-list-card tkn-ml-list-card"
                      onClick={() => {
                        setOpenMenuListId(null)
                        setSearchParams({ lista: list.id })
                      }}
                    >
                      {/* Área superior de capa (sempre ícone minimalista lista + coração) */}
                      <div className="tkn-ml-list-cover">
                        <svg viewBox="0 0 48 48" width="52" height="52" fill="none" stroke="#9ca3af" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <line x1="10" y1="14" x2="28" y2="14" />
                          <line x1="10" y1="20" x2="22" y2="20" />
                          <line x1="10" y1="26" x2="18" y2="26" />
                          <path d="M35.5 22.8a4.8 4.8 0 0 0-6.8 0l-.7.7-.7-.7a4.8 4.8 0 0 0-6.8 6.8l.7.7L28 37l6.8-6.7.7-.7a4.8 4.8 0 0 0 0-6.8z" />
                        </svg>
                      </div>

                      {/* Área inferior com título, ⋮ e contagem */}
                      <div className="tkn-ml-list-body">
                        <div className="tkn-ml-list-title-row">
                          <h3 className="tkn-ml-list-title">{list.name}</h3>
                          <div className="tkn-ml-list-menu-wrap" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="tkn-ml-list-dots"
                              aria-label="Opções da lista"
                              onClick={() => setOpenMenuListId((curr) => (curr === list.id ? null : list.id))}
                            >
                              <MoreVertical size={18} />
                            </button>
                            {isMenuOpen && (
                              <div className="tkn-ml-list-dropdown" role="menu">
                                <button type="button" role="menuitem" onClick={() => { setOpenMenuListId(null); setSearchParams({ lista: list.id }) }}>
                                  Abrir lista
                                </button>
                                <button type="button" role="menuitem" onClick={() => { handleCopyListLink(list); setOpenMenuListId(null) }}>
                                  {isCopied ? 'Link copiado ✓' : 'Copiar link'}
                                </button>
                                <a href={whatsappHref} target="_blank" rel="noreferrer" role="menuitem" onClick={() => setOpenMenuListId(null)}>
                                  Compartilhar no WhatsApp
                                </a>
                                <button type="button" role="menuitem" className="danger" onClick={() => { setOpenMenuListId(null); handleDeleteGiftList(list.id) }}>
                                  Excluir lista
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                        <p className="tkn-ml-list-type">Lista de produtos</p>
                        <p className="tkn-ml-list-count">
                          {list.itemIds.length === 0
                            ? 'Você não tem produtos'
                            : `${list.itemIds.length} ${list.itemIds.length === 1 ? 'produto' : 'produtos'}`}
                        </p>
                      </div>
                    </article>
                  )
                })}
              </div>
            )
          ) : favorites.length === 0 ? (
            <Editable as="div" widgetId="saved-empty" label="Estado vazio dos itens salvos" widgetType="container" editorKind="container" renderContent={false} className="apple-saved-empty-view">
              <div
                aria-hidden="true"
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: '999px',
                  background: '#EAEAEA',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 20,
                }}
              >
                <svg viewBox="0 0 24 24" width="34" height="34" fill="#ffffff" stroke="#333333" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
              </div>
              <Editable as="h2" widgetId="saveditems-3" className="apple-saved-empty-heading">Sua lista de salvos está vazia</Editable>
              <Editable as="p" widgetId="saveditems-4" className="apple-saved-empty-desc">
                Salve produtos para consultar depois.
              </Editable>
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
                      <div className="apple-saved-card-actions" style={{ justifyContent: 'flex-end', position: 'relative' }}>
                        <div className="tkn-ml-list-menu-wrap">
                          <button
                            type="button"
                            className="tkn-ml-list-dots"
                            aria-label="Opções do produto"
                            onClick={() => setOpenSavedMenuId((curr) => (curr === item.id ? null : item.id))}
                          >
                            <MoreVertical size={18} />
                          </button>
                          {openSavedMenuId === item.id && (
                            <div className="tkn-ml-list-dropdown" role="menu">
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  handleAddToCart(fullProduct)
                                  setOpenSavedMenuId(null)
                                }}
                              >
                                {isAdded ? 'Adicionado à sacola ✓' : 'Mover para a sacola'}
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setPickingGiftProductId(fullProduct.id)
                                  setOpenSavedMenuId(null)
                                }}
                              >
                                Adicionar a uma lista
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className="danger"
                                onClick={() => {
                                  removeFavorite(item.id)
                                  setOpenSavedMenuId(null)
                                }}
                              >
                                Remover dos salvos
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </EditableFlow>
            </Editable>
          )}
        </EditableFlow>
      </div>

      {/* Modal Escolher Lista de Presentes para um produto salvo */}
      {pickingGiftProductId && (
        <div
          className="tkn-list-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Adicionar à lista de presentes"
          onClick={() => setPickingGiftProductId(null)}
        >
          <div className="tkn-list-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tkn-list-modal-header">
              <h2>Adicionar a uma lista</h2>
              <button
                type="button"
                className="tkn-list-modal-close"
                onClick={() => setPickingGiftProductId(null)}
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>
            {giftLists.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <p style={{ margin: 0, fontSize: 13, color: '#52525b' }}>
                  Você ainda não tem nenhuma lista de presentes criada.
                </p>
                <button
                  type="button"
                  className="tkn-create-list-btn"
                  onClick={() => {
                    setPickingGiftProductId(null)
                    setShowCreateModal(true)
                  }}
                >
                  <Plus size={15} />
                  <span>Criar minha primeira lista</span>
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {giftLists.map((list) => {
                  const isInList = list.itemIds.includes(pickingGiftProductId)
                  return (
                    <button
                      key={list.id}
                      type="button"
                      onClick={() => toggleProductInList(list.id, pickingGiftProductId)}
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
          </div>
        </div>
      )}

      {/* Modal Criar Lista de Presentes (Padrão Tambli — rápido e sem fricção) */}
      {showCreateModal && (
        <div
          className="tkn-list-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Criar lista de presentes"
          onClick={() => setShowCreateModal(false)}
        >
          <div className="tkn-list-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tkn-list-modal-header">
              <h2>Criar lista</h2>
              <button
                type="button"
                className="tkn-list-modal-close"
                onClick={() => setShowCreateModal(false)}
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateGiftList} className="tkn-list-modal-form">
              <div className="tkn-list-field">
                <label htmlFor="tkn-gift-list-name">Nome da lista</label>
                <input
                  id="tkn-gift-list-name"
                  type="text"
                  maxLength={40}
                  autoFocus
                  placeholder="Nome da lista"
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  required
                />
                <span className="tkn-list-counter">{newListName.length} / 40</span>
              </div>
              <div className="tkn-list-modal-actions">
                <button type="button" className="tkn-list-cancel" onClick={() => setShowCreateModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="tkn-create-list-btn" disabled={!newListName.trim()}>
                  Criar lista
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
