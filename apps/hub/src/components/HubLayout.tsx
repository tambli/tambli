import React, { useState, useEffect, useRef, useMemo } from 'react'
import { Link, useLocation, useNavigate, Outlet } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { usePermissions } from '../hooks/usePermissions'
import { useAuth } from '../hooks/useAuth'
import { useHubNotifications, deduplicateNotifications } from '../contexts/HubNotificationContext'
import { resolveNotificationUrl, type HubNotification } from '../services/notificationService'
import { resolveNotificationIcon } from '@tambli/notifications'
import AccessDenied from './AccessDenied'
import HubToast from './HubToast'
import {
  MercadoLivreLogo,
  ShopeeLogo,
  AmazonLogo,
  MagaluLogo,
  WhatsAppLogo,
  IntegrationLogoRenderer
} from './IntegrationLogos'
import { InternalChatProvider } from '../contexts/InternalChatContext'
import FloatingMessenger from './internal-chat/FloatingMessenger'
import TambliLogo from './TambliLogo'
import tambliOfficialLogo from '../../../site/public/tambli-logo-marca.svg'
import { User, Users, Settings, Layers, LogOut, Eye, EyeOff, ChevronDown, ChevronRight, ChevronLeft, CreditCard, Shield, RefreshCw, ExternalLink, X, PanelLeft, ChevronsUpDown, Bell, CheckCheck, ArrowLeft } from 'lucide-react'
import './HubLayout.css'

// ─── Ícones originais + logos de integração ────────────────────────────────
const icons: Record<string, React.ReactElement> = {
  dashboard: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>,
  chart: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>,
  box: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>,
  tag: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>,
  cart: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>,
  bell: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>,
  users: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
  dollar: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>,
  creditCard: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>,
  store: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
  message: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>,
  user: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
  settings: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>,
  layout: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>,
  palette: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><circle cx="13.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="10.5" r="2.5"/><circle cx="8.5" cy="7.5" r="2.5"/><circle cx="6.5" cy="12" r="2.5"/><path d="M12 2C6.49 2 2 6.49 2 12s4.49 10 10 10 10-4.49 10-10S17.51 2 12 2z"/></svg>,
  media: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>,
  template: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="3" x2="9" y2="21"/></svg>,
  search: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>,
  blog: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>,
  ads: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>,
  // Logos oficiais em SVG
  mercadoLivreLogo: <MercadoLivreLogo size={22} />,
  shopeeLogo: <ShopeeLogo size={22} />,
  amazonLogo: <AmazonLogo size={22} />,
  magaluLogo: <MagaluLogo size={22} />,
  whatsappLogo: <WhatsAppLogo size={22} />,
  truck: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><rect x="1" y="3" width="15" height="13" rx="1"/><polygon points="16 8 20 8 23 11 23 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>,
  fileText: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>,
  plusLogo: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>,
  external: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>,
  mapPin: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>,
  logout: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
}

// ─── Componente principal interno ──────────────────────────────────────────
function HubLayoutContent() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showUserDropdown, setShowUserDropdown] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [openMkpMenu, setOpenMkpMenu] = useState<string | null>(null)
  const notifDropdownRef = useRef<HTMLDivElement>(null)
  const userDropdownRef = useRef<HTMLDivElement>(null)
  const mkpNavRef = useRef<HTMLElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const { signOut } = useAuth()

  const handleLogout = async () => {
    try {
      localStorage.removeItem('demo_user_active')
      await signOut()
    } catch {}
    navigate('/login')
  }

  const { notifications, unreadCount, markAsRead, markAllAsRead } = useHubNotifications()
  const uniqueNotifications = useMemo(() => deduplicateNotifications(notifications), [notifications])
  const uniqueUnreadCount = useMemo(() => uniqueNotifications.filter(n => !n.is_read).length, [uniqueNotifications])

  // Telas com botão voltar próprio no topo (evita título solto duplicado no mobile)
  const isDetailPageWithBack = 
    (location.pathname.startsWith('/hub/produtos/') && location.pathname !== '/hub/produtos') ||
    (location.pathname.startsWith('/hub/pedidos/') && location.pathname !== '/hub/pedidos') ||
    (location.pathname.startsWith('/hub/clientes/') && location.pathname !== '/hub/clientes') ||
    location.pathname.startsWith('/hub/integracoes') ||
    location.pathname.startsWith('/hub/pagamentos')

  // Fechar popup de notificações e usuário ao clicar fora, apertar Esc ou voltar no celular
  useEffect(() => {
    function handleDocumentClick(e: MouseEvent | TouchEvent) {
      const target = e.target as HTMLElement | null
      if (!target) return

      if (notifDropdownRef.current && !notifDropdownRef.current.contains(target)) {
        // Se não clicou no botão disparador de notificações
        if (!target.closest('.flow-pill-btn') && !target.closest('.hub-mobile-pill button[title="Notificações"]')) {
          setShowNotifications(false)
        }
      }

      if (userDropdownRef.current && !userDropdownRef.current.contains(target)) {
        // Se não clicou nos botões disparadores do perfil
        if (!target.closest('.mp-wpn-header-user-btn') && !target.closest('.hub-mobile-pill button')) {
          setShowUserDropdown(false)
        }
      }

      if (mkpNavRef.current && !mkpNavRef.current.contains(target)) {
        setOpenMkpMenu(null)
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setShowNotifications(false)
        setShowUserDropdown(false)
        setOpenMkpMenu(null)
      }
    }

    let originalOverflow = ''
    if (showUserDropdown && window.innerWidth <= 768) {
      originalOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    }

    const handlePop = () => {
      setShowUserDropdown(false)
      setOpenMkpMenu(null)
    }
    window.addEventListener('popstate', handlePop)

    if (showNotifications || showUserDropdown || openMkpMenu) {
      document.addEventListener('mousedown', handleDocumentClick)
      document.addEventListener('touchstart', handleDocumentClick)
      document.addEventListener('keydown', handleKeyDown)
    }

    return () => {
      if (originalOverflow) {
        document.body.style.overflow = originalOverflow
      }
      window.removeEventListener('popstate', handlePop)
      document.removeEventListener('mousedown', handleDocumentClick)
      document.removeEventListener('touchstart', handleDocumentClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [showNotifications, showUserDropdown, openMkpMenu])

  useEffect(() => {
    setOpenMkpMenu(null)
  }, [location.pathname, location.search])

  function cleanNotificationText(text: string): string {
    if (!text) return ''
    return text
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F1E0}-\u{1F1FF}\u{1F900}-\u{1F9FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/gu, '')
      .replace(/^[\s\-–—:•]+/, '')
      .trim()
  }

  function formatRelativeTime(dateStr: string) {
    try {
      const date = new Date(dateStr)
      const diffMs = Date.now() - date.getTime()
      const diffSec = Math.floor(diffMs / 1000)
      if (diffSec < 60) return 'Agora mesmo'
      const mins = Math.floor(diffSec / 60)
      if (mins < 60) return `${mins}m atrás`
      const hours = Math.floor(mins / 60)
      if (hours < 24) return `${hours}h atrás`
      const days = Math.floor(hours / 24)
      if (days === 1) return 'Ontem'
      if (days < 7) return `${days}d atrás`
      return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
    } catch {
      return 'Recente'
    }
  }

  const { can, canAccessRoute, role, isMaster } = usePermissions()

  const [userName, setUserName] = useState(() => localStorage.getItem('user_name') || 'Alison Thiago')
  const [userNickname, setUserNickname] = useState(() => localStorage.getItem('user_nickname') || 'Alison')
  const [userEmail, setUserEmail] = useState(() => localStorage.getItem('user_email') || 'alison@teknixbrasil.com.br')
  const [userPhoto, setUserPhoto] = useState(() => localStorage.getItem('user_photo_url') || 'https://ykgprfzfnffooqmfbeox.supabase.co/storage/v1/object/public/user-avatars/3af9068a-4b78-4c9c-8657-f83b93c01588-1787179225140.jpg')

  const canAccessFlow = isMaster || role === 'MASTER' || role === 'ADMIN' || can('flow.access')

  // Contas de integração dinâmicas
  const [marketplaceAccounts, setMarketplaceAccounts] = useState<any[]>([])

  useEffect(() => {
    async function loadAccounts() {
      try {
        const { data } = await supabase
          .from('marketplace_accounts')
          .select('id, account_name, marketplace_id, status')
          .is('deleted_at', null)
        if (data && data.length > 0) {
          setMarketplaceAccounts(data)
        }
      } catch {}
    }
    loadAccounts()

    function handleProfileUpdate(e: any) {
      if (e.detail?.photo_url) setUserPhoto(e.detail.photo_url)
      if (e.detail?.name) setUserName(e.detail.name)
      if (e.detail?.nickname) setUserNickname(e.detail.nickname)
      if (e.detail?.email) setUserEmail(e.detail.email)
    }
    window.addEventListener('user_profile_updated', handleProfileUpdate)
    return () => window.removeEventListener('user_profile_updated', handleProfileUpdate)
  }, [])

  // Faturamento de hoje para o botão Ao Vivo (FLOW 1:1)
  const [todayRevenue, setTodayRevenue] = useState<number>(0)

  // Ocultar / Exibir valores (persistido no localStorage e sincronizado)
  const [hideValues, setHideValues] = useState<boolean>(() => {
    try {
      return localStorage.getItem('hub_hide_values') === 'true'
    } catch {
      return false
    }
  })

  const toggleHideValues = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    setHideValues(prev => {
      const next = !prev
      try {
        localStorage.setItem('hub_hide_values', String(next))
        window.dispatchEvent(new CustomEvent('hub_hide_values_changed', { detail: { hide: next } }))
      } catch {}
      return next
    })
  }

  useEffect(() => {
    const handleHideChanged = (ev: Event) => {
      const customEv = ev as CustomEvent
      if (typeof customEv.detail?.hide === 'boolean') {
        setHideValues(customEv.detail.hide)
      }
    }
    window.addEventListener('hub_hide_values_changed', handleHideChanged)
    return () => window.removeEventListener('hub_hide_values_changed', handleHideChanged)
  }, [])

  useEffect(() => {
    async function loadTodayRevenue() {
      try {
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        const { data } = await supabase
          .from('orders')
          .select('total_amount, created_at')
          .gte('created_at', today.toISOString())
        if (data && data.length > 0) {
          const sum = data.reduce((acc, o) => acc + (Number(o.total_amount) || 0), 0)
          setTodayRevenue(sum)
        }
      } catch {}
    }
    loadTodayRevenue()
    const interval = setInterval(loadTodayRevenue, 15000)
    return () => clearInterval(interval)
  }, [])

  const isActive = (path: string) => {
    if (path === '/hub') return location.pathname === '/hub'
    return location.pathname.startsWith(path)
  }

  const handleSidebarMouseEnter = () => {
    if (window.matchMedia('(min-width: 1025px)').matches) {
      setSidebarOpen(true)
    }
  }

  const handleSidebarMouseLeave = () => {
    if (window.matchMedia('(min-width: 1025px)').matches) {
      setSidebarOpen(false)
    }
  }

  // ─── menuItems do HUB (Filtrados por Permissão Real) ──────────────────────
  interface MenuItemDef {
    icon: string
    label: string
    path: string
    perm?: string
  }

  interface MenuSectionDef {
    section: string
    items: MenuItemDef[]
  }

  const rawMenuItems: MenuSectionDef[] = [
    {
      section: 'Principal',
      items: [
        { icon: 'dashboard', label: 'Painel', path: '/hub', perm: 'dashboard.view' },
        { icon: 'chart', label: 'Estatísticas', path: '/hub/estatisticas', perm: 'stats.view' },
      ]
    },
    {
      section: 'Administrar',
      items: [
        { icon: 'box', label: 'Produtos', path: '/hub/produtos', perm: 'products.view' },
        { icon: 'bell', label: 'Avisos de Estoque', path: '/hub/avisos-estoque', perm: 'products.view' },
        { icon: 'tag', label: 'Categorias', path: '/hub/categorias', perm: 'categories.view' },
        { icon: 'cart', label: 'Pedidos', path: '/hub/pedidos', perm: 'orders.view' },
        { icon: 'truck', label: 'Envios', path: '/hub/envios', perm: 'orders.view' },
        { icon: 'users', label: 'Clientes', path: '/hub/clientes', perm: 'customers.view' },
      ]
    },
    {
      section: 'Ecossistema',
      items: [
        { icon: 'users', label: 'Vendedores', path: '/hub/marketplace', perm: 'businesses.view' },
        { icon: 'template', label: 'Governança de Módulos', path: '/hub/governanca', perm: 'modules.view' },
      ]
    },
    {
      section: 'Financeiro',
      items: [
        { icon: 'dollar', label: 'Financeiro', path: '/hub/financeiro', perm: 'finance.view' },
        { icon: 'creditCard', label: 'Pagamentos & Checkout', path: '/hub/pagamentos', perm: 'finance.view' },
        { icon: 'fileText', label: 'Notas Fiscais', path: '/hub/notas-fiscais', perm: 'finance.view' },
      ]
    },
    {
      section: 'Conteúdo',
      items: [
        { icon: 'blog', label: 'Blog', path: '/hub/blog', perm: 'pages.view' },
        { icon: 'ads', label: 'Ads', path: '/hub/ads', perm: 'pages.view' },
      ]
    },
  ]

  const menuItems = rawMenuItems
    .map(section => ({
      ...section,
      items: section.items.filter(item => !item.perm || can(item.perm))
    }))
    .filter(section => section.items.length > 0)

  return (
    <div className={`hub-layout ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      <HubToast />

      {/* ── Sidebar (estilo visual FLOW, funcionalidade original) ── */}
      <aside
        className="hub-sidebar"
        onMouseEnter={handleSidebarMouseEnter}
        onMouseLeave={handleSidebarMouseLeave}
      >
        {/* Sidebar Header — logo Tambli vetorial + botão colapso */}
        <div className="sidebar-header">
          <Link to="/hub" className="sidebar-logo-link">
            <img
              src={tambliOfficialLogo}
              alt="Tambli"
              className="sidebar-logo-svg"
              style={{ filter: 'grayscale(1) brightness(0)' }}
            />
          </Link>
          {/* Botão toggle / fechar sidebar com ícone PanelLeft */}
          <button
            type="button"
            className="sidebar-toggle"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label="Alternar menu lateral"
            title="Menu lateral"
          >
            <PanelLeft className="w-5 h-5 text-[#64748b] hover:text-[#111]" strokeWidth={1.75} />
          </button>
        </div>

        {/* Navigation — estrutura com ondulações e largura 90% */}
        <nav className="sidebar-nav">
          {menuItems.map((group) => (
            <div key={group.section} className="nav-group">
              <span className="nav-group-label">{group.section}</span>
              {group.items.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`nav-item ${isActive(item.path) ? 'active' : ''}`}
                  title={!sidebarOpen ? item.label : undefined}
                  onClick={() => setSidebarOpen(false)}
                >
                  <span className="nav-icon">{icons[item.icon]}</span>
                  <span className="nav-label">{item.label}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>

        {/* Footer com Ver Site e Sair */}
        <div className="sidebar-footer">
          <a
            href="/"
            className="sidebar-link"
            target="_blank"
            rel="noopener noreferrer"
            title={!sidebarOpen ? 'Ver site público' : undefined}
          >
            <span className="nav-icon">{icons.external}</span>
            <span className="nav-label">Ver site público</span>
          </a>
          <button
            type="button"
            className="sidebar-link sidebar-logout-btn"
            title={!sidebarOpen ? 'Sair' : undefined}
            onClick={handleLogout}
          >
            <span className="nav-icon">{icons.logout}</span>
            <span className="nav-label">Sair</span>
          </button>
        </div>
      </aside>

      {/* Backdrop Mobile para fechar Sidebar ao tocar fora */}
      {sidebarOpen && (
        <div
          className="hub-sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Main Content Area ── */}
      <main className="hub-main">
        {/* ── Mobile Header Oficial — Barra Verde #1D5EFF (1:1 com FLOW) ── */}
        <div className={`hub-mobile-header-bar ${showUserDropdown || showNotifications ? 'user-dropdown-open' : ''}`}>
          <div className="bg-[#1D5EFF] rounded-full flex items-center justify-between px-3.5 py-2.5 shadow-sm hub-mobile-pill relative z-[1005]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-[#111] hover:bg-black/10 transition-colors cursor-pointer"
                aria-label="Abrir menu"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-menu w-7 h-7 text-[#111]" aria-hidden="true">
                  <path d="M4 5h16" />
                  <path d="M4 12h16" />
                  <path d="M4 19h16" />
                </svg>
              </button>
              <Link to="/hub" className="flex items-center text-[#111]">
                <TambliLogo height={28} style={{ fill: '#111', color: '#111' }} />
              </Link>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Notificações */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifications(!showNotifications)
                    setShowUserDropdown(false)
                  }}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#111] hover:bg-black/10 transition-colors relative cursor-pointer"
                  title="Notificações"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-bell text-[#111]" aria-hidden="true">
                    <path d="M10.268 21a2 2 0 0 0 3.464 0" />
                    <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />
                  </svg>
                  {unreadCount > 0 && (
                    <span className="flow-badge-red" style={{ top: 2, right: 2 }}>
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>
              </div>

              {/* Usuário / Avatar */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowUserDropdown(!showUserDropdown)
                    setShowNotifications(false)
                  }}
                  className="flex items-center gap-1.5 pl-1 pr-1.5 py-1 rounded-full hover:bg-black/10 transition-colors cursor-pointer"
                >
                  <div className="relative hub-header-avatar-frame">
                    <div className="h-10 w-10 rounded-full overflow-hidden hub-gradient-avatar">
                      <img
                        alt={userNickname}
                        src={userPhoto}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span className="hub-online-dot" aria-label="Online" title="Online" />
                  </div>
                  <span className="hidden sm:block text-sm font-semibold text-[#111] max-w-[90px] truncate">{userNickname}</span>
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-down w-4 h-4 text-[#111] hidden sm:block" aria-hidden="true">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          {/* Título da Página no Mobile (oculto no Painel no celular) */}
          {!isDetailPageWithBack && getPageTitle(location.pathname) !== 'Painel' && (
            <div className="hub-mobile-header-title-row">
              <button type="button" className="btn-back-to-settings" onClick={() => navigate(-1)} title="Voltar" aria-label="Voltar">
                <ChevronLeft size={20} />
              </button>
              <h1 className="hub-mobile-page-title">{getPageTitle(location.pathname)}</h1>
            </div>
          )}
        </div>

        {/* ── Desktop Header — título + pill (FLOW 1:1) ── */}
        <header className="hub-header hub-desktop-header">
          <div className="hub-header-left" style={{ display: 'flex', alignItems: 'center', gap: 24, minWidth: 0 }}>
            {!(location.pathname.startsWith('/hub/negocios') || location.pathname.startsWith('/hub/marketplace')) && (
              <h1 className="hub-page-title">
                {getPageTitle(location.pathname)}
              </h1>
            )}
            {(location.pathname.startsWith('/hub/negocios') || location.pathname.startsWith('/hub/marketplace')) && (() => {
              const pathParts = location.pathname.replace(/^\/hub\/(?:negocios|marketplace)\/?/, '').split('/').filter(Boolean)
              const activeTab = pathParts[0] || 'resumo'
              const activeView = pathParts[1] || ''
              const params = new URLSearchParams(location.search)
              const activeStatus = params.get('status') || 'all'
              const isSellerDetail = location.pathname.startsWith('/hub/negocios/vendedor/') || location.pathname.startsWith('/hub/marketplace/vendedor/')

              type PopupItem =
                | { type: 'label'; label: string }
                | { type: 'link'; label: string; to: string; match: boolean; hint?: string }
                | { type: 'external'; label: string; href: string }
                | { type: 'sep' }

              const menus: { id: string; label: string; active: boolean; to?: string; items?: PopupItem[] }[] = [
                {
                  id: 'resumo',
                  label: 'Resumo',
                  active: !isSellerDetail && activeTab === 'resumo',
                  to: '/hub/marketplace',
                },
                {
                  id: 'vendedores',
                  label: 'Vendedores',
                  active: isSellerDetail || activeTab === 'vendedores' || activeTab === 'empresas',
                  items: [
                    { type: 'label', label: 'Contas & KYC' },
                    { type: 'link', label: 'Todos os vendedores', to: '/hub/marketplace/vendedores', match: activeTab === 'vendedores' && !activeView && activeStatus === 'all' },
                    { type: 'link', label: 'Aguardando aprovação', to: '/hub/marketplace/vendedores?status=pending', match: activeTab === 'vendedores' && activeStatus === 'pending' },
                    { type: 'link', label: 'Em revisão', to: '/hub/marketplace/vendedores?status=under_review', match: activeTab === 'vendedores' && activeStatus === 'under_review' },
                    { type: 'link', label: 'Suspensos', to: '/hub/marketplace/vendedores?status=suspended', match: activeTab === 'vendedores' && activeStatus === 'suspended' },
                    { type: 'sep' },
                    { type: 'label', label: 'Qualidade & Empresas' },
                    { type: 'link', label: 'Reputação & SLA', to: '/hub/marketplace/vendedores/reputacao', match: activeTab === 'vendedores' && activeView === 'reputacao' },
                    { type: 'link', label: 'Empresas & negócios', to: '/hub/marketplace/empresas', match: activeTab === 'empresas' },
                  ],
                },
                {
                  id: 'ofertas',
                  label: 'Ofertas',
                  active: !isSellerDetail && activeTab === 'ofertas',
                  items: [
                    { type: 'link', label: 'Todas as ofertas', to: '/hub/marketplace/ofertas', match: activeTab === 'ofertas' && !activeView },
                    { type: 'link', label: 'Moderação de anúncios', to: '/hub/marketplace/ofertas/revisao', match: activeTab === 'ofertas' && activeView === 'revisao' },
                  ],
                },
                {
                  id: 'governanca',
                  label: 'Governança',
                  active: !isSellerDetail && activeTab === 'governanca',
                  items: [
                    { type: 'link', label: 'Campanhas & promoções', to: '/hub/marketplace/governanca/campanhas', match: activeTab === 'governanca' && activeView === 'campanhas' },
                    { type: 'link', label: 'Auditoria do marketplace', to: '/hub/marketplace/governanca/auditoria', match: activeTab === 'governanca' && (!activeView || activeView === 'auditoria') },
                  ],
                },
                {
                  id: 'ecossistema',
                  label: 'Ecossistema',
                  active: false,
                  items: [
                    { type: 'external', label: 'Portal do vendedor ↗', href: 'http://localhost:5177/painel' },
                    { type: 'external', label: 'Tambli Developers ↗', href: 'http://localhost:5178' },
                  ],
                },
              ]

              return (
                <nav ref={mkpNavRef} className="hub-mkp-nav" aria-label="Navegação de vendedores">
                  {menus.map((menu) => {
                    const isOpen = openMkpMenu === menu.id
                    if (!menu.items) {
                      return (
                        <button
                          key={menu.id}
                          type="button"
                          onClick={() => {
                            setOpenMkpMenu(null)
                            if (menu.to) navigate(menu.to)
                          }}
                          className={`hub-mkp-menu-btn${menu.active ? ' active' : ''}`}
                        >
                          {menu.label}
                        </button>
                      )
                    }

                    return (
                      <div key={menu.id} className="hub-mkp-menu-wrap">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-haspopup="menu"
                          onClick={() => setOpenMkpMenu(isOpen ? null : menu.id)}
                          className={`hub-mkp-menu-btn${menu.active ? ' active' : ''}${isOpen ? ' open' : ''}`}
                        >
                          <span>{menu.label}</span>
                          <ChevronDown size={13} />
                        </button>

                        {isOpen && (
                          <div className="hub-mkp-popup" role="menu">
                            {menu.items.map((item, idx) => {
                              if (item.type === 'sep') {
                                return <div key={`sep-${idx}`} className="hub-mkp-popup-sep" />
                              }
                              if (item.type === 'label') {
                                return (
                                  <div key={`lbl-${idx}`} className="hub-mkp-popup-label">
                                    {item.label}
                                  </div>
                                )
                              }
                              if (item.type === 'external') {
                                return (
                                  <a
                                    key={item.href}
                                    href={item.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    role="menuitem"
                                    className="hub-mkp-popup-item"
                                    onClick={() => setOpenMkpMenu(null)}
                                  >
                                    <span>{item.label}</span>
                                  </a>
                                )
                              }
                              return (
                                <button
                                  key={item.to}
                                  type="button"
                                  role="menuitem"
                                  className={`hub-mkp-popup-item${item.match ? ' active' : ''}`}
                                  onClick={() => {
                                    setOpenMkpMenu(null)
                                    navigate(item.to)
                                  }}
                                >
                                  <span>{item.label}</span>
                                  {item.hint && <span className="hub-mkp-popup-hint">{item.hint}</span>}
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </nav>
              )
            })()}
          </div>

          <div className="hub-header-right">
            {/* Lime Capsule Pill (FLOW 1:1) */}
            <div style={{ position: 'relative' }}>
              <div className="mp-header-pill-hub">
                {/* Notificações */}
                <button
                  type="button"
                  className="flow-pill-btn"
                  title="Notificações e Alertas"
                  onClick={() => { setShowNotifications(!showNotifications); setShowUserDropdown(false) }}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" width="18" height="18">
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                    <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
                  </svg>
                </button>

                {/* Usuário / Perfil TEKNIX (Padrão Mercado Pago / TEKNIX Multi-Accounts) */}
                <button
                  type="button"
                  className="mp-wpn-header-user-btn"
                  onClick={() => { setShowUserDropdown(!showUserDropdown); setShowNotifications(false) }}
                  aria-label={`${userNickname || userName || 'Perfil'} Imagem do perfil`}
                >
                  <div className="mp-wpn-avatar-box">
                    <img
                      src={userPhoto || "https://ykgprfzfnffooqmfbeox.supabase.co/storage/v1/object/public/user-avatars/3af9068a-4b78-4c9c-8657-f83b93c01588-1787179225140.jpg"}
                      alt={userNickname || userName || "Perfil"}
                      className="mp-wpn-avatar-img"
                    />
                  </div>
                  <span className="mp-wpn-user-title">{userNickname || userName || 'Alison'}</span>
                  <ChevronDown size={14} className="mp-wpn-chevron" />
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Modais Globais de Notificações e Usuário */}
        <div ref={notifDropdownRef}>
          {showNotifications && (
            <div className="flow-notification-drawer-wrapper">
              {/* Backdrop escurecido no mobile */}
              <div
                className="flow-notification-drawer-backdrop"
                onClick={() => setShowNotifications(false)}
                aria-hidden="true"
              />

              {/* Menu Moderno de Notificações — 1:1 com o Menu do Usuário */}
              <div className="flow-notification-dropdown mp-modern-user-menu mp-modern-notification-menu" onClick={e => e.stopPropagation()}>
                {/* 1. Header: Apenas título Notificações e ação rápida */}
                <div className="modern-user-header-card modern-notification-header-card flow-notification-header">
                  <h3 className="modern-user-name flow-notification-title">Notificações</h3>

                  <div className="modern-notification-header-actions">
                    <button
                      type="button"
                      className="flow-notification-settings"
                      aria-label="Marcar todas como lidas"
                      title={uniqueUnreadCount > 0 ? "Marcar todas como lidas" : "Todas as notificações já foram lidas"}
                      onClick={() => markAllAsRead()}
                    >
                      <CheckCheck size={16} />
                    </button>
                  </div>
                </div>

                {/* 2. Lista de Notificações com o estilo dos itens modernos */}
                <div className="flow-notification-list modern-user-menu-list">
                  {(() => {
                    const list = uniqueNotifications

                    if (list.length === 0) {
                      return (
                        <div className="flow-notification-empty">
                          <div className="flow-notification-empty-icon">
                            <Bell size={22} />
                          </div>
                          <p className="flow-notification-empty-title">
                            Você não tem notificações
                          </p>
                          <p className="flow-notification-empty-desc">
                            Atualizações sobre vendas, pedidos e novidades aparecerão aqui.
                          </p>
                        </div>
                      )
                    }

                    return list.slice(0, 18).map((item) => {
                      const mod = String(item.module || '').toLowerCase()
                      const type = String(item.type || '').toLowerCase()
                      const isSale = mod === 'sale' || mod === 'order' || type === 'order'
                      const isPix = mod === 'pix'
                      const isPayment = mod === 'payment'
                      const isStock = mod === 'stock'
                      const isShipment = mod === 'shipment'
                      const isInvoice = mod === 'invoice'
                      const isError = type === 'error'

                      let iconSymbol: React.ReactElement = (
                        <svg viewBox="0 0 24 24">
                          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                          <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
                        </svg>
                      )
                      let iconBg = '#f0f4f8'
                      let iconColor = '#475569'

                      if (isSale) {
                        iconSymbol = (
                          <svg viewBox="0 0 24 24">
                            <circle cx="9" cy="20" r="1.5"/>
                            <circle cx="19" cy="20" r="1.5"/>
                            <path d="M2.5 3h3l2.4 10.5a2 2 0 0 0 2 1.5h7.6a2 2 0 0 0 1.9-1.4l2.1-8.6H6.5"/>
                          </svg>
                        )
                        iconBg = '#e8f8ee'
                        iconColor = '#00a650'
                      } else if (isPix || isPayment) {
                        iconSymbol = (
                          <svg viewBox="0 0 24 24">
                            <rect x="2.5" y="5" width="19" height="14" rx="2.5"/>
                            <line x1="2.5" y1="10" x2="21.5" y2="10"/>
                            <line x1="6" y1="15" x2="10" y2="15"/>
                          </svg>
                        )
                        iconBg = '#ebf3fe'
                        iconColor = '#2563eb'
                      } else if (isStock) {
                        iconSymbol = (
                          <svg viewBox="0 0 24 24">
                            <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/>
                            <path d="m3.3 7 8.7 5 8.7-5"/>
                            <path d="M12 22V12"/>
                          </svg>
                        )
                        iconBg = '#fff5e5'
                        iconColor = '#ea580c'
                      } else if (isShipment) {
                        iconSymbol = (
                          <svg viewBox="0 0 24 24">
                            <rect x="2" y="4" width="13" height="11" rx="1.5"/>
                            <polygon points="15 8 19 8 22 12 22 15 15 15 8"/>
                            <circle cx="6" cy="18.5" r="2"/>
                            <circle cx="18" cy="18.5" r="2"/>
                          </svg>
                        )
                        iconBg = '#e5f5fc'
                        iconColor = '#0284c7'
                      } else if (isInvoice) {
                        iconSymbol = (
                          <svg viewBox="0 0 24 24">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                            <polyline points="14 2 14 8 20 8"/>
                            <line x1="16" y1="13" x2="8" y2="13"/>
                            <line x1="16" y1="17" x2="8" y2="17"/>
                          </svg>
                        )
                        iconBg = '#f3ebff'
                        iconColor = '#7c3aed'
                      } else if (isError) {
                        iconSymbol = (
                          <svg viewBox="0 0 24 24">
                            <circle cx="12" cy="12" r="10"/>
                            <line x1="12" y1="8" x2="12" y2="12"/>
                            <line x1="12" y1="16" x2="12.01" y2="16"/>
                          </svg>
                        )
                        iconBg = '#feeaea'
                        iconColor = '#dc2626'
                      }

                      const timeStr = formatRelativeTime(item.created_at)
                      const approvedAsset = resolveNotificationIcon({
                        module: item.module,
                        type: item.type,
                        title: item.title,
                        message: item.message,
                        metadata: item.metadata
                      })

                      return (
                        <div
                          key={item.id}
                          className={`flow-notification-item ${item.is_read ? 'read' : 'unread'}`}
                          onClick={() => {
                            if (!item.is_read) markAsRead(item.id)
                            setShowNotifications(false)
                            navigate(resolveNotificationUrl(item))
                          }}
                        >
                          <div className="flow-notification-icon" style={{ background: approvedAsset ? 'transparent' : iconBg, color: iconColor }}>
                            {approvedAsset ? (
                              <img
                                src={approvedAsset}
                                alt={cleanNotificationText(item.title)}
                                className="flow-notification-img-icon"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none'
                                  const next = e.currentTarget.nextElementSibling as HTMLElement
                                  if (next) next.style.display = 'flex'
                                }}
                              />
                            ) : null}
                            <span
                              style={{
                                display: approvedAsset ? 'none' : 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: '100%',
                                height: '100%'
                              }}
                            >
                              {iconSymbol}
                            </span>
                          </div>
                          <div className="flow-notification-content">
                            <div className="flow-notification-header-row">
                              <h4 className="flow-notification-item-title">{cleanNotificationText(item.title)}</h4>
                              <span className="flow-notification-item-time">{timeStr}</span>
                            </div>
                            <p className="flow-notification-item-description">
                              {cleanNotificationText(item.message)}
                            </p>
                          </div>
                          {!item.is_read && <span className="flow-notification-dot" title="Não lida" />}
                          <ChevronRight size={14} className="flow-notification-chevron" aria-hidden="true" />
                        </div>
                      )
                    })
                  })()}
                </div>

                {/* 4. Divisor e Link de Rodapé no Estilo Moderno */}
                <div className="modern-menu-divider" />
                <Link
                  to="/hub/notificacoes"
                  onClick={() => setShowNotifications(false)}
                  className="modern-user-item modern-notification-footer-btn"
                >
                  <Bell size={17} className="modern-item-icon" />
                  <span>Ver todas as notificações</span>
                  <span className="modern-badge flow" style={{ marginLeft: 'auto' }}>
                    Ver tudo →
                  </span>
                </Link>
              </div>
            </div>
          )}
        </div>

        <div ref={userDropdownRef}>
          {showUserDropdown && (
            <div className="flow-user-drawer-wrapper">
              {/* Backdrop escurecido no mobile */}
              <div
                className="flow-user-drawer-backdrop"
                onClick={() => setShowUserDropdown(false)}
                aria-hidden="true"
              />

              {/* Menu Moderno 1:1 com a Referência Visual */}
              <div className="flow-user-dropdown mp-modern-user-menu" onClick={(e) => e.stopPropagation()}>
                {/* 1. Header do Usuário: Nome e E-mail à Esquerda + Avatar com Anel Gradiente à Direita */}
                <Link
                  to="/hub/usuarios"
                  className="modern-user-header-card"
                  onClick={() => setShowUserDropdown(false)}
                >
                  <div className="modern-user-header-info">
                    <span className="modern-user-name">{userNickname || userName || 'Alison'}</span>
                    <span className="modern-user-email">{userEmail || 'alison@teknixbrasil.com.br'}</span>
                  </div>
                  <div className="modern-user-avatar-ring">
                    {userPhoto ? (
                      <img
                        src={userPhoto}
                        alt={userNickname || userName || 'Perfil'}
                        className="modern-user-avatar-img"
                      />
                    ) : (
                      <img
                        src={`https://api.dicebear.com/7.x/notionists/svg?seed=${userEmail || 'user'}`}
                        alt={userNickname || userName || 'Perfil'}
                        className="modern-user-avatar-img"
                      />
                    )}
                  </div>
                </Link>

                {/* 2. Lista de Itens do Menu */}
                <div className="modern-user-menu-list">
                  {/* Perfil em Destaque */}
                  <Link
                    to="/hub/usuarios"
                    className="modern-user-item active"
                    onClick={() => setShowUserDropdown(false)}
                  >
                    <User size={17} className="modern-item-icon" />
                    <span>Configurar perfil</span>
                  </Link>

                  {/* Troca de Conta: Foco no FLOW com Badge PRO */}
                  {canAccessFlow && (
                    <a
                      href="http://localhost:3000"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="modern-user-item"
                      onClick={() => setShowUserDropdown(false)}
                      title="Acessar conta Teknix FLOW (Marketplaces & Operação)"
                    >
                      <RefreshCw size={17} className="modern-item-icon" />
                      <span>Teknix FLOW</span>
                      <span className="modern-badge flow">
                        ⚡ FLOW
                      </span>
                    </a>
                  )}

                  <Link
                    to="/hub/pagamentos"
                    className="modern-user-item"
                    onClick={() => setShowUserDropdown(false)}
                  >
                    <CreditCard size={17} className="modern-item-icon" />
                    <span>Pagamentos & Checkout</span>
                  </Link>

                  <Link
                    to="/hub/configuracoes?tab=users"
                    className="modern-user-item"
                    onClick={() => setShowUserDropdown(false)}
                  >
                    <Users size={17} className="modern-item-icon" />
                    <span>Usuários & Colaboradores</span>
                  </Link>

                  <Link
                    to="/hub/configuracoes"
                    className="modern-user-item"
                    onClick={() => setShowUserDropdown(false)}
                  >
                    <Settings size={17} className="modern-item-icon" />
                    <span>Configurações da loja</span>
                  </Link>

                  <Link
                    to="/hub/integracoes"
                    className="modern-user-item"
                    onClick={() => setShowUserDropdown(false)}
                  >
                    <Layers size={17} className="modern-item-icon" />
                    <span>Integrações</span>
                  </Link>

                  <div className="modern-menu-divider" />

                  <Link
                    to="/hub/seguranca"
                    className="modern-user-item"
                    onClick={() => setShowUserDropdown(false)}
                  >
                    <Shield size={17} className="modern-item-icon" />
                    <span>Segurança da conta</span>
                  </Link>
                  <div className="modern-menu-divider" />
                  <button
                    type="button"
                    className="modern-user-item modern-user-logout"
                    onClick={() => { setShowUserDropdown(false); handleLogout() }}
                  >
                    <LogOut size={17} className="modern-item-icon" />
                    <span>Sair</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Page Content protegido por Permissões Reais */}
        <div className="hub-content">
          {canAccessRoute(location.pathname) ? (
            <Outlet />
          ) : (
            <AccessDenied
              title="Acesso Não Autorizado"
              message={`Seu perfil de colaborador não possui permissão para acessar o módulo "${getPageTitle(location.pathname)}". Solicite a liberação ao administrador principal.`}
            />
          )}
        </div>
      </main>

      {/* Janela Flutuante do Messenger Operacional (Mesmo do FLOW) */}
      <FloatingMessenger />
    </div>
  )
}

// ─── Export Principal Envolvido com o Contexto Global do Chat ──────────────
export default function HubLayout() {
  const { user } = useAuth()

  const initialChatUser = useMemo(() => {
    if (!user) return undefined
    let name = user.user_metadata?.name || user.email?.split('@')[0] || 'Colaborador'
    let photo = user.user_metadata?.avatar_url || user.user_metadata?.photo_url
    let role = 'ADMIN'

    if (user.id === 'bad56b70-dcfd-44a9-a76b-76469e84db1c' || user.email === 'teste@teste.com') {
      name = 'Admin Demo Teknix'
      role = 'MASTER'
      photo = 'https://ykgprfzfnffooqmfbeox.supabase.co/storage/v1/object/public/user-avatars/bad56b70-dcfd-44a9-a76b-76469e84db1c-1788492640182.png'
    } else if (user.id === '3af9068a-4b78-4c9c-8657-f83b93c01588' || user.email?.includes('alison')) {
      name = 'Alison'
      role = 'MASTER'
      photo = 'https://ykgprfzfnffooqmfbeox.supabase.co/storage/v1/object/public/user-avatars/3af9068a-4b78-4c9c-8657-f83b93c01588-1787179225140.jpg'
    } else if (user.id === 'cea2102a-360f-44bb-9e86-75c878650bab' || user.email?.includes('nadia')) {
      name = 'Nádia luz'
      role = 'ADMIN'
      photo = 'https://ykgprfzfnffooqmfbeox.supabase.co/storage/v1/object/public/user-avatars/6f58029b-c770-4f25-a9f9-86dec6fb6137-1787168051706.jpeg'
    }

    return {
      id: user.id,
      name,
      email: user.email || '',
      role,
      photo_url: photo
    }
  }, [user])

  return (
    <InternalChatProvider initialUser={initialChatUser}>
      <HubLayoutContent />
    </InternalChatProvider>
  )
}

// ─── getPageTitle unificado para todas as páginas do HUB ───────────────────
function getPageTitle(pathname: string): string {
  if (pathname === '/hub') return 'Painel'
  if (pathname.includes('/produtos/novo')) return 'Novo produto'
  if (pathname.includes('/produtos/editar')) return 'Editar produto'
  if (pathname.includes('/produtos')) return 'Produtos'
  if (pathname.includes('/destaques')) return 'Destaques e Vitrines'
  if (pathname.includes('/tabelas-de-precos')) return 'Tabelas de Preços'
  if (pathname.includes('/assinaturas')) return 'Assinaturas'
  if (pathname.includes('/avisos-estoque')) return 'Avisos de Estoque'
  if (pathname.includes('/categorias/nova') || pathname.includes('/categorias/add')) return 'Nova Categoria'
  if (pathname.includes('/categorias/editar')) return 'Editar Categoria'
  if (pathname.includes('/categorias')) return 'Categorias'
  if (pathname.includes('/pedidos')) return 'Pedidos'
  if (pathname.includes('/envios')) return 'Envios'
  if (pathname.includes('/entregas')) return 'Configurações de Entrega'
  if (pathname.includes('/clientes')) return 'Clientes'
  if (pathname.includes('/financeiro')) return 'Financeiro'
  if (pathname.includes('/pagamentos')) return 'Meios de Pagamento'
  if (pathname.includes('/notas-fiscais')) return 'Notas Fiscais'
  if (pathname.includes('/configuracoes/fiscal')) return 'Configurações Fiscais'
  if (pathname.includes('/descontos-frete')) return 'Descontos em Frete'
  if (pathname.includes('/descontos') || pathname.includes('/cupons')) return 'Cupons de Desconto'
  if (pathname.includes('/promocoes')) return 'Promoções'
  if (pathname.includes('/marketing')) return 'Marketing'
  if (pathname.includes('/mercado-livre')) return 'Mercado Livre'
  if (pathname.includes('/shopee')) return 'Shopee'
  if (pathname.includes('/amazon')) return 'Amazon'
  if (pathname.includes('/magalu')) return 'Magalu'
  if (pathname.includes('/integracoes/api')) return 'Central de APIs & Webhooks'
  if (pathname.includes('/integracoes/add')) return 'Adicionar Integração'
  if (pathname.includes('/integracoes')) return 'Integrações'
  if (pathname.includes('/mercado-pago')) return 'Mercado Pago'
  if (pathname.includes('/whatsapp')) return 'WhatsApp'
  if (pathname.includes('/usuarios')) return 'Dados da Conta & Perfil'
  if (pathname.includes('/configuracoes')) return 'Configurações'
  if (pathname.includes('/estatisticas')) return 'Estatísticas'
  if (pathname.includes('/paginas/editar') || pathname.includes('/editor/page')) return 'Editor de Página'
  if (pathname.includes('/paginas')) return 'Páginas'
  if (pathname.includes('/blog/analytics')) return 'Analytics do Blog'
  if (pathname.includes('/blog/seo')) return 'SEO do Blog'
  if (pathname.includes('/blog/add')) return 'Novo post'
  if (pathname.includes('/blog/editar')) return 'Editar post'
  if (pathname.includes('/blog')) return 'Blog'
  if (pathname.includes('/ads/analytics')) return 'Analytics de Anúncios'
  if (pathname.includes('/ads/add')) return 'Novo Anúncio'
  if (pathname.includes('/ads/edit')) return 'Editar Anúncio'
  if (pathname.includes('/ads')) return 'Anúncios & Banners'
  if (pathname.includes('/notificacoes')) return 'Notificações'
  return 'HUB'
}
