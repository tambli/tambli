import { Editable, useWidgetEdit } from './page-widgets/PageWidgets'
import EditableFlow from './page-widgets/EditableFlow'
import { renderDynamicIcon } from './IconPickerModal'
import { useState, useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { useAuth } from '../hooks/useAuth'
import {
  CORE_CATEGORIES,
  CORE_SEGMENTS,
  fetchPublishedCategories,
  fetchPublishedSegments,
  fetchMegaMenuCatalog,
  type CentralCategoryWithSegment,
  type StoreSegment,
  type MegaMenuDepartmentData
} from '../services/categories'
import { getCustomerByUserId, type Customer } from '../services/customer'
import { getProducts } from '../services/products'
import CepDeliveryModal from './CepDeliveryModal'
import './CasasBahiaHeader.css'
import './StorefrontResponsive.css'

export const departmentsList = [
  { name: 'Móveis', path: '/produtos' },
  { name: 'Celulares e Smartphones', path: '/produtos' },
  { name: 'Eletrodomésticos', path: '/produtos' },
  { name: 'Eletroportáteis', path: '/produtos' },
  { name: 'TVs e Vídeos', path: '/produtos' },
  { name: 'Informática', path: '/produtos' },
  { name: 'Esporte & Lazer', path: '/produtos' },
  { name: 'Bebês', path: '/produtos' },
  { name: 'Games', path: '/produtos' },
  { name: 'Beleza & Saúde', path: '/produtos' },
  { name: 'Ferramentas Elétricas', path: '/categoria/ferramentas-eletricas' },
  { name: 'Construção e Obra', path: '/categoria/construcao-e-obra' }
]

export const servicesList = [
  { name: 'Todos os serviços', path: '/institucional' },
  { name: 'Garantia Estendida', path: '/institucional' },
  { name: 'Fique Seguro', path: '/institucional' },
  { name: 'Gift Card', path: '/institucional' },
  { name: 'Instalações', path: '/institucional' },
  { name: 'Consórcio', path: '/institucional' },
  { name: 'B2B - Soluções Corporativas', path: '/contato' },
  { name: 'Tambli Pay', path: '/institucional' },
  { name: 'Retira Rápido', path: '/institucional' }
]

export const supportList = [
  { name: 'Dúvidas e Atendimento', path: '/contato' },
  { name: 'Política e Privacidade', path: '/institucional' },
  { name: 'Contato', path: '/contato' }
]

function getCategoryIcon(idOrSlug: string, name?: string) {
  const key = `${idOrSlug} ${name || ''}`.toLowerCase()

  // Áudio / Microfones / Lapela / Amplificadores
  if (key.includes('microf') || key.includes('lapela') || key.includes('audio') || key.includes('som') || key.includes('amplific')) {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="23" />
        <line x1="8" y1="23" x2="16" y2="23" />
      </svg>
    )
  }

  // Notebooks / Laptops / Computadores
  if (key.includes('notebook') || key.includes('laptop') || key.includes('computador') || key.includes('pc')) {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
        <line x1="2" y1="20" x2="22" y2="20" />
      </svg>
    )
  }

  // Monitores / Telas
  if (key.includes('monitor') || key.includes('tela') || key.includes('display') || key.includes('tv')) {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
        <line x1="8" y1="21" x2="16" y2="21" />
        <line x1="12" y1="17" x2="12" y2="21" />
      </svg>
    )
  }

  // Teclados
  if (key.includes('teclado') || key.includes('keyboard')) {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="4" width="20" height="16" rx="2" ry="2" />
        <line x1="6" y1="8" x2="6.01" y2="8" />
        <line x1="10" y1="8" x2="10.01" y2="8" />
        <line x1="14" y1="8" x2="14.01" y2="8" />
        <line x1="18" y1="8" x2="18.01" y2="8" />
        <line x1="6" y1="12" x2="6.01" y2="12" />
        <line x1="18" y1="12" x2="18.01" y2="12" />
        <line x1="8" y1="16" x2="16" y2="16" />
      </svg>
    )
  }

  // Mouses
  if (key.includes('mouse')) {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="5" y="2" width="14" height="20" rx="7" />
        <line x1="12" y1="6" x2="12" y2="10" />
      </svg>
    )
  }

  // Informática / Tecnologia
  if (key.includes('informatica') || key.includes('tech') || key.includes('tecnologia')) {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <rect x="9" y="9" width="6" height="6" />
        <line x1="9" y1="1" x2="9" y2="4" />
        <line x1="15" y1="1" x2="15" y2="4" />
        <line x1="9" y1="20" x2="9" y2="23" />
        <line x1="15" y1="20" x2="15" y2="23" />
        <line x1="20" y1="9" x2="23" y2="9" />
        <line x1="20" y1="14" x2="23" y2="14" />
        <line x1="1" y1="9" x2="4" y2="9" />
        <line x1="1" y1="14" x2="4" y2="14" />
      </svg>
    )
  }

  // Ferramentas / Furadeiras / Parafusadeiras / Serras
  if (key.includes('ferramenta') || key.includes('furadeira') || key.includes('parafusadeira') || key.includes('serra') || key.includes('broca')) {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
      </svg>
    )
  }

  // Kits / Maletas / Jogos
  if (key.includes('kit') || key.includes('combo') || key.includes('jogo') || key.includes('peca')) {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
        <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
        <line x1="12" y1="22.08" x2="12" y2="12" />
      </svg>
    )
  }

  // Casa / Lar
  if (key.includes('casa') || key.includes('lar') || key.includes('decor')) {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    )
  }

  // Automotivo
  if (key.includes('auto') || key.includes('carro') || key.includes('veicul')) {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    )
  }

  // Padrão limpo de categoria
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
    </svg>
  )
}


function extractAccountData(user: any, customer?: Customer | null) {
  if (!user) {
    return { firstName: 'Cliente', fullName: 'Cliente', avatarUrl: '' }
  }

  const meta = user.user_metadata || {}
  const identityData = user.identities?.[0]?.identity_data || {}

  // 1. Extração do Nome Completo (Google OAuth, cadastro ou email)
  const rawFullName = 
    customer?.name ||
    meta.full_name ||
    meta.name ||
    identityData.full_name ||
    identityData.name ||
    (meta.given_name ? `${meta.given_name} ${meta.family_name || ''}`.trim() : '') ||
    (identityData.given_name ? `${identityData.given_name} ${identityData.family_name || ''}`.trim() : '') ||
    customer?.first_name ||
    meta.given_name ||
    meta.first_name ||
    user.email?.split('@')[0] ||
    'Cliente'

  // 2. Extração do Primeiro Nome para Saudação
  const rawFirstName =
    customer?.first_name ||
    meta.given_name ||
    meta.first_name ||
    identityData.given_name ||
    identityData.first_name ||
    rawFullName.trim().split(/\s+/)[0] ||
    'Cliente'

  // Limpa pontuação se veio de prefixo de e-mail (ex: "alison.thiago" -> "Alison")
  const cleanFirst = rawFirstName.split(/[._-]/)[0] || 'Cliente'
  const formattedFirst = cleanFirst.charAt(0).toUpperCase() + cleanFirst.slice(1).toLowerCase()

  // 3. Extração do Avatar Oficial (inclui picture do Google OAuth e avatar_url do Supabase)
  const avatarUrl =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    (typeof identityData.avatar_url === 'string' && identityData.avatar_url) ||
    (typeof identityData.picture === 'string' && identityData.picture) ||
    ''

  return {
    firstName: formattedFirst,
    fullName: rawFullName,
    avatarUrl
  }
}

export default function TambliHeader() {
  const navigate = useNavigate()
  const { totalItems } = useCart()
  const { user, signOut } = useAuth()
  const location = useLocation()
  const isHome = location.pathname === '/'

  const [dbCustomer, setDbCustomer] = useState<Customer | null>(null)

  useEffect(() => {
    if (!user?.id) {
      setDbCustomer(null)
      return
    }
    let active = true
    getCustomerByUserId(user.id)
      .then(cust => {
        if (active && cust) setDbCustomer(cust)
      })
      .catch(() => {})
    return () => { active = false }
  }, [user?.id])

  const account = extractAccountData(user, dbCustomer)

  const [searchTerm, setSearchTerm] = useState('')
  const [isSearchFocused, setIsSearchFocused] = useState(false)
  const isSearching = isSearchFocused || searchTerm.trim().length > 0
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isCepOpen, setIsCepOpen] = useState(false)
  const [isAccountOpen, setIsAccountOpen] = useState(false)
  const [isDepartmentsOpen, setIsDepartmentsOpen] = useState(false)
  const [cep, setCep] = useState(() => localStorage.getItem('tambli_user_cep') || localStorage.getItem('teknix_user_cep') || '')
  const [locationDetails, setLocationDetails] = useState<{city?: string; state?: string; neighborhood?: string; street?: string}>(() => {
    if (typeof window === 'undefined') return {}
    try {
      const loc = localStorage.getItem('tambli_user_location') || localStorage.getItem('teknix_user_location')
      return loc ? JSON.parse(loc) : {}
    } catch { return {} }
  })
  const [geoCity, setGeoCity] = useState<string>('')

  useEffect(() => {
    if (!cep && typeof window !== 'undefined') {
      let active = true
      fetch('https://get.geojs.io/v1/ip/geo.json')
        .then(res => res.json())
        .then(data => {
          if (active && data.city) {
            setGeoCity(data.city)
          }
        })
        .catch(() => {})
      return () => { active = false }
    }
  }, [cep])

  const [dbCategories, setDbCategories] = useState<CentralCategoryWithSegment[]>([])
  const [dbSegments, setDbSegments] = useState<StoreSegment[]>(CORE_SEGMENTS)
  const [megaDepartments, setMegaDepartments] = useState<MegaMenuDepartmentData[]>([])
  const [selectedMegaSegmentId, setSelectedMegaSegmentId] = useState<string>('all')
  const [megaSearchQuery, setMegaSearchQuery] = useState<string>('')
  const [activeDeptIndex, setActiveDeptIndex] = useState<number>(0)
  const [mobileOpenDeptIndex, setMobileOpenDeptIndex] = useState<number | null>(null)

  useEffect(() => {
    fetchMegaMenuCatalog().then(data => {
      if (data && data.length > 0) setMegaDepartments(data)
    })
    fetchPublishedCategories().then(cats => {
      if (cats && cats.length > 0) setDbCategories(cats)
    })
    fetchPublishedSegments().then(segs => {
      if (segs && segs.length > 0) setDbSegments(segs)
    })
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDepartmentsOpen(false)
        setIsCepOpen(false)
        setIsAccountOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const accountPopoverRef = useRef<HTMLDivElement>(null)
  const departmentsPopoverRef = useRef<HTMLDivElement>(null)

  // Personalização da Logo e do Cabeçalho
  const headerEdit = useWidgetEdit('chrome:header', 'chrome:header')
  const logoEdit = useWidgetEdit('chrome:header:logo', 'chrome:header:logo')
  const searchEdit = useWidgetEdit('chrome:header:search', 'chrome:header:search')
  const cepEdit = useWidgetEdit('chrome:header:cep', 'chrome:header:cep')
  const cepIconEdit = useWidgetEdit('chrome:header:cep-icon', 'chrome:header:cep-icon')
  const cartEdit = useWidgetEdit('chrome:header:cart', 'chrome:header:cart')
  const favoritesEdit = useWidgetEdit('chrome:header:favorites', 'chrome:header:favorites')
  const ordersEdit = useWidgetEdit('chrome:header:orders', 'chrome:header:orders')
  const accountEdit = useWidgetEdit('chrome:header:account', 'chrome:header:account')
  const departmentsEdit = useWidgetEdit('chrome:header:departments-nav', 'chrome:header:departments-nav')
  const customLogoUrl = logoEdit?.content?.image || logoEdit?.content?.src || (headerEdit?.schema as any)?.logo_url || (logoEdit?.schema as any)?.logo_url
  const customLogoHeight = Number((logoEdit?.schema as any)?.logo_height || (headerEdit?.schema as any)?.logo_height || 30)
  const customLogoWidth = (logoEdit?.schema as any)?.logo_width || (headerEdit?.schema as any)?.logo_width

  const storedPrefix = (cepEdit?.content?.text as string) || (cepEdit?.schema as any)?.label_prefix
  // Higieniza qualquer número de CEP ou dígito salvo acidentalmente no conteúdo do widget
  const sanitizedPrefix = (storedPrefix || '')
    .replace(/\d{5}-?\d{3}/g, '')
    .replace(/\d+/g, '')
    .replace(/:/g, '')
    .trim()
  const finalPrefix = sanitizedPrefix && !['Entrega', 'Receber em'].includes(sanitizedPrefix)
    ? sanitizedPrefix
    : 'Seu CEP'
  const cepLabel = `${finalPrefix}:`

  // Navegação horizontal / Departamentos
  const deptContent = (departmentsEdit?.content || {}) as Record<string, any>
  const deptSource = String(deptContent.source || 'categories')
  const deptMaxItems = Number(deptContent.max_items || 6)
  const deptOrderBy = String(deptContent.order_by || 'most_viewed')
  const showDeptBtn = deptContent.show_departments_btn !== false
  const deptBtnText = String(deptContent.departments_btn_text || 'Departamentos')
  const showFeaturedItem = deptContent.show_featured_item !== false
  const featuredText = String(deptContent.featured_item_text || 'Cupom')
  const featuredLink = String(deptContent.featured_item_link || '/produtos')
  const featuredStyle = String(deptContent.featured_item_style || 'badge')
  const rawBg = String(deptContent.featured_item_bg || '')
  const rawColor = String(deptContent.featured_item_color || '')
  const featuredBg = (!rawBg || rawBg === '#e6f9f0' || rawBg.toLowerCase() === 'rgb(230, 249, 240)') ? '#b5f500' : rawBg
  const featuredColor = (!rawColor || rawColor === '#059669' || rawColor.toLowerCase() === 'rgb(5, 150, 105)') ? '#102419' : rawColor

  const [activeProductDepts, setActiveProductDepts] = useState<Array<{ label: string; url: string }>>([])

  useEffect(() => {
    let mounted = true
    getProducts({ limit: 120 })
      .then((prods) => {
        if (!mounted || !Array.isArray(prods)) return
        const seen = new Map<string, string>()
        const parentPrefixes = new Set<string>()
        const rawCats: string[] = []
        for (const p of prods) {
          const rawCat = String((p as any).category_name || (p as any).category || '').trim()
          if (!rawCat) continue
          rawCats.push(rawCat)
          const parts = rawCat.split('>').map((s) => s.trim()).filter(Boolean)
          if (parts.length > 1) {
            parts.slice(0, -1).forEach((parent) => parentPrefixes.add(parent.toLowerCase()))
          }
        }
        for (const rawCat of rawCats) {
          const parts = rawCat.split('>').map((s) => s.trim()).filter(Boolean)
          const cleanLabel = parts[parts.length - 1] || rawCat
          const key = cleanLabel.toLowerCase()
          // Evita duplicar categoria-pai genérica (ex: "Ferramentas Elétricas") quando já existem subcategorias específicas dela
          if (parts.length === 1 && parentPrefixes.has(key)) continue
          if (!seen.has(key)) {
            seen.set(key, cleanLabel)
          }
        }
        const list = Array.from(seen.values()).map((label) => ({
          label,
          url: `/produtos?q=${encodeURIComponent(label.toLowerCase())}`
        }))
        setActiveProductDepts(list)
      })
      .catch(() => {})
    return () => { mounted = false }
  }, [])

  let baseDeptList = activeProductDepts

  if (deptSource === 'custom' && Array.isArray(deptContent.items) && deptContent.items.length > 0) {
    baseDeptList = deptContent.items
  } else if (deptSource === 'manual' && Array.isArray(deptContent.manual_categories) && deptContent.manual_categories.length > 0) {
    baseDeptList = deptContent.manual_categories.map((cName: string) => ({
      label: cName,
      url: `/produtos?q=${encodeURIComponent(cName.toLowerCase())}`
    }))
  } else if (deptOrderBy === 'name_asc') {
    baseDeptList = [...baseDeptList].sort((a, b) => a.label.localeCompare(b.label))
  } else if (deptOrderBy === 'name_desc') {
    baseDeptList = [...baseDeptList].sort((a, b) => b.label.localeCompare(a.label))
  }

  const visibleDeptItems = baseDeptList.slice(0, deptMaxItems)

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (accountPopoverRef.current && !accountPopoverRef.current.contains(e.target as Node)) {
        setIsAccountOpen(false)
      }
      if (departmentsPopoverRef.current && !departmentsPopoverRef.current.contains(e.target as Node)) {
        setIsDepartmentsOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false)
        setIsCepOpen(false)
        setIsAccountOpen(false)
        setIsDepartmentsOpen(false)
      }
    }
    const handleOpenCepModal = () => setIsCepOpen(true)
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('tambli:open-cep-modal', handleOpenCepModal)
    window.addEventListener('teknix:open-cep-modal', handleOpenCepModal)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('tambli:open-cep-modal', handleOpenCepModal)
      window.removeEventListener('teknix:open-cep-modal', handleOpenCepModal)
    }
  }, [])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = searchTerm.trim()
    if (trimmed) {
      try {
        localStorage.setItem('tambli_last_search', trimmed)
      } catch {}
      navigate(`/busca?q=${encodeURIComponent(trimmed)}`)
    }
  }

  const handleSelectCep = (newCep: string, details?: { city?: string; state?: string; street?: string; neighborhood?: string }) => {
    setCep(newCep)
    localStorage.setItem('tambli_user_cep', newCep)
    localStorage.setItem('teknix_user_cep', newCep)
    if (details) {
      setLocationDetails(details)
      localStorage.setItem('tambli_user_location', JSON.stringify(details))
      localStorage.setItem('teknix_user_location', JSON.stringify(details))
    }
    window.dispatchEvent(new CustomEvent('tambli:cep-changed', { detail: { cep: newCep, ...details } }))
    window.dispatchEvent(new CustomEvent('teknix:cep-changed', { detail: { cep: newCep, ...details } }))
  }

  const handleSignOut = async () => {
    await signOut()
    setIsAccountOpen(false)
    navigate('/')
  }

  if (headerEdit?.hidden) return null

  return (
    <>
      {/* ── LINHA NO TOPO EXTREMO (CASAS BAHIA) ── */}
      {!(headerEdit?.schema as any)?.hide_top_line && <div className={`dsvia-top-red-line ${isHome ? 'dsvia-top-line-home' : ''}`} />}

      {/* ── CABEÇALHO PRINCIPAL (FUNDO #f7f7f7) ── */}
      <Editable
        as="header"
        widgetType="header"
        widgetId="chrome:header"
        globalKey="chrome:header"
        label="Cabeçalho"
        editorKind="container"
        renderContent={false}
        className={`dsvia-header-root ${isHome ? 'dsvia-header-home' : 'dsvia-header-inner-page'}`}
        data-version="1.3.0"
        style={{
          background: (headerEdit?.schema as any)?.header_bg === 'transparent' ? 'transparent' : ((headerEdit?.schema as any)?.header_bg || undefined),
          backgroundColor: (headerEdit?.schema as any)?.header_bg === 'transparent' ? 'transparent' : ((headerEdit?.schema as any)?.header_bg || undefined),
          borderBottom: (headerEdit?.schema as any)?.header_border_color ? ((headerEdit?.schema as any)?.header_border_color === 'transparent' ? 'none' : `1px solid ${(headerEdit?.schema as any)?.header_border_color}`) : undefined,
          opacity: (headerEdit?.schema as any)?.header_opacity !== undefined && (headerEdit?.schema as any)?.header_opacity !== '' ? Number((headerEdit?.schema as any)?.header_opacity) : undefined
        }}
      >
        <div className="dsvia-header-inner ui container">
          <EditableFlow id="header-layout" label="Estrutura do cabeçalho" globalKey="layout:chrome:header" compact>
          {/* ── LINHA 1: LOGO + ACESSIBILIDADE + BUSCA + CEP + CONTA + FAVORITOS + CARRINHO ── */}
          <Editable as="div" widgetId="chrome:header:top-row" globalKey="chrome:header:top-row" label="Linha principal do cabeçalho" widgetType="container" editorKind="container" className="dsvia-row-top" renderContent={false}>
            <EditableFlow id="header-top-row" label="Blocos da linha principal" globalKey="layout:chrome:header:top-row" compact>
            {/* Bloco Marca + Acessibilidade */}
            <EditableFlow id="header-brand-block" globalKey="layout:chrome:header:brand-block" label="Bloco do logo" as="div" className="dsvia-brand-block" compact>
              {/* Botão Hamburguer Mobile */}
              <Editable as="button" widgetId="chrome:header:mobile-menu" globalKey="chrome:header:mobile-menu" label="Ícone do menu móvel" widgetType="icon" content={{ icon: 'menu', icon_size: 22 }} renderContent={false}
                type="button"
                className="dsvia-mobile-hamburger-btn"
                onClick={() => setIsMenuOpen(true)}
                aria-label="Abrir menu"
                title="Menu"
              >
                <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                  <path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z" />
                </svg>
              </Editable>

              {/* Logo da Loja (Personalizável via editor de imagem/URL) */}
              <Editable as={Link} widgetType="image" widgetId="chrome:header:logo" globalKey="chrome:header:logo" label="Logo do Cabeçalho" content={{ src: customLogoUrl || '', alt: 'Tambli' }} renderContent={false} to="/" className="dsvia-brand-logo" title="Tambli">
                <img src="/tambli-logo-marca.svg" alt="Tambli" style={{ height: customLogoHeight, width: customLogoWidth ? `${customLogoWidth}px` : "auto", objectFit: "contain" }} />
              </Editable>
            </EditableFlow>

            {/* Modal Completo de CEP / Endereço de Entrega */}
            <CepDeliveryModal
              isOpen={isCepOpen}
              onClose={() => setIsCepOpen(false)}
              currentCep={cep}
              onSelectCep={handleSelectCep}
            />

            {/* ── LOCATION PILL (IP/CEP) — Posicionado Atrás do Logo Tambli ── */}
            {(() => {
              const displayCity = locationDetails?.city
                ? `${locationDetails.city}${locationDetails.state ? `/${locationDetails.state}` : ''}`
                : geoCity
                ? (geoCity.includes('/') ? geoCity : `${geoCity}/SP`)
                : cep
                ? `CEP ${cep}`
                : 'Cotia/SP'

              return (
                <div className={`dsvia-location-wrapper ${isSearching ? 'is-searching' : ''}`}>
                  <div className="published-flow-node" data-canvas-node="header-top-row:chrome:header:location" draggable="false" style={{ display: 'contents' }}>
                    <button
                      aria-expanded={isCepOpen ? 'true' : 'false'}
                      aria-haspopup="dialog"
                      aria-label={`Região de ${displayCity}. Alterar o CEP`}
                      className={`dsvia-location-pill ${isSearching ? 'is-searching' : ''}`}
                      data-testid="header-location"
                      type="button"
                      onClick={() => setIsCepOpen(true)}
                      title={`Região de ${displayCity}. Alterar o CEP`}
                    >
                      <span className="dsvia-icon-place" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
                          <circle cx="12" cy="10" r="2.8" fill="currentColor" stroke="none" />
                        </svg>
                      </span>
                      <div className="dsvia-location-text-col">
                        <span className="dsvia-location-prefix">Região de</span>
                        <span className="dsvia-location-city">{displayCity}</span>
                      </div>
                      <span className="dsvia-icon-chevron" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </span>
                    </button>
                  </div>
                </div>
              )
            })()}

            {/* Barra de Busca Central */}
            <Editable as="div" widgetId="chrome:header:search-box" globalKey="chrome:header:search-box" label="Barra de busca" widgetType="container" editorKind="container" className="dsvia-search-box" renderContent={false} style={{ display: (headerEdit?.schema as any)?.hide_search ? 'none' : undefined }}>
              <form className="dsvia-search-form" role="search" onSubmit={handleSearchSubmit}>
                <Editable as="input" widgetId="chrome:header:search-input" globalKey="chrome:header:search-input" label="Campo de busca" widgetType="input" content={{ input_type: 'search', placeholder: 'O que você quer descobrir hoje?' }}
                  type="text"
                  name="search"
                  id="search-input"
                  className="dsvia-search-input"
                  placeholder="O que você quer descobrir hoje?"
                  autoComplete="off"
                  value={searchTerm}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchTerm(e.target.value)}
                  onFocus={() => setIsSearchFocused(true)}
                  onBlur={() => setIsSearchFocused(false)}
                  style={{
                    border: 'none',
                    outline: 'none',
                    background: 'transparent',
                    boxShadow: 'none',
                    WebkitAppearance: 'none',
                    appearance: 'none',
                    padding: '0 4px',
                    margin: 0,
                    width: '100%',
                    height: '100%'
                  }}
                />
                <Editable as="button" widgetId="chrome:header:search" globalKey="chrome:header:search" widgetType="button" label="Botão de busca" renderContent={false} type="submit" className="dsvia-search-btn" aria-label="Buscar">
                  {searchEdit?.content?.icon ? (
                    renderDynamicIcon(String(searchEdit.content.icon), Number(searchEdit.content.icon_size) || 18, String(searchEdit.content.icon_color || 'currentColor'))
                  ) : (
                    <svg viewBox="0 0 18 18" width="18" height="18" fill="currentColor">
                      <path d="M6.52 12.616c-1.708 0-3.154-.592-4.338-1.777S.404 8.208.404 6.5.997 3.346 2.181 2.162 4.812.385 6.52.385s3.154.592 4.338 1.777 1.777 2.631 1.777 4.338c0 .714-.12 1.396-.36 2.046a5.72 5.72 0 0 1-.96 1.696l5.754 5.754c.139.138.209.313.212.522s-.068.387-.212.532-.321.217-.527.217-.382-.072-.527-.217l-5.754-5.754c-.5.413-1.075.736-1.725.969s-1.322.35-2.017.35zm0-1.5c1.288 0 2.38-.447 3.274-1.341s1.341-1.986 1.341-3.274-.447-2.38-1.341-3.274S7.808 1.885 6.52 1.885s-2.38.447-3.274 1.341S1.904 5.212 1.904 6.5s.447 2.38 1.341 3.274 1.986 1.341 3.274 1.341z" />
                    </svg>
                  )}
                </Editable>

              </form>
            </Editable>

            {/* Ações da Direita: Acesse sua Conta, Pedidos, Favoritos, Carrinho */}
            <Editable as="div" widgetId="chrome:header:actions" globalKey="chrome:header:actions" label="Ícones e ações do cabeçalho" widgetType="container" editorKind="container" className="dsvia-actions-right" renderContent={false}>
              <EditableFlow id="header-actions" label="Ações do cabeçalho" globalKey="layout:chrome:header:actions" compact>

              {/* Cápsula Cinza: Acesse sua Conta */}
              <Editable as="div" widgetId="chrome:header:account-group" globalKey="chrome:header:account-group" label="Grupo da conta" widgetType="container" editorKind="container" className="dsvia-account-menu" ref={accountPopoverRef} renderContent={false} style={{ display: (headerEdit?.schema as any)?.hide_account ? 'none' : undefined }}>
                <Editable as={user ? 'button' : Link} widgetId="chrome:header:account" globalKey="chrome:header:account" widgetType="button" label="Acesso à conta" renderContent={false}
                  {...(user ? { type: 'button' } : { to: '/login' })}
                  className="dsvia-account-capsule"
                  onClick={(event: any) => {
                    const isMobile = typeof window !== 'undefined' && (window.innerWidth <= 1024 || window.matchMedia('(max-width: 1024px)').matches)
                    if (isMobile) {
                      setIsAccountOpen(false)
                      event.preventDefault()
                      navigate(user ? '/conta' : '/login')
                      return
                    }
                    if (user) {
                      event.preventDefault()
                      event.stopPropagation()
                      setIsAccountOpen(open => !open)
                    }
                  }}
                  aria-expanded={user ? isAccountOpen : undefined}
                >
                  {account.avatarUrl ? (
                    <span className="dsvia-account-avatar-frame" style={{ position: 'relative', overflow: 'visible' }}>
                      <img className="dsvia-account-avatar" src={account.avatarUrl} alt="Foto de perfil" referrerPolicy="no-referrer" />
                      {user && (user.email_confirmed_at || user.user_metadata?.email_verified) ? (
                        <span
                          title="Conta verificada"
                          style={{
                            position: 'absolute',
                            bottom: -3,
                            right: -3,
                            width: 16,
                            height: 16,
                            borderRadius: '999px',
                            background: '#ffffff',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 2,
                          }}
                        >
                          <svg width="15" height="15" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" aria-label="Conta verificada">
                            <path fill="#2F9BEF" d="M36 5 L29 16 L17 17 L16 29 L6 36 L11 47 L6 59 L16 66 L17 78 L29 79 L36 89 L47 84 L59 89 L66 79 L78 78 L79 66 L89 59 L84 48 L89 36 L79 29 L78 17 L66 16 L59 5 L48 11 Z" />
                            <path d="M31 48 L42 59 L64 37" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="square" strokeLinejoin="miter" />
                          </svg>
                        </span>
                      ) : (
                        <span className="dsvia-account-online-dot" aria-label="Online" title="Online" />
                      )}
                    </span>
                  ) : user ? (
                    <div className="dsvia-account-initials-badge" style={{ position: 'relative', overflow: 'visible' }}>
                      {account.firstName.charAt(0).toUpperCase()}
                      {(user.email_confirmed_at || user.user_metadata?.email_verified) && (
                        <span
                          title="Conta verificada"
                          style={{
                            position: 'absolute',
                            bottom: -3,
                            right: -3,
                            width: 16,
                            height: 16,
                            borderRadius: '999px',
                            background: '#ffffff',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 2,
                          }}
                        >
                          <svg width="15" height="15" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" aria-label="Conta verificada">
                            <path fill="#2F9BEF" d="M36 5 L29 16 L17 17 L16 29 L6 36 L11 47 L6 59 L16 66 L17 78 L29 79 L36 89 L47 84 L59 89 L66 79 L78 78 L79 66 L89 59 L84 48 L89 36 L79 29 L78 17 L66 16 L59 5 L48 11 Z" />
                            <path d="M31 48 L42 59 L64 37" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="square" strokeLinejoin="miter" />
                          </svg>
                        </span>
                      )}
                    </div>
                  ) : accountEdit?.content?.icon ? (
                    renderDynamicIcon(String(accountEdit.content.icon), Number(accountEdit.content.icon_size) || 18, String(accountEdit.content.icon_color || 'currentColor'))
                  ) : (
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="dsvia-account-icon">
                      <circle cx="12" cy="12" r="10" />
                      <circle cx="12" cy="10" r="3" />
                      <path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662" />
                    </svg>
                  )}
                  <div className="dsvia-account-user-text">
                    {user ? (
                      <>
                        <span className="dsvia-account-greeting">Olá, {account.firstName || 'Cliente'}</span>
                        <span className="dsvia-account-subtext">Minha Conta</span>
                      </>
                    ) : (
                      <>
                        <span className="dsvia-account-greeting">Boas vindas :)</span>
                        <span className="dsvia-account-subtext">Entre ou Cadastre-se</span>
                      </>
                    )}
                  </div>
                </Editable>

                {user && isAccountOpen && (
                  <div
                    className="dsvia-account-popover"
                    role="menu"
                    style={{
                      width: 312,
                      padding: 0,
                      borderRadius: 10,
                      background: '#ffffff',
                      border: '1px solid rgba(0, 0, 0, 0.08)',
                      boxShadow: '0 12px 36px rgba(0, 0, 0, 0.16)',
                      color: '#111827',
                      overflow: 'visible',
                      position: 'absolute',
                    }}
                  >
                    {/* Seta branca apontando para o botão no header */}
                    <span
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        top: -6,
                        right: 28,
                        width: 12,
                        height: 12,
                        background: '#ffffff',
                        transform: 'rotate(45deg)',
                        borderTop: '1px solid rgba(0, 0, 0, 0.08)',
                        borderLeft: '1px solid rgba(0, 0, 0, 0.08)',
                      }}
                    />

                    {/* 1. Cabeçalho de Identidade */}
                    <Link
                      to="/conta"
                      role="menuitem"
                      onClick={() => setIsAccountOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '16px 20px',
                        borderBottom: '1px solid #eeeeee',
                        textDecoration: 'none',
                        color: '#111827',
                        borderRadius: '10px 10px 0 0',
                      }}
                    >
                      <span
                        style={{
                          position: 'relative',
                          width: 44,
                          height: 44,
                          borderRadius: '999px',
                          background: '#1D5EFF',
                          color: '#ffffff',
                          fontSize: 16,
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {(account.fullName || user.email || 'T').slice(0, 2).toUpperCase()}
                        <span
                          style={{
                            position: 'absolute',
                            bottom: -4,
                            left: '50%',
                            transform: 'translateX(-50%)',
                            fontSize: 8,
                            fontWeight: 800,
                            letterSpacing: '0.03em',
                            background: '#B5F500',
                            color: '#0f172a',
                            padding: '1px 5px',
                            borderRadius: 999,
                            lineHeight: 1.2,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          TAMBLI
                        </span>
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: 15, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {account.fullName}
                        </div>
                        <div style={{ fontSize: 12, color: '#6b7280', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 2 }}>
                          {user.email}
                        </div>
                      </div>
                      <span style={{ color: '#6b7280', fontSize: 16 }}>⌄</span>
                    </Link>

                    {/* 2. Pílulas de Ecossistema (Tambli+ e Tambli Play) */}
                    <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10, borderBottom: '1px solid #eeeeee' }}>
                      <Link
                        to="/conta"
                        role="menuitem"
                        onClick={() => setIsAccountOpen(false)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '10px 14px',
                          borderRadius: 999,
                          background: 'linear-gradient(90deg, #1D5EFF 0%, #1444cc 100%)',
                          color: '#ffffff',
                          textDecoration: 'none',
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        <span>
                          <strong style={{ fontWeight: 800, marginRight: 6 }}>tambli+</strong>
                          Frete grátis e benefícios
                        </span>
                        <span style={{ fontSize: 15, lineHeight: 1 }}>›</span>
                      </Link>
                      <Link
                        to="/pedidos"
                        role="menuitem"
                        onClick={() => setIsAccountOpen(false)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '10px 14px',
                          borderRadius: 999,
                          background: '#f5f5f7',
                          color: '#111827',
                          textDecoration: 'none',
                          fontSize: 13,
                          fontWeight: 600,
                        }}
                      >
                        <span>Tambli Play</span>
                        <span style={{ color: '#6b7280', fontSize: 14 }}>⌄</span>
                      </Link>
                    </div>

                    {/* 3. Grupo: Compras & Atividade */}
                    <div style={{ padding: '8px 0', borderBottom: '1px solid #eeeeee' }}>
                      <Link to="/pedidos" role="menuitem" onClick={() => setIsAccountOpen(false)} style={{ display: 'block', padding: '10px 20px', fontSize: 14, fontWeight: 400, color: '#111827', textDecoration: 'none' }}>
                        Compras
                      </Link>
                      <Link to="/itens-salvos" role="menuitem" onClick={() => setIsAccountOpen(false)} style={{ display: 'block', padding: '10px 20px', fontSize: 14, fontWeight: 400, color: '#111827', textDecoration: 'none' }}>
                        Favoritos
                      </Link>
                      <Link to="/conta/downloads" role="menuitem" onClick={() => setIsAccountOpen(false)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 20px', fontSize: 14, fontWeight: 400, color: '#111827', textDecoration: 'none' }}>
                        <span>Downloads e digitais</span>
                        <span style={{ fontSize: 10, fontWeight: 700, color: '#ffffff', background: '#00a650', padding: '2px 8px', borderRadius: 999 }}>IMEDIATO</span>
                      </Link>
                    </div>

                    {/* 4. Grupo: Conta & Segurança */}
                    <div style={{ padding: '8px 0', borderBottom: '1px solid #eeeeee' }}>
                      <Link to="/conta/dados-cadastrais" role="menuitem" onClick={() => setIsAccountOpen(false)} style={{ display: 'block', padding: '10px 20px', fontSize: 14, fontWeight: 400, color: '#111827', textDecoration: 'none' }}>
                        Dados cadastrais
                      </Link>
                      <Link to="/conta/enderecos" role="menuitem" onClick={() => setIsAccountOpen(false)} style={{ display: 'block', padding: '10px 20px', fontSize: 14, fontWeight: 400, color: '#111827', textDecoration: 'none' }}>
                        Endereços
                      </Link>
                      <Link to="/conta/seguranca" role="menuitem" onClick={() => setIsAccountOpen(false)} style={{ display: 'block', padding: '10px 20px', fontSize: 14, fontWeight: 400, color: '#111827', textDecoration: 'none' }}>
                        Segurança
                      </Link>
                    </div>

                    {/* 5. Atalhos Administrativos (Exclusivo para conta MASTER: HUB + FLOW) */}
                    {(
                      user?.app_metadata?.is_master === true ||
                      String(user?.app_metadata?.role || '').toUpperCase() === 'MASTER' ||
                      user?.user_metadata?.is_master === true ||
                      String(user?.user_metadata?.role || '').toUpperCase() === 'MASTER' ||
                      (user?.email || '').toLowerCase() === 'alisonsilvathiago@gmail.com'
                    ) && (
                      <div style={{ padding: '8px 0', borderBottom: '1px solid #eeeeee' }}>
                        <a
                          href={window.location.hostname === 'localhost' ? 'http://localhost:5174' : 'https://hub.teknixbrasil.com.br'}
                          target="_blank"
                          rel="noreferrer"
                          role="menuitem"
                          onClick={() => setIsAccountOpen(false)}
                          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 20px', fontSize: 14, fontWeight: 400, color: '#111827', textDecoration: 'none' }}
                        >
                          <span>Ir para o Tambli HUB</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: '#ffffff', background: '#1D5EFF', padding: '2px 8px', borderRadius: 999 }}>HUB</span>
                        </a>
                        <a
                          href={window.location.hostname === 'localhost' ? 'http://localhost:3000' : 'https://flow.teknixbrasil.com.br'}
                          target="_blank"
                          rel="noreferrer"
                          role="menuitem"
                          onClick={() => setIsAccountOpen(false)}
                          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 20px', fontSize: 14, fontWeight: 400, color: '#111827', textDecoration: 'none' }}
                        >
                          <span>Ir para o Tambli FLOW</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: '#0f172a', background: '#B5F500', padding: '2px 8px', borderRadius: 999 }}>FLOW</span>
                        </a>
                      </div>
                    )}

                    {/* 6. Rodapé: Sair */}
                    <div style={{ padding: '8px 0' }}>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleSignOut}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '10px 20px',
                          fontSize: 14,
                          fontWeight: 400,
                          color: '#111827',
                          background: 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        Sair
                      </button>
                    </div>
                  </div>
                )}

              </Editable>

              {/* Ícone de Rastreamento / Meus Pedidos */}
              {user && (
                <Editable as={Link} widgetId="chrome:header:orders" globalKey="chrome:header:orders" widgetType="icon" label="Ícone de pedidos" content={{ icon: 'package', icon_size: 20 }} renderContent={false} to="/pedidos" className="dsvia-icon-action" title="Meus Pedidos">
                  {ordersEdit?.content?.icon ? (
                    renderDynamicIcon(String(ordersEdit.content.icon), Number(ordersEdit.content.icon_size) || 20, String(ordersEdit.content.icon_color || 'currentColor'))
                  ) : (
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                      <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                      <line x1="12" y1="22.08" x2="12" y2="12" />
                    </svg>
                  )}
                </Editable>
              )}

              {/* Ícone de Favoritos */}
              <Editable as={Link} widgetId="chrome:header:favorites" globalKey="chrome:header:favorites" widgetType="button" label="Ícone de favoritos" renderContent={false} to="/itens-salvos" className="dsvia-icon-action" title="Meus Favoritos" style={{ display: (headerEdit?.schema as any)?.hide_favorites ? 'none' : undefined }}>
                {favoritesEdit?.content?.icon ? (
                  renderDynamicIcon(String(favoritesEdit.content.icon), Number(favoritesEdit.content.icon_size) || 22, String(favoritesEdit.content.icon_color || 'currentColor'))
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-heart" aria-hidden="true">
                    <path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5" />
                  </svg>
                )}
              </Editable>

              {/* Ícone de Carrinho */}
              <Editable as={Link} widgetId="chrome:header:cart" globalKey="chrome:header:cart" widgetType="button" label="Ícone do carrinho" renderContent={false} to="/sacola" className="dsvia-icon-action" title="Meu Carrinho" style={{ display: (headerEdit?.schema as any)?.hide_cart ? 'none' : undefined }}>
                {cartEdit?.content?.icon ? (
                  renderDynamicIcon(String(cartEdit.content.icon), Number(cartEdit.content.icon_size) || 22, String(cartEdit.content.icon_color || 'currentColor'))
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-shopping-bag" aria-hidden="true">
                    <path d="M16 10a4 4 0 0 1-8 0" />
                    <path d="M3.103 6.034h17.794" />
                    <path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z" />
                  </svg>
                )}
                {totalItems > 0 && (
                  <span className="dsvia-cart-count-badge">{totalItems}</span>
                )}
              </Editable>
              </EditableFlow>
            </Editable>
            </EditableFlow>
          </Editable>

          {/* ── LINHA 2: ≡ DEPARTAMENTOS + CATEGORIAS + CUPOM + SERVIÇOS ── */}
          <Editable as="div" widgetId="chrome:header:bottom-row" globalKey="chrome:header:bottom-row" label="Linha de navegação" widgetType="container" editorKind="container" className="dsvia-row-bottom" renderContent={false}>
            <EditableFlow id="header-navigation" label="Navegação do cabeçalho" globalKey="layout:chrome:header:navigation" compact>
            {/* Grupo Esquerdo: Menu e Categorias Principais */}
            <Editable
              as="nav"
              widgetId="chrome:header:departments-nav"
              globalKey="chrome:header:departments-nav"
              label="Menu Horizontal da Loja"
              widgetType="horizontal-menu"
              editorKind="widget"
              className="dsvia-nav-left"
              aria-label="Menu Horizontal da Loja"
              renderContent={false}
            >
              {showDeptBtn && (() => {
                const allCats = dbCategories.length > 0 ? dbCategories : (CORE_CATEGORIES as any as CentralCategoryWithSegment[])
                const allSegments = dbSegments.length > 0 ? dbSegments : CORE_SEGMENTS

                const filteredCategories = allCats.filter(cat => {
                  if (!megaSearchQuery.trim()) return true
                  const q = megaSearchQuery.toLowerCase().trim()
                  return cat.name.toLowerCase().includes(q) || cat.slug.toLowerCase().includes(q)
                })

                const displayedCategories = filteredCategories.filter(cat => {
                  if (selectedMegaSegmentId === 'all') return true
                  return cat.segment_id === selectedMegaSegmentId
                })

                const activeSegment = allSegments.find(s => s.id === selectedMegaSegmentId)
                const activeSegmentName = selectedMegaSegmentId === 'all' ? 'Todos os Departamentos' : (activeSegment?.name || 'Departamento')

                const getCategoryThumbnail = (cat: { slug: string, image_url?: string }) => {
                  if (cat.image_url) return cat.image_url
                  switch (cat.slug) {
                    case 'furadeiras':
                    case 'parafusadeiras':
                      return '/images/referencias/parafusadeira.webp'
                    case 'serras':
                      return '/images/referencias/lixadeira.webp'
                    case 'ferramentas-manuais':
                      return '/images/referencias/morsa-de-bancada.webp'
                    case 'kits':
                      return '/images/referencias/macaco-hidraulico.webp'
                    case 'microfones-e-amplificadores':
                      return '/images/referencias/microfones.png'
                    case 'lavadoras':
                    case 'lavadoras-de-alta-pressao':
                      return '/images/referencias/pistola-de-lavagem.webp'
                    case 'pintura':
                    case 'pistolas-de-pintura':
                      return '/images/referencias/pistola-de-pintura.webp'
                    default:
                      return null
                  }
                }

                return (
                  <div className="dsvia-departments-menu" ref={departmentsPopoverRef}>
                    <button
                      type="button"
                      className={`dsvia-dept-trigger ${isDepartmentsOpen ? 'is-active' : ''}`}
                      aria-label="Abrir todos os departamentos"
                      aria-expanded={isDepartmentsOpen}
                      aria-haspopup="menu"
                      onClick={() => {
                        setIsDepartmentsOpen(open => !open)
                        if (!isDepartmentsOpen) setMegaSearchQuery('')
                      }}
                    >
                      <svg viewBox="0 0 18 12" width="16" height="12" fill="currentColor">
                        <path d="M1.25 11.635c-.212 0-.391-.072-.534-.216S.5 11.097.5 10.884s.072-.391.216-.534.322-.215.534-.215h15.5c.212 0 .391.072.534.216s.216.322.216.535-.072.391-.216.534-.322.215-.534.215H1.25zm0-4.885c-.212 0-.391-.072-.534-.216S.5 6.212.5 6s.072-.391.216-.534.322-.215.534-.215h15.5c.212 0 .391.072.534.216s.216.322.216.535-.072.391-.216.534-.322.215-.534.215H1.25zm0-4.885c-.212 0-.391-.072-.534-.216S.5 1.328.5 1.115.572.724.716.581s.322-.215.534-.215h15.5c.212 0 .391.072.534.216s.216.322.216.535-.072.391-.216.534-.322.215-.534.215H1.25z" />
                      </svg>
                      <span>{deptBtnText}</span>
                      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" className={`dsvia-dept-chevron ${isDepartmentsOpen ? 'open' : ''}`}>
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>

                    {isDepartmentsOpen && (() => {
                      const departmentsList = megaDepartments.length > 0
                        ? megaDepartments
                        : (dbSegments && dbSegments.length > 0)
                          ? dbSegments.map(seg => ({
                              id: seg.id,
                              title: seg.name,
                              slug: seg.slug,
                              categories: dbCategories.filter(c => c.segment_id === seg.id).map(c => ({ title: c.name, slug: c.slug })),
                              models: [],
                              usageLines: [
                                { title: 'Ver Produtos', slug: seg.slug }
                              ]
                            }))
                          : []

                      const currentDept = departmentsList[activeDeptIndex] || departmentsList[0] || {
                        id: 'ferramentas-eletricas',
                        title: 'Ferramentas Elétricas',
                        slug: 'ferramentas-eletricas',
                        categories: [],
                        models: [],
                        usageLines: []
                      }

                      return (
                        <>
                          <div className="fixedMenu-backdrop" onClick={() => setIsDepartmentsOpen(false)} />
                          <div className="fixedMenu active" role="dialog" aria-label="Todas as categorias">
                            <div className="fixedMenu-card">
                            {/* Coluna 1: Departamentos Principais */}
                            <div className="fixedMenu-left-col">
                              <ul className="fixedMenu-dept-list">
                                {departmentsList.map((dept, idx) => {
                                  const isDeptActive = activeDeptIndex === idx
                                  return (
                                    <li
                                      key={dept.slug}
                                      className={`fixedMenu-dept-item ${isDeptActive ? 'active' : ''}`}
                                      onMouseEnter={() => setActiveDeptIndex(idx)}
                                    >
                                      <Link
                                        to={`/categoria/${dept.slug}`}
                                        className="fixedMenu-dept-link"
                                        onClick={() => setIsDepartmentsOpen(false)}
                                      >
                                        <span>{dept.title}</span>
                                        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" className="fixedMenu-chevron">
                                          <path d="m9 18 6-6-6-6" />
                                        </svg>
                                      </Link>
                                    </li>
                                  )
                                })}
                              </ul>
                            </div>

                            {/* Colunas Centrais: 3 colunas de links (Categorias, Modelos, Linha/Uso) */}
                            <div className="fixedMenu-middle-cols">
                              {/* Coluna 1: Categorias */}
                              <div className="fixedMenu-col">
                                <span className="fixedMenu-col-title">Categorias</span>
                                <ul className="fixedMenu-link-list">
                                  {currentDept.categories.map(cat => (
                                    <li key={cat.slug}>
                                      <Link
                                        to={cat.slug.startsWith('/') ? cat.slug : `/categoria/${cat.slug}`}
                                        className="fixedMenu-sub-link"
                                        onClick={() => setIsDepartmentsOpen(false)}
                                      >
                                        {cat.title}
                                      </Link>
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              {/* Coluna 2: Modelos & Tipos */}
                              <div className="fixedMenu-col">
                                <span className="fixedMenu-col-title">Modelos & Tipos</span>
                                <ul className="fixedMenu-link-list">
                                  {currentDept.models.length > 0 ? (
                                    currentDept.models.map(mod => (
                                      <li key={mod.slug}>
                                        <Link
                                          to={mod.slug.startsWith('/') ? mod.slug : (mod.slug.includes('?') ? `/categoria/${mod.slug}` : `/categoria/${mod.slug}`)}
                                          className="fixedMenu-sub-link"
                                          onClick={() => setIsDepartmentsOpen(false)}
                                        >
                                          {mod.title}
                                        </Link>
                                      </li>
                                    ))
                                  ) : (
                                    <>
                                      <li>
                                        <Link to={`/categoria/${currentDept.slug}?tipo=bateria`} className="fixedMenu-sub-link" onClick={() => setIsDepartmentsOpen(false)}>
                                          Linha a Bateria 20V
                                        </Link>
                                      </li>
                                      <li>
                                        <Link to={`/categoria/${currentDept.slug}?tipo=eletrico`} className="fixedMenu-sub-link" onClick={() => setIsDepartmentsOpen(false)}>
                                          Linha Elétrica 220V
                                        </Link>
                                      </li>
                                      <li>
                                        <Link to={`/categoria/${currentDept.slug}?tipo=kits`} className="fixedMenu-sub-link" onClick={() => setIsDepartmentsOpen(false)}>
                                          Kits com Maleta
                                        </Link>
                                      </li>
                                    </>
                                  )}
                                </ul>
                              </div>

                              {/* Coluna 3: Linha & Uso */}
                              <div className="fixedMenu-col">
                                <span className="fixedMenu-col-title">Linha & Uso</span>
                                <ul className="fixedMenu-link-list">
                                  {currentDept.usageLines.map(line => (
                                    <li key={line.slug}>
                                      <Link
                                        to={line.slug.startsWith('/') ? line.slug : `/${line.slug}`}
                                        className="fixedMenu-sub-link"
                                        onClick={() => setIsDepartmentsOpen(false)}
                                      >
                                        {line.title}
                                      </Link>
                                    </li>
                                  ))}
                                  <li>
                                    <Link to={`/categoria/${currentDept.slug}`} className="fixedMenu-sub-link fixedMenu-see-all" onClick={() => setIsDepartmentsOpen(false)}>
                                      Ver todos os produtos →
                                    </Link>
                                  </li>
                                </ul>
                              </div>
                            </div>

                          </div>
                        </div>
                      </>
                    )
                  })()}
                  </div>
                )
              })()}

              {visibleDeptItems.map((item, idx) => (
                <Link key={idx} to={item.url} className="dsvia-nav-link">{item.label}</Link>
              ))}

              {showFeaturedItem && (
                <Link
                  to={featuredLink}
                  className="dsvia-coupon-badge"
                  style={{
                    backgroundColor: featuredBg,
                    color: featuredColor,
                    borderRadius: featuredStyle === 'badge' ? '980px' : '6px',
                    fontWeight: 700
                  }}
                >
                  {featuredText}
                </Link>
              )}
            </Editable>

            {/* Grupo Direito: Serviços Institucionais */}
            <Editable as="nav" widgetId="chrome:header:services-nav" globalKey="chrome:header:services-nav" label="Menu de serviços" widgetType="container" editorKind="container" className="dsvia-nav-right" aria-label="Serviços Rápidos" renderContent={false} />
            </EditableFlow>
          </Editable>
          </EditableFlow>
        </div>
        {!isHome && (
          <>
            <style>{`
              @keyframes tambliHeaderLineFlow {
                0% { background-position: 200% 0; }
                100% { background-position: 0% 0; }
              }
            `}</style>
            <div
              className="dsvia-bottom-green-line"
              aria-hidden="true"
              style={{
                height: '5px',
                width: '100%',
                background: 'linear-gradient(90deg, #2454e8 0%, #3479ff 18%, #ffffff 34%, #b8f66a 50%, #cefb33 66%, #ffffff 82%, #2454e8 100%)',
                backgroundSize: '200% 100%',
                animation: 'tambliHeaderLineFlow 6s linear infinite',
              }}
            />
          </>
        )}
      </Editable>

      {/* ── DRAWER MENU LATERAL ── */}
      {isMenuOpen && (
        <>
          <div className="dsvia-drawer-overlay" onClick={() => setIsMenuOpen(false)} />
          <aside
            className="dsvia-drawer-panel"
            aria-label="Menu principal"
            aria-modal="true"
            role="dialog"
          >
            {/* Banner moderno de conta Tambli */}
            <div className="tkn-menu-hero-card">
              <div className="tkn-menu-hero-left" role="button" tabIndex={0} onClick={() => { setIsMenuOpen(false); navigate(user ? '/conta' : '/login') }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { setIsMenuOpen(false); navigate(user ? '/conta' : '/login') } }}>
                <div className="tkn-menu-hero-avatar" style={{ position: 'relative', overflow: 'visible' }}>
                  {account.avatarUrl ? (
                    <img src={account.avatarUrl} alt="Foto de perfil" referrerPolicy="no-referrer" style={{ borderRadius: '999px' }} />
                  ) : user ? (
                    <span>{account.firstName.charAt(0).toUpperCase()}</span>
                  ) : (
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                  )}
                  {user && (user.email_confirmed_at || user.user_metadata?.email_verified) && (
                    <span
                      title="Conta verificada"
                      style={{
                        position: 'absolute',
                        bottom: -3,
                        right: -3,
                        width: 24,
                        height: 24,
                        borderRadius: '999px',
                        background: '#ffffff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <svg width="22" height="22" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" aria-label="Conta verificada">
                        <path fill="#2F9BEF" d="M36 5 L29 16 L17 17 L16 29 L6 36 L11 47 L6 59 L16 66 L17 78 L29 79 L36 89 L47 84 L59 89 L66 79 L78 78 L79 66 L89 59 L84 48 L89 36 L79 29 L78 17 L66 16 L59 5 L48 11 Z" />
                        <path d="M31 48 L42 59 L64 37" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="square" strokeLinejoin="miter" />
                      </svg>
                    </span>
                  )}
                </div>
                <div className="tkn-menu-hero-copy">
                  <strong>{user ? `Olá, ${account.firstName}` : 'Olá'}</strong>
                  <span>{user ? 'Gerencie pedidos e favoritos' : 'Acesse sua conta Tambli'}</span>
                </div>
              </div>
              <Link to={user ? '/conta' : '/login'} className="tkn-menu-hero-cta" onClick={() => setIsMenuOpen(false)}>
                {user ? 'Conta →' : 'Entrar →'}
              </Link>
            </div>

            {/* Corpo enxuto e visual */}
            <div className="tkn-drawer-scroll-body tkn-menu-v2-body">
              {/* 4 Atalhos com ícones */}
              <div className="tkn-menu-shortcuts-4">
                <Link to="/pedidos" className="tkn-menu-shortcut-tile" onClick={() => setIsMenuOpen(false)}>
                  <span className="tkn-menu-tile-icon is-blue">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                      <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                      <line x1="12" y1="22.08" x2="12" y2="12" />
                    </svg>
                  </span>
                  <span>Meus pedidos</span>
                </Link>
                <Link to="/itens-salvos" className="tkn-menu-shortcut-tile" onClick={() => setIsMenuOpen(false)}>
                  <span className="tkn-menu-tile-icon is-rose">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                    </svg>
                  </span>
                  <span>Favoritos</span>
                </Link>
                <Link to="/sacola" className="tkn-menu-shortcut-tile" onClick={() => setIsMenuOpen(false)}>
                  <span className="tkn-menu-tile-icon is-indigo">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                      <line x1="3" y1="6" x2="21" y2="6" />
                      <path d="M16 10a4 4 0 0 1-8 0" />
                    </svg>
                  </span>
                  <span>Sacola</span>
                </Link>
                <Link to="/ajuda" className="tkn-menu-shortcut-tile" onClick={() => setIsMenuOpen(false)}>
                  <span className="tkn-menu-tile-icon is-green">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                      <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
                    </svg>
                  </span>
                  <span>Ajuda</span>
                </Link>
              </div>

              {/* Departamentos em Cards 2x2 (sincronizado 1:1 com categorias ativas que têm produtos) */}
              {visibleDeptItems.length > 0 && (
                <div className="tkn-menu-depts-block">
                  <h3 className="tkn-menu-depts-heading">Departamentos</h3>
                  <div className="tkn-menu-depts-grid">
                    {visibleDeptItems.slice(0, 4).map((dept) => (
                      <Link
                        key={dept.label}
                        to={dept.url}
                        className="tkn-menu-dept-card"
                        onClick={() => setIsMenuOpen(false)}
                      >
                        <div className="tkn-menu-dept-info">
                          <strong>{dept.label}</strong>
                          <span>Ver produtos</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Botão principal full-width */}
              <Link to="/produtos" className="tkn-menu-catalog-cta" onClick={() => setIsMenuOpen(false)}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="3" width="7" height="7" rx="1.5" />
                    <rect x="14" y="3" width="7" height="7" rx="1.5" />
                    <rect x="14" y="14" width="7" height="7" rx="1.5" />
                    <rect x="3" y="14" width="7" height="7" rx="1.5" />
                  </svg>
                  <span>Ver todo o catálogo</span>
                </span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>

            {/* Rodapé Resumido e Direto */}
            {user && (
              <div className="tkn-drawer-footer" data-testid="header-sidebar-footer">
                <button
                  type="button"
                  className="tkn-drawer-btn-primary"
                  style={{ background: '#ffffff', color: '#111827', border: '1px solid #e5e7eb', boxShadow: 'none' }}
                  onClick={async () => { await signOut(); setIsMenuOpen(false); navigate('/') }}
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <path d="m16 17 5-5-5-5" />
                    <path d="M21 12H9" />
                  </svg>
                  <span>Sair</span>
                </button>
              </div>
            )}
          </aside>
        </>
      )}
    </>
  )
}

TambliHeader.editorLabel = "Cabeçalho"
export { TambliHeader, TambliHeader as TeknixHeader }
