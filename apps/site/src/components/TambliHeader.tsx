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

  let baseDeptList = [
    { label: 'Telefonia', url: '/produtos?q=telefonia' },
    { label: 'Eletrodomésticos', url: '/produtos?q=eletrodomesticos' },
    { label: 'Tvs e Vídeo', url: '/produtos?q=tv' },
    { label: 'Móveis', url: '/produtos?q=moveis' },
    { label: 'Eletroportáteis', url: '/produtos?q=eletroportateis' },
    { label: 'Informática', url: '/produtos?q=informatica' },
    { label: 'Ferramentas', url: '/produtos?q=ferramentas' }
  ]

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
    if (searchTerm.trim()) {
      navigate(`/busca?q=${encodeURIComponent(searchTerm.trim())}`)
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
                <Editable as={Link} widgetId="chrome:header:account" globalKey="chrome:header:account" widgetType="button" label="Acesso à conta" renderContent={false}
                  to={user ? '/conta' : '/login'}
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
                      setIsAccountOpen(open => !open)
                    }
                  }}
                  aria-expanded={user ? isAccountOpen : undefined}
                >
                  {account.avatarUrl ? (
                    <span className="dsvia-account-avatar-frame">
                      <img className="dsvia-account-avatar" src={account.avatarUrl} alt="Foto de perfil" referrerPolicy="no-referrer" />
                      <span className="dsvia-account-online-dot" aria-label="Online" title="Online" />
                    </span>
                  ) : user ? (
                    <div className="dsvia-account-initials-badge">
                      {account.firstName.charAt(0).toUpperCase()}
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
                  <div className="dsvia-account-popover" role="menu">
                    <div style={{ padding: '8px 12px 10px', borderBottom: '1px solid #f0f0f0', marginBottom: '6px' }}>
                      <div style={{ fontWeight: 600, fontSize: '13px', color: '#1d1d1f', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {account.fullName}
                      </div>
                      <div style={{ fontSize: '11px', color: '#86868b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {user.email}
                      </div>
                    </div>
                    <Link to="/conta" role="menuitem" onClick={() => setIsAccountOpen(false)}>Minha conta</Link>
                    <Link to="/pedidos" role="menuitem" onClick={() => setIsAccountOpen(false)}>Meus pedidos</Link>
                    <Link to="/conta/dados-cadastrais" role="menuitem" onClick={() => setIsAccountOpen(false)}>Dados cadastrais</Link>
                    <button type="button" role="menuitem" onClick={handleSignOut}>Sair da conta</button>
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
        {!isHome && <div className="dsvia-bottom-green-line" aria-hidden="true" />}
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
            {/* Topo: Título + Botão Fechar */}
            <div className="tkn-drawer-top">
              <div className="tkn-drawer-title-wrap">
                <Link to="/" className="tkn-drawer-logo" onClick={() => setIsMenuOpen(false)} aria-label="Página inicial Tambli">
                  <img src="/tambli-logo-marca.svg" alt="Tambli" style={{ height: 22, objectFit: 'contain' }} />
                </Link>
              </div>
              <button
                type="button"
                className="tkn-drawer-close-btn"
                onClick={() => setIsMenuOpen(false)}
                aria-label="Fechar o menu lateral"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {/* Banner rápido de usuário / Login */}
            <div className="tkn-drawer-user-strip">
              <div className="tkn-drawer-user-meta tkn-drawer-user-meta-clickable" role="button" tabIndex={0} onClick={() => navigate(user ? '/conta' : '/login')} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') navigate(user ? '/conta' : '/login') }}>
                {account.avatarUrl ? <img className="tkn-drawer-user-avatar" src={account.avatarUrl} alt="Foto de perfil" referrerPolicy="no-referrer" /> : user ? <span className="tkn-drawer-user-initials">{account.firstName.charAt(0).toUpperCase()}</span> : <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>}
                <span>{user ? account.fullName : 'Sua conta'}</span>
              </div>
              <Link
                to={user ? '/conta' : '/login'}
                className="tkn-drawer-user-action"
                onClick={() => setIsMenuOpen(false)}
              >
                {user ? 'Acessar conta →' : 'Entrar →'}
              </Link>
            </div>

            {/* Conteúdo rolável dinâmico com dados reais do HUB / Supabase */}
            <div className="tkn-drawer-scroll-body">
              {/* Seção 1: Departamentos Oficiais (Segmentos cadastrados no HUB) */}
              {dbSegments && dbSegments.filter(s => s.status === 'active').length > 0 && (
                <div className="tkn-drawer-section tkn-drawer-category-section">
                  <div className="tkn-drawer-section-header">
                    <h3 className="tkn-drawer-section-title">Departamentos</h3>
                    <span className="tkn-drawer-section-badge">Segmentos</span>
                  </div>
                  <ul className="tkn-drawer-list">
                    {dbSegments.filter(s => s.status === 'active').map(segment => (
                      <li key={segment.id} className="tkn-drawer-item">
                        <Link to={`/${segment.slug}`} className="tkn-drawer-link" onClick={() => setIsMenuOpen(false)}>
                          <span className="tkn-drawer-icon-wrap">
                            {getCategoryIcon(segment.slug, segment.name)}
                          </span>
                          <span className="tkn-drawer-item-text">{segment.name}</span>
                          <svg className="tkn-drawer-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="9 18 15 12 9 6" />
                          </svg>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Seção 2: Todas as Categorias Reais do Catálogo (store_categories) */}
              <div className="tkn-drawer-section tkn-drawer-all-departments">
                <div className="tkn-drawer-section-header">
                  <h3 className="tkn-drawer-section-title">Categorias</h3>
                  <span className="tkn-drawer-section-badge">
                    {dbCategories.length > 0 ? `${dbCategories.length}` : 'Catálogo'}
                  </span>
                </div>
                <ul className="tkn-drawer-list">
                  {dbCategories.map(category => (
                    <li key={category.id} className="tkn-drawer-item">
                      <Link to={`/categoria/${category.slug}`} className="tkn-drawer-link" onClick={() => setIsMenuOpen(false)}>
                        <span className="tkn-drawer-icon-wrap">{getCategoryIcon(category.slug, category.name)}</span>
                        <span className="tkn-drawer-item-text">{category.name}</span>
                        <svg className="tkn-drawer-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </Link>
                    </li>
                  ))}
                  <li className="tkn-drawer-item tkn-drawer-all-card-item">
                    <Link to="/produtos" className="tkn-drawer-all-card-link" onClick={() => setIsMenuOpen(false)}>
                      <div className="tkn-drawer-all-card-content">
                        <span className="tkn-drawer-icon-wrap tkn-drawer-all-icon">
                          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="3" y="3" width="7" height="7" rx="1.5" />
                            <rect x="14" y="3" width="7" height="7" rx="1.5" />
                            <rect x="14" y="14" width="7" height="7" rx="1.5" />
                            <rect x="3" y="14" width="7" height="7" rx="1.5" />
                          </svg>
                        </span>
                        <span>Ver todo o catálogo</span>
                      </div>
                      <svg className="tkn-drawer-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </Link>
                  </li>
                </ul>
              </div>

              {/* Seção 2: Minha Conta & Atalhos Essenciais */}
              <div className="tkn-drawer-section">
                <div className="tkn-drawer-section-header">
                  <h3 className="tkn-drawer-section-title">Navegação Rápida</h3>
                </div>
                <ul className="tkn-drawer-list">
                  <li className="tkn-drawer-item">
                    <Link to="/pedidos" className="tkn-drawer-link" onClick={() => setIsMenuOpen(false)}>
                      <span className="tkn-drawer-icon-wrap">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                          <line x1="12" y1="22.08" x2="12" y2="12" />
                        </svg>
                      </span>
                      <span className="tkn-drawer-item-text">Meus Pedidos</span>
                      <svg className="tkn-drawer-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </Link>
                  </li>
                  <li className="tkn-drawer-item">
                    <Link to="/itens-salvos" className="tkn-drawer-link" onClick={() => setIsMenuOpen(false)}>
                      <span className="tkn-drawer-icon-wrap">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                        </svg>
                      </span>
                      <span className="tkn-drawer-item-text">Itens Salvos</span>
                      <svg className="tkn-drawer-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </Link>
                  </li>
                  <li className="tkn-drawer-item">
                    <Link to="/sacola" className="tkn-drawer-link" onClick={() => setIsMenuOpen(false)}>
                      <span className="tkn-drawer-icon-wrap">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                          <line x1="3" y1="6" x2="21" y2="6" />
                          <path d="M16 10a4 4 0 0 1-8 0" />
                        </svg>
                      </span>
                      <span className="tkn-drawer-item-text">Sacola de Compras</span>
                      <svg className="tkn-drawer-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </Link>
                  </li>
                  <li className="tkn-drawer-item">
                    <Link to="/contato" className="tkn-drawer-link" onClick={() => setIsMenuOpen(false)}>
                      <span className="tkn-drawer-icon-wrap">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                        </svg>
                      </span>
                      <span className="tkn-drawer-item-text">Atendimento &amp; Suporte</span>
                      <svg className="tkn-drawer-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </Link>
                  </li>
                </ul>
              </div>
            </div>

            {/* Rodapé Resumido e Direto */}
            {user && (
              <div className="tkn-drawer-footer" data-testid="header-sidebar-footer">
                <button
                  type="button"
                  className="tkn-drawer-btn-primary"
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
