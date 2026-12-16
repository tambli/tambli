import { useState, useEffect, useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { createPage } from '../services/pageBuilder'
import type { Product } from '../types/database'
import { unifiedCatalogService, sellersAdminStore } from '@tambli/core'
import {
  SlidersHorizontal,
  ArrowUpDown,
  FileSpreadsheet,
  FileText,
  Plus,
  Share2,
  Copy,
  Trash2,
  GripVertical,
  ExternalLink,
  ListFilter,
  LayoutTemplate,
  Eye,
  MoreVertical,
  Edit,
  Package,
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight
} from 'lucide-react'
import './ProductsList.css'
import '../components/ui/HubDataTable/HubDataTable.css'
import { exportToPDF, exportToXLSX } from '../lib/exportTable'
import DeleteConfirmationModal from '../components/DeleteConfirmationModal'
import { updateSitePublication } from '../services/unifiedOperations'

function formatMoney(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function summarizeProductName(name: string, maxLength = 76) {
  const normalized = name.trim().replace(/\s+/g, ' ')
  if (normalized.length <= maxLength) return normalized
  const shortened = normalized.slice(0, maxLength).replace(/\s+\S*$/, '')
  return `${shortened}…`
}

function getProductOrigin(product: Product): { key: 'tambli' | 'vendedor'; label: string } {
  const raw = product as any
  const meta = Array.isArray(raw.store_meta) ? raw.store_meta[0] : raw.store_meta
  const sellerId = raw.seller_id || raw.owner_seller_id || meta?.seller_id || raw.created_by_seller_id
  if (sellerId) {
    const seller = sellersAdminStore.getById(String(sellerId))
    return { key: 'vendedor', label: seller?.tradeName ? `Vendedor: ${seller.tradeName}` : 'Vendedor' }
  }
  return { key: 'tambli', label: 'Catálogo Tambli' }
}

type ProductChannel = { key: string; label: string; active: boolean; logoSrc?: string }

const CHANNEL_LOGOS: Record<string, string> = {
  site: '/tambli-favicon.png',
  loja: '/tambli-favicon.png',
  mercadolivre: '/logos/mercado-livre.svg',
  mercado_livre: '/logos/mercado-livre.svg',
  ml: '/logos/mercado-livre.svg',
  shopee: '/logos/shopee.svg',
}

function getProductChannels(product: Product, storeMeta: any): ProductChannel[] {
  const channels: ProductChannel[] = []
  const isStorePublished = Boolean((product as any).is_site_published ?? storeMeta?.published ?? (product as any).published)
  if (isStorePublished) channels.push({ key: 'site', label: 'Loja', active: true, logoSrc: CHANNEL_LOGOS.site })

  const listings = Array.isArray((product as any).marketplace_listings)
    ? (product as any).marketplace_listings
    : []
  const labels: Record<string, string> = {
    mercadolivre: 'Mercado Livre', mercado_livre: 'Mercado Livre', ml: 'Mercado Livre',
    shopee: 'Shopee', magalu: 'Magalu', amazon: 'Amazon', tiktok: 'TikTok Shop',
  }
  const seen = new Set(channels.map((channel) => channel.key))
  listings.forEach((listing: any) => {
    const key = String(listing.channel || '').toLowerCase().trim()
    if (!key || seen.has(key)) return
    seen.add(key)
    channels.push({
      key,
      label: labels[key] || key.replace(/[_-]/g, ' '),
      active: ['active', 'published', 'open'].includes(String(listing.status || '').toLowerCase()),
    })
  })
  return channels
}

export default function ProductsList() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [originFilter, setOriginFilter] = useState<'all' | 'tambli' | 'vendedor'>('all')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [inlinePrices, setInlinePrices] = useState<Record<string, { price: string; promo: string }>>({})
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [masterCatalogKeys, setMasterCatalogKeys] = useState<Set<string>>(() => {
    const items = sellersAdminStore.listMasterCatalog()
    return new Set(items.flatMap((m) => [m.title.trim().toLowerCase(), m.ean?.trim().toLowerCase(), m.skuBase?.trim().toLowerCase()].filter(Boolean) as string[]))
  })
  const [catalogNotice, setCatalogNotice] = useState<string | null>(null)

  const isInMasterCatalog = (product: Product) => {
    const titleKey = (product.name || '').trim().toLowerCase()
    const eanKey = String((product as any).ean || (product as any).gtin || '').trim().toLowerCase()
    const skuKey = String((product as any).sku || '').trim().toLowerCase()
    return Boolean(
      (titleKey && masterCatalogKeys.has(titleKey)) ||
      (eanKey && masterCatalogKeys.has(eanKey)) ||
      (skuKey && masterCatalogKeys.has(skuKey))
    )
  }

  const handlePublishToMasterCatalog = (product: Product) => {
    setOpenMenuId(null)
    if (isInMasterCatalog(product)) {
      setCatalogNotice(`"${product.name}" já está disponível no Catálogo Mestre.`)
      setTimeout(() => setCatalogNotice(null), 4000)
      return
    }
    const imgUrl =
      (Array.isArray(product.images) && product.images[0]) ||
      (product as any).image_url ||
      (product as any).thumbnail ||
      ''
    // Publica SOMENTE a ficha canônica (nunca preço, estoque, custo ou SKU privado)
    const created = sellersAdminStore.createMasterProduct({
      ean: String((product as any).ean || (product as any).gtin || ''),
      skuBase: String((product as any).sku || product.id),
      title: product.name,
      brand: String((product as any).brand || 'Tambli'),
      model: String((product as any).model || (product as any).sku || ''),
      category: String((product as any).category || 'Geral'),
      imageUrl: imgUrl,
      specs: String(product.description || '').slice(0, 600),
    })
    setMasterCatalogKeys((prev) => {
      const next = new Set(prev)
      next.add(created.title.trim().toLowerCase())
      if (created.ean) next.add(created.ean.trim().toLowerCase())
      if (created.skuBase) next.add(created.skuBase.trim().toLowerCase())
      return next
    })
    setCatalogNotice(`"${product.name}" publicado no Catálogo Mestre. Vendedores podem vincular ofertas com SKU, preço e estoque próprios.`)
    setTimeout(() => setCatalogNotice(null), 5000)
  }
  const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; ids: string[]; name: string }>({
    isOpen: false,
    ids: [],
    name: ''
  })

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement
      if (!target.closest('.product-dropdown-wrapper')) {
        setOpenMenuId(null)
      }
    }
    window.addEventListener('click', handleClickOutside)
    return () => window.removeEventListener('click', handleClickOutside)
  }, [])

  useEffect(() => {
    fetchProducts()
    const handleSync = () => fetchProducts()
    window.addEventListener('tambli:catalog-synced', handleSync)
    window.addEventListener('focus', handleSync)
    return () => {
      window.removeEventListener('tambli:catalog-synced', handleSync)
      window.removeEventListener('focus', handleSync)
    }
  }, [])

  async function fetchProducts() {
    try {
      let { data, error } = await supabase
        .from('products')
        .select('*, store_meta:product_store_metadata(*), marketplace_listings(id, channel, status, external_id, last_synced_at)')
        .order('created_at', { ascending: false })

      // The product catalog remains usable if an older database has not yet
      // exposed the listings relationship to the HUB role.
      if (error) {
        const fallback = await supabase
          .from('products')
          .select('*, store_meta:product_store_metadata(*)')
          .order('created_at', { ascending: false })
        data = fallback.data
        error = fallback.error
      }

      let allList: any[] = (!error && data) ? [...data] : []

      // Mescla com produtos cadastrados via Catálogo Unificado (Hub ou Marketplace)
      try {
        const unifiedList = await unifiedCatalogService.getProducts()
        const existingIds = new Set(allList.map(p => String(p.id).toLowerCase()))
        const existingSkus = new Set(allList.map(p => String(p.sku || '').toLowerCase()))
        const unifiedSkus = new Set(unifiedList.map(u => String(u.sku || u.id).toLowerCase()))

        // Sincroniza produtos ativos do banco Hub para o Catálogo Unificado (Site 5173 e Marketplace 5177)
        if (data && data.length > 0) {
          for (const p of data) {
            const key = String(p.sku || p.id).toLowerCase()
            if (!unifiedSkus.has(key)) {
              const meta = Array.isArray(p.store_meta) ? p.store_meta[0] : p.store_meta
              const specs = typeof meta?.specifications === 'string' ? JSON.parse(meta.specifications) : (meta?.specifications || {})
              const gallery = Array.isArray(specs?.gallery_images) ? specs.gallery_images : []
              const mainImg = meta?.seo?.store_image || p.image_url || gallery[0] || 'https://images.unsplash.com/photo-1504148455328-c376907d081c?w=600&auto=format&fit=crop&q=80'
              const allImgs = Array.from(new Set([mainImg, ...gallery].filter(Boolean)))
              const salePrice = Number(meta?.sale_price || p.site_price || p.sale_price || p.price || 149.9)
              const promoPrice = meta?.promotional_price ? Number(meta.promotional_price) : null

              unifiedCatalogService.publishProduct({
                id: p.id,
                sku: p.sku || `TK-${p.id.slice(0, 8).toUpperCase()}`,
                title: p.name,
                name: p.name,
                brand: p.brand || 'Teknix Pro',
                model: p.model || '',
                category: p.category || (meta?.seo?.category || 'Ferramentas'),
                price: salePrice,
                promotional_price: promoPrice,
                stock: p.stock !== undefined ? p.stock : 20,
                status: p.status || 'active',
                is_site_published: meta?.published !== false,
                images: allImgs,
                image_url: mainImg,
                description: meta?.store_description || p.description || '',
              }).catch(() => {})
            }
          }
        }

        for (const u of unifiedList) {
          if (!existingIds.has(String(u.id).toLowerCase()) && !existingSkus.has(String(u.sku).toLowerCase())) {
            allList.unshift({
              id: u.id,
              name: u.title || u.name,
              sku: u.sku,
              brand: u.brand || 'TEKNIX',
              model: u.model || '',
              category: u.category || 'Geral',
              price: u.price,
              site_price: u.price,
              promo_price: u.promotional_price,
              stock: u.stock,
              status: u.status,
              is_site_published: u.is_site_published,
              image_url: u.image_url || u.images?.[0],
              store_meta: {
                sale_price: u.price,
                promotional_price: u.promotional_price,
                published: u.is_site_published !== false && u.status === 'active',
              },
              created_at: u.created_at || new Date().toISOString(),
            })
            existingIds.add(String(u.id).toLowerCase())
            existingSkus.add(String(u.sku).toLowerCase())
          }
        }
      } catch (uErr) {
        console.warn('[ProductsList] Erro ao mesclar catálogo unificado:', uErr)
      }

      if (allList.length > 0) {
        setProducts(allList)
        const initialPrices: Record<string, { price: string; promo: string }> = {}
        allList.forEach(p => {
          const storeMeta = Array.isArray((p as any).store_meta) ? (p as any).store_meta[0] : (p as any).store_meta
          const curPrice = (p as any).site_price || storeMeta?.sale_price || p.price || 0
          const curPromo = storeMeta?.promotional_price || p.promo_price || ''
          initialPrices[p.id] = {
            price: curPrice ? curPrice.toString() : '0',
            promo: curPromo ? curPromo.toString() : ''
          }
        })
        setInlinePrices(initialPrices)
      } else {
        setProducts([])
        setInlinePrices({})
      }
    } catch (e) {
      console.error('[ProductsList] Erro ao carregar produtos:', e)
      setProducts([])
      setInlinePrices({})
    } finally {
      setLoading(false)
    }
  }

  async function handleUpdateInlinePrice(id: string, field: 'price' | 'promo', value: string) {
    setInlinePrices(prev => ({
      ...prev,
      [id]: {
        ...prev[id],
        [field]: value
      }
    }))

    const numValue = parseFloat(value) || 0
    try {
      const product = products.find(item => item.id === id)
      const storeMeta = Array.isArray((product as any)?.store_meta)
        ? (product as any).store_meta[0]
        : (product as any)?.store_meta
      const isPublished = Boolean((product as any)?.is_site_published ?? storeMeta?.published ?? (product as any)?.published)
      if (field === 'price') {
        await updateSitePublication(id, { published: isPublished, price: numValue })
      } else {
        await updateSitePublication(id, { published: isPublished, promotionalPrice: numValue > 0 ? numValue : null })
      }
    } catch (e) {
      console.error('Error saving inline price:', e)
    }
  }

  async function toggleProductPublish(productId: string, willPublish: boolean) {
    try {
      await updateSitePublication(productId, { published: willPublish })

      setProducts(prev => prev.map(p => {
        if (p.id !== productId) return p
        const currentMeta = Array.isArray((p as any).store_meta) ? (p as any).store_meta[0] : (p as any).store_meta
        return {
          ...p,
          is_site_published: willPublish,
          store_meta: { ...(currentMeta || {}), published: willPublish }
        }
      }))
    } catch (e) {
      console.error('Erro ao alternar publicação:', e)
    }
  }

  function requestDelete(product: Product) {
    setDeleteModal({
      isOpen: true,
      ids: [product.id],
      name: product.name
    })
  }

  function requestBulkDelete() {
    if (selectedIds.length === 0) return
    setDeleteModal({
      isOpen: true,
      ids: [...selectedIds],
      name: `${selectedIds.length} produto(s) selecionado(s)`
    })
  }

  async function confirmDeleteProducts() {
    try {
      await supabase.from('products').delete().in('id', deleteModal.ids)
      setProducts(products.filter(p => !deleteModal.ids.includes(p.id)))
      setSelectedIds(selectedIds.filter(id => !deleteModal.ids.includes(id)))
      setDeleteModal({ isOpen: false, ids: [], name: '' })
    } catch (e) {
      console.error('Erro ao excluir produto:', e)
      alert('Erro ao excluir produto.')
    }
  }

  async function handleDuplicate(product: Product) {
    const duplicatedName = `${product.name} (Cópia)`
    try {
      const { data, error } = await supabase
        .from('products')
        .insert({
          ...product,
          id: undefined,
          name: duplicatedName,
          slug: `${product.slug}-copia-${Date.now()}`,
          created_at: new Date().toISOString()
        })
        .select()
        .single()

      if (!error && data) {
        setProducts([data, ...products])
      } else {
        setProducts([
          { ...product, id: Date.now().toString(), name: duplicatedName },
          ...products
        ])
      }
    } catch (e) {
      setProducts([
        { ...product, id: Date.now().toString(), name: duplicatedName },
        ...products
      ])
    }
  }

  const [editingPageId, setEditingPageId] = useState<string | null>(null)

  async function handleEditProductPage(product: Product) {
    setEditingPageId(product.id)
    try {
      // 1. Verifica se o produto já tem página vinculada
      const { data: productRow } = await supabase
        .from('products')
        .select('id, slug, name, presentation_page_id')
        .eq('id', product.id)
        .maybeSingle()

      if (productRow?.presentation_page_id) {
        const { data: linkedPage } = await supabase
          .from('pages')
          .select('id')
          .eq('id', productRow.presentation_page_id)
          .maybeSingle()

        if (linkedPage?.id) {
          window.open(`/editor/page/${linkedPage.id}`, '_blank', 'noopener,noreferrer')
          setEditingPageId(null)
          return
        }
      }

      // 2. Busca página existente pelo slug do produto
      const productSlug = (productRow?.slug || product.slug || `produto-${product.id}`).replace(/^\/+/, '')
      const targetSlug = `produto/${productSlug}`

      const { data: existingPage } = await supabase
        .from('pages')
        .select('id')
        .or(`slug.eq.${targetSlug},slug.eq./${targetSlug}`)
        .maybeSingle()

      if (existingPage?.id) {
        // Vincula a página encontrada ao produto
        await supabase.from('products').update({ presentation_page_id: existingPage.id }).eq('id', product.id)
        window.open(`/editor/page/${existingPage.id}`, '_blank', 'noopener,noreferrer')
        setEditingPageId(null)
        return
      }

      // 3. Cria nova página de produto (template padrão)
      const newPage = await createPage({
        title: (productRow?.name || product.name) + ' — Página do Produto',
        slug: targetSlug,
        type: 'product',
        status: 'published',
        seo_title: `${productRow?.name || product.name} — TEKNIX`,
        seo_description: ''
      })

      // 4. Vincula ao produto via presentation_page_id
      await supabase.from('products').update({ presentation_page_id: newPage.id }).eq('id', product.id)

      window.open(`/editor/page/${newPage.id}`, '_blank', 'noopener,noreferrer')
    } catch (e) {
      console.error('Erro ao abrir editor do produto:', e)
      alert('Não foi possível abrir o editor. Tente novamente.')
    } finally {
      setEditingPageId(null)
    }
  }

  const filterParam = searchParams.get('filter')
  const [currentPage, setCurrentPage] = useState(1)
  const [currentPageSize, setCurrentPageSize] = useState(10)

  const filteredProducts = products.filter(p => {
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.sku && p.sku.toLowerCase().includes(search.toLowerCase()))
    if (!matchSearch) return false
    if (originFilter !== 'all' && getProductOrigin(p).key !== originFilter) return false
    if (filterParam === 'low_stock') {
      return (p.stock ?? 0) <= 3
    }
    return true
  })

  useEffect(() => {
    setCurrentPage(1)
  }, [search, filterParam, originFilter, currentPageSize])

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / currentPageSize))
  const startItem = filteredProducts.length === 0 ? 0 : (currentPage - 1) * currentPageSize + 1
  const endItem = Math.min(currentPage * currentPageSize, filteredProducts.length)
  const paginatedProducts = filteredProducts.slice((currentPage - 1) * currentPageSize, currentPage * currentPageSize)

  const visiblePages = useMemo(() => {
    const pages: (number | 'ellipsis')[] = []
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i)
    } else {
      pages.push(1)
      if (currentPage > 3) pages.push('ellipsis')

      const start = Math.max(2, currentPage - 1)
      const end = Math.min(totalPages - 1, currentPage + 1)
      for (let i = start; i <= end; i++) {
        if (!pages.includes(i)) pages.push(i)
      }

      if (currentPage < totalPages - 2) pages.push('ellipsis')
      if (!pages.includes(totalPages)) pages.push(totalPages)
    }
    return pages
  }, [currentPage, totalPages])

  async function exportProducts(type: 'xlsx' | 'pdf') {
    const rows = filteredProducts.map(product => ({
      produto: product.name,
      sku: product.sku || '',
      estoque: product.stock ?? 0,
      preco: product.price ?? 0
    }))
    const columns = [
      { key: 'produto', label: 'Produto' },
      { key: 'sku', label: 'SKU' },
      { key: 'estoque', label: 'Estoque' },
      { key: 'preco', label: 'Preço' }
    ]
    if (type === 'xlsx') await exportToXLSX(rows, columns, 'produtos')
    else await exportToPDF(rows, columns, 'Produtos', undefined, 'produtos')
  }

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredProducts.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(filteredProducts.map(p => p.id))
    }
  }

  const toggleSelect = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter(item => item !== id))
    } else {
      setSelectedIds([...selectedIds, id])
    }
  }

  return (
    <div className="products-page-container">
      <div className="products-wrapper">
        
        {/* Top Actions */}
        <div className="hub-table-top-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBottom: 16 }}>
          <Link to="/hub/destaques" className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <LayoutTemplate size={14} /> Destaques
          </Link>
          <Link to="/hub/produtos/novo" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={15} /> Adicionar produto
          </Link>
        </div>

        {/* Search & Filters / Bulk Actions Bar */}
        {selectedIds.length > 0 ? (
          <div className="products-search-bar" style={{ background: '#F7F7F7', borderColor: '#cbd5e1' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                {selectedIds.length} produto{selectedIds.length !== 1 ? 's' : ''} selecionado{selectedIds.length !== 1 ? 's' : ''}
              </span>
              <button
                className="btn-filter-action"
                onClick={requestBulkDelete}
                style={{ color: '#dc2626', borderColor: '#fca5a5', background: '#fef2f2', fontWeight: 600 }}
              >
                <Trash2 size={13} /> Excluir selecionados
              </button>
              <button className="btn-filter-action" onClick={() => exportProducts('xlsx')}>
                <FileSpreadsheet size={13} /> Exportar Excel
              </button>
              <button className="btn-filter-action" onClick={() => exportProducts('pdf')}>
                <FileText size={13} /> Exportar PDF
              </button>
            </div>
            <button
              className="btn-filter-action"
              onClick={() => setSelectedIds([])}
              style={{ background: 'transparent' }}
            >
              Limpar seleção
            </button>
          </div>
        ) : (
          <div className="products-search-bar">
            <div className="products-search-input-wrap">
              <input
                type="text"
                className="products-search-input raw-input"
                placeholder="Buscar produtos por nome, SKU ou tags"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <button className="btn-filter-action" onClick={() => {}}>
              <SlidersHorizontal size={12} /> Filtrar
            </button>

            <select
              className="btn-filter-action"
              value={originFilter}
              onChange={(e) => setOriginFilter(e.target.value as 'all' | 'tambli' | 'vendedor')}
              aria-label="Filtrar origem do produto"
            >
              <option value="all">Todas as origens</option>
              <option value="tambli">Catálogo Tambli</option>
              <option value="vendedor">Produtos de vendedores</option>
            </select>

            <button className="btn-filter-action" onClick={() => {}}>
              <ArrowUpDown size={12} /> Mais novo
            </button>

            <div className="products-export-actions" aria-label="Exportar produtos">
              <button className="btn-filter-action" onClick={() => exportProducts('xlsx')} title="Exportar para Excel">
                <FileSpreadsheet size={12} /> Excel
              </button>
              <button className="btn-filter-action" onClick={() => exportProducts('pdf')} title="Exportar para PDF">
                <FileText size={12} /> PDF
              </button>
            </div>
          </div>
        )}

        <div style={{ fontSize: '0.82rem', color: '#6b7280', fontWeight: 600 }}>
          {filteredProducts.length} produto{filteredProducts.length !== 1 ? 's' : ''}
        </div>

        {/* Products Table */}
        {catalogNotice && (
        <div
          role="status"
          style={{
            marginBottom: 14,
            padding: '12px 16px',
            borderRadius: 8,
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            color: '#166534',
            fontSize: 13,
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>{catalogNotice}</span>
          <button
            type="button"
            onClick={() => setCatalogNotice(null)}
            style={{ border: 0, background: 'transparent', color: '#166534', cursor: 'pointer', fontWeight: 600 }}
          >
            Fechar
          </button>
        </div>
      )}

      <div className="products-table-card">
          <div className="products-table-header">
            <div>
              <input
                type="checkbox"
                checked={selectedIds.length > 0 && selectedIds.length === filteredProducts.length}
                onChange={toggleSelectAll}
              />
            </div>
            <div>Produto</div>
            <div>Estoque</div>
            <div>Preço</div>
            <div>Promocional</div>
            <div>Canais</div>
            <div>Ações</div>
          </div>

          {loading ? (
            <div style={{ padding: '30px', textAlign: 'center', color: '#6b7280', fontSize: '0.88rem' }}>
              Carregando produtos da loja...
            </div>
          ) : filteredProducts.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>
              Nenhum produto encontrado.
            </div>
          ) : (
            paginatedProducts.map((product, index) => {
              const storeMeta = Array.isArray((product as any).store_meta) ? (product as any).store_meta[0] : (product as any).store_meta
              const rawPrice = (product as any).site_price ?? storeMeta?.sale_price ?? (product as any).sell_price ?? product.price ?? 0
              const salePrice = Number(rawPrice)
              const rawPromo = storeMeta?.promotional_price ?? product.promo_price ?? null
              const promoPrice = (rawPromo && Number(rawPromo) > 0) ? Number(rawPromo) : null
              const imgUrl = (product.images && product.images[0]) || product.image_url || (product as any).main_image || ''
              const isPub = Boolean((product as any).is_site_published ?? storeMeta?.published ?? (product as any).published)
              const channels = getProductChannels(product, storeMeta)
              const isMenuOpen = openMenuId === product.id
              const isNearBottom = index >= Math.max(0, paginatedProducts.length - 2) && paginatedProducts.length >= 3

              return (
                <div
                  key={product.id}
                  className={`products-table-row${isMenuOpen ? ' menu-open' : ''}`}
                  onClick={(e) => {
                    const target = e.target as HTMLElement
                    if (
                      target.closest('input') ||
                      target.closest('button') ||
                      target.closest('a') ||
                      target.closest('.product-dropdown-wrapper') ||
                      target.closest('.product-editable-price-group')
                    ) {
                      return
                    }
                    navigate(`/hub/produtos/${product.id}`)
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(product.id)}
                      onChange={() => toggleSelect(product.id)}
                    />
                  </div>

                  <div className="product-cell-main">
                    <GripVertical size={16} className="product-drag-dots" />
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={product.name}
                        className="product-thumb"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                          const next = e.currentTarget.nextElementSibling as HTMLElement
                          if (next) next.style.display = 'flex'
                        }}
                      />
                    ) : null}
                    <div
                      className="product-thumb-placeholder"
                      style={{ display: imgUrl ? 'none' : 'flex' }}
                      title="Sem foto cadastrada"
                    >
                      <Package size={18} color="#9ca3af" />
                    </div>
                    <Link
                      to={`/hub/produtos/${product.id}`}
                      className="product-name-link"
                      title={product.name}
                      aria-label={`Ver produto ${product.name}`}
                      onClick={(event) => event.stopPropagation()}
                    >
                      {summarizeProductName(product.name)}
                    </Link>
                    <span style={{ fontSize: 11, color: getProductOrigin(product).key === 'vendedor' ? '#2563eb' : '#64748b', marginTop: 3 }}>
                      {getProductOrigin(product).label}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.85rem', color: '#4b5563', fontWeight: 600 }}>
                    {product.manage_stock === false ? '∞ Infinito' : `${product.stock || 0} unid.`}
                  </div>

                  <div>
                    <span className="product-price-text">
                      {salePrice > 0 ? formatMoney(salePrice) : 'R$ 0,00'}
                    </span>
                  </div>

                  <div>
                    <span className={promoPrice ? "product-promo-text" : "product-no-promo-text"}>
                      {promoPrice ? formatMoney(promoPrice) : '—'}
                    </span>
                  </div>

                  <div>
                    <div className="product-channel-list" aria-label={`Canais de ${product.name}`}>
                      {channels.length ? channels.map((channel) => {
                        const logoSrc = channel.logoSrc || CHANNEL_LOGOS[channel.key]
                        return (
                          <span key={channel.key} className={`product-channel-badge ${channel.active ? 'active' : 'paused'}`} title={`${channel.label} (${channel.active ? 'Ativo' : 'Pausado'})`}>
                            {logoSrc ? (
                              <img src={logoSrc} alt="" className="product-channel-logo" width={14} height={14} />
                            ) : (
                              <span className="status-badge-dot" />
                            )}
                            {channel.label}
                          </span>
                        )
                      }) : (
                        <button
                          type="button"
                          className={`product-status-badge ${isPub ? 'published' : 'draft'}`}
                          onClick={() => toggleProductPublish(product.id, !isPub)}
                          title="Publicar na vitrine oficial da loja"
                        >
                          <span className="status-badge-dot" />
                          Não publicado
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="product-actions-cell">
                    <div className="product-dropdown-wrapper">
                      <button
                        type="button"
                        className={`product-dots-btn ${openMenuId === product.id ? 'active' : ''}`}
                        title="Mais opções"
                        onClick={(e) => {
                          e.stopPropagation()
                          setOpenMenuId(openMenuId === product.id ? null : product.id)
                        }}
                      >
                        <MoreVertical size={16} />
                      </button>

                      {openMenuId === product.id && (
                        <div className={`product-action-dropdown-menu${isNearBottom ? ' dropdown-up' : ''}`} onClick={(e) => e.stopPropagation()}>
                          <Link
                            to={`/hub/produtos/${product.id}`}
                            className="product-dropdown-item"
                            onClick={(event) => {
                              event.stopPropagation()
                              setOpenMenuId(null)
                            }}
                          >
                            <Package size={15} />
                            <span>Ver Visão Geral no HUB</span>
                          </Link>

                          <Link
                            to={`/hub/produtos/editar/${product.id}`}
                            className="product-dropdown-item"
                            onClick={(event) => {
                              event.stopPropagation()
                              setOpenMenuId(null)
                            }}
                          >
                            <Edit size={15} />
                            <span>Editar Cadastro</span>
                          </Link>

                          <button
                            type="button"
                            className="product-dropdown-item"
                            onClick={(event) => {
                              event.stopPropagation()
                              handlePublishToMasterCatalog(product)
                            }}
                          >
                            <Layers size={15} />
                            <span>{isInMasterCatalog(product) ? 'No Catálogo Mestre' : 'Publicar no Catálogo Mestre'}</span>
                          </button>

                          <button
                            type="button"
                            className="product-dropdown-item"
                            disabled={editingPageId === product.id}
                            onClick={() => {
                              setOpenMenuId(null)
                              handleEditProductPage(product)
                            }}
                          >
                            <LayoutTemplate size={15} />
                            <span>{editingPageId === product.id ? 'Abrindo...' : 'Editar Página (Page Builder)'}</span>
                          </button>

                          <a
                            className="product-dropdown-item"
                            href={`http://localhost:5173/${(product as any).store_meta?.slug || (product.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || product.slug || product.id}`}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => setOpenMenuId(null)}
                          >
                            <Eye size={15} />
                            <span>Ver na Loja Pública</span>
                          </a>

                          <button
                            type="button"
                            className="product-dropdown-item"
                            onClick={() => {
                              setOpenMenuId(null)
                              const targetSlug = (product as any).store_meta?.slug || (product.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || product.slug || product.id
                              navigator.clipboard?.writeText(`http://localhost:5173/${targetSlug}`)
                              alert('Link público do produto copiado!')
                            }}
                          >
                            <Share2 size={15} />
                            <span>Copiar Link / Compartilhar</span>
                          </button>

                          <button
                            type="button"
                            className="product-dropdown-item"
                            onClick={() => {
                              setOpenMenuId(null)
                              handleDuplicate(product)
                            }}
                          >
                            <Copy size={15} />
                            <span>Duplicar Produto</span>
                          </button>

                          <div className="product-dropdown-divider" />

                          <button
                            type="button"
                            className="product-dropdown-item delete"
                            onClick={() => {
                              setOpenMenuId(null)
                              requestDelete(product)
                            }}
                          >
                            <Trash2 size={15} />
                            <span>Excluir Produto</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* ── Limitador & Paginação no Final da Página (Padrão TEKNIX Oficial 1:1 com FLOW) ── */}
        {!loading && filteredProducts.length > 0 && (
          <div className="hub-table-footer">
            <div className="hub-footer-left">
              <span className="hub-footer-counter">
                Mostrando <strong className="hub-footer-strong">{startItem}</strong>–<strong className="hub-footer-strong">{endItem}</strong> de <strong className="hub-footer-strong">{filteredProducts.length}</strong> produtos
              </span>

              <div className="hub-footer-limiter">
                <span className="hub-limiter-label">Exibir</span>
                <select
                  value={currentPageSize}
                  onChange={(e) => {
                    setCurrentPageSize(Number(e.target.value))
                    setCurrentPage(1)
                  }}
                  className="hub-page-size-select"
                  aria-label="Itens por página"
                >
                  {[10, 25, 50, 100].map((opt) => (
                    <option key={opt} value={opt}>
                      {opt} por pág.
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="hub-pagination">
              <button
                type="button"
                className="hub-page-btn hub-page-btn-icon"
                onClick={() => setCurrentPage(1)}
                disabled={currentPage <= 1}
                title="Primeira página"
                aria-label="Primeira página"
              >
                <ChevronsLeft size={15} />
              </button>

              <button
                type="button"
                className="hub-page-btn hub-page-btn-text"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                title="Página anterior"
                aria-label="Página anterior"
              >
                <ChevronLeft size={15} />
                <span className="hub-page-btn-label">Anterior</span>
              </button>

              <div className="hub-page-numbers">
                {visiblePages.map((p, idx) => {
                  if (p === 'ellipsis') {
                    return (
                      <span key={`ell-${idx}`} className="hub-page-ellipsis">
                        …
                      </span>
                    )
                  }
                  const isCurrent = p === currentPage
                  return (
                    <button
                      key={p}
                      type="button"
                      className={`hub-page-btn${isCurrent ? ' active' : ''}`}
                      onClick={() => setCurrentPage(p)}
                      aria-label={`Página ${p}`}
                      aria-current={isCurrent ? 'page' : undefined}
                    >
                      {p}
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                className="hub-page-btn hub-page-btn-text"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                title="Próxima página"
                aria-label="Próxima página"
              >
                <span className="hub-page-btn-label">Próxima</span>
                <ChevronRight size={15} />
              </button>

              <button
                type="button"
                className="hub-page-btn hub-page-btn-icon"
                onClick={() => setCurrentPage(totalPages)}
                disabled={currentPage >= totalPages}
                title="Última página"
                aria-label="Última página"
              >
                <ChevronsRight size={15} />
              </button>
            </div>
          </div>
        )}

      </div>

      {/* Modal de Confirmação com EXCLUIR */}
      <DeleteConfirmationModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, ids: [], name: '' })}
        onConfirm={confirmDeleteProducts}
        itemName={deleteModal.name}
        description="Esta ação removerá permanentemente os produtos selecionados do catálogo e banco de dados."
        actionWord="EXCLUIR"
        actionTitle="Exclusão de Produtos"
        buttonText="Sim, Excluir"
      />
    </div>
  )
}
