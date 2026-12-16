import { Editable } from '../components/page-widgets/PageWidgets'
import React, { useEffect, useState } from 'react'
import { getCustomerByUserId, createOrUpdateCustomer, getAddressesByUserId, createAddress, updateAddress, getOrdersByUserId, type Order as DbOrder } from '../services/customer'
import { Link, useLocation, useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { Eye, EyeOff, Download, CheckCircle2, Package, ExternalLink, FileText, Check, ArrowRight } from 'lucide-react'
import TambliLoader from '../components/TambliLoader'
import './Account.css'

export default function Account() {
  const { user, signOut, loading: authLoading } = useAuth()
  const navigate = useNavigate()

  // Nome do usuário (se autenticado ou padrão Alison)
  const userName = user?.user_metadata?.first_name || user?.user_metadata?.name || 'Cliente'

  const { pathname } = useLocation()
  const [isSectionTransitioning, setIsSectionTransitioning] = useState(false)
  const beginSectionTransition = () => setIsSectionTransitioning(true)

  useEffect(() => {
    if (!isSectionTransitioning) return

    const timer = window.setTimeout(() => setIsSectionTransitioning(false), 620)
    return () => window.clearTimeout(timer)
  }, [isSectionTransitioning, pathname])

  const sectionRoutes = {
    cadastro: '/conta/dados-cadastrais',
    enderecos: '/conta/enderecos',
    seguranca: '/conta/seguranca',
    help: '/conta/atendimento',
    downloads: '/conta/downloads',
    'produtos-digitais': '/conta/produtos-digitais'
  }
  const activeModal = Object.entries(sectionRoutes).find(([, route]) => route === pathname)?.[0] || null
  const isOverview = ['/conta', '/minha-conta', '/account'].includes(pathname)
  const setActiveModal = (section: keyof typeof sectionRoutes | null) => navigate(section ? sectionRoutes[section] : '/conta')

  // Estado dos dados cadastrais
  const [cadastroData, setCadastroData] = useState({
    nome: '', cpf: '', email: user?.email || '', telefone: '', dataNascimento: '',
  })
  const profileName = cadastroData.nome.trim() || userName
  const profileInitials = profileName.split(/\s+/).filter(Boolean).slice(0, 2).map((part: string) => part[0]).join('').toUpperCase() || 'TC'
  const [profileAvatar, setProfileAvatar] = useState('')

  // Estado dos endereços
  const [editingProfile, setEditingProfile] = useState(false)
  const [profileSnapshot, setProfileSnapshot] = useState(cadastroData)
  const [profileNotice, setProfileNotice] = useState('')
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  const handleAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !user || uploadingAvatar) return
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
      setProfileNotice('Escolha uma imagem de até 5 MB.')
      return
    }
    const previousAvatar = profileAvatar
    setUploadingAvatar(true)
    setProfileNotice('Enviando foto…')
    try {
      const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const path = `${user.id}-${Date.now()}.${extension}`
      const { error: uploadError } = await supabase.storage.from('user-avatars').upload(path, file, { upsert: false })
      if (uploadError) throw uploadError
      const { data } = supabase.storage.from('user-avatars').getPublicUrl(path)
      if (!data.publicUrl) throw new Error('url')
      const { error: profileError } = await supabase.auth.updateUser({ data: { ...user.user_metadata, avatar_url: data.publicUrl } })
      if (profileError) throw profileError
      setProfileAvatar(data.publicUrl)
      setProfileNotice('Foto atualizada.')
    } catch {
      setProfileAvatar(previousAvatar)
      setProfileNotice('Não foi possível enviar a foto. Tente novamente.')
    } finally { setUploadingAvatar(false) }
  }

  const startEditingProfile = () => {
    setProfileSnapshot({ ...cadastroData })
    setProfileNotice('')
    setEditingProfile(true)
  }
  const cancelEditingProfile = () => {
    setCadastroData(profileSnapshot)
    setEditingProfile(false)
  }
  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!user || saving) return
    setSaving(true)
    setProfileNotice('')
    try {
      const saved = await createOrUpdateCustomer(user, { name: cadastroData.nome.trim(), phone: cadastroData.telefone.trim() })
      if (!saved) throw new Error('save')
      setEditingProfile(false)
      setProfileNotice('Dados salvos na sua conta.')
    } catch { setProfileNotice('Não foi possível salvar. Seus dados continuam no formulário para tentar novamente.') }
    finally { setSaving(false) }
  }

  const [addressData, setAddressData] = useState({
    cep: '', rua: '', bairro: '', cidade: '', estado: '', numero: '', complemento: '',
  })

  const [editingAddress, setEditingAddress] = useState(false)
  const [addressSnapshot, setAddressSnapshot] = useState(addressData)
  const [addressNotice, setAddressNotice] = useState('')
  const [addressId, setAddressId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [accountLoading, setAccountLoading] = useState(true)
  const [accountError, setAccountError] = useState('')
  const [addressError, setAddressError] = useState('')

  useEffect(() => {
    let active = true
    setAccountLoading(true)
    setAccountError('')
    setAddressError('')
    setEditingProfile(false)
    setEditingAddress(false)
    if (!user) { setAccountLoading(false); return }
    Promise.all([getCustomerByUserId(user.id).catch(() => null), getAddressesByUserId(user.id).catch(() => {
      if (active) setAddressError('O serviço de endereços está indisponível. Tente novamente mais tarde.')
      return []
    })])
      .then(([customer, addresses]) => {
        if (!active) return
        setCadastroData({ nome: customer?.name || user.user_metadata?.full_name || user.user_metadata?.name || '', cpf: customer?.document || customer?.cpf_cnpj || '', email: user.email || '', telefone: customer?.phone || '', dataNascimento: customer?.birth_date || '' })
        const address = addresses[0]
        setAddressId(address?.id || null)
        setAddressData({ cep: address?.zip_code || '', rua: address?.street || '', bairro: address?.neighborhood || '', cidade: address?.city || '', estado: address?.state || '', numero: address?.number || '', complemento: address?.complement || '' })
      })
      .catch(() => { if (active) setAccountError('Não foi possível carregar sua conta. Atualize a página para tentar novamente.') })
      .finally(() => { if (active) setAccountLoading(false) })
    return () => { active = false }
  }, [user])

  useEffect(() => {
    const meta = user?.user_metadata || {}
    const avatar = meta.avatar_url || meta.picture || ''
    setProfileAvatar(typeof avatar === 'string' ? avatar : '')
  }, [user])

  const saveAddress = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!user || saving) return
    setSaving(true)
    setAddressNotice('')
    try {
      const payload = { street: addressData.rua.trim(), number: addressData.numero.trim(), complement: addressData.complemento.trim(), neighborhood: addressData.bairro.trim(), city: addressData.cidade.trim(), state: addressData.estado.trim().toUpperCase(), zip_code: addressData.cep.trim() }
      if (addressId) {
        if (!await updateAddress(addressId, user.id, payload)) throw new Error('save')
      } else {
        const saved = await createAddress({ ...payload, user_id: user.id, label: 'Entrega', is_default: false })
        if (!saved) throw new Error('save')
        setAddressId(saved.id)
      }
      setEditingAddress(false)
      setAddressNotice('Endereço salvo na sua conta.')
    } catch { setAddressNotice('Não foi possível salvar. Seus dados continuam no formulário para tentar novamente.') }
    finally { setSaving(false) }
  }

  // Estado de segurança
  const [securityData, setSecurityData] = useState({
    senhaAtual: '',
    novaSenha: '',
    confirmarSenha: '',
  })
  const [showSecurityPasswords, setShowSecurityPasswords] = useState(false)

  const [savedSuccess, setSavedSuccess] = useState(false)

  const handleLogout = async () => {
    try {
      await signOut()
    } catch {
      // ignore
    }
    navigate('/')
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    setSavedSuccess(true)
    setTimeout(() => {
      setSavedSuccess(false)
      setActiveModal(null)
    }, 1200)
  }

  const [digitalItems, setDigitalItems] = useState<Array<{
    id: string
    title: string
    sku?: string
    image?: string
    orderNumber: string
    date: string
    downloadUrl?: string
    status: string
  }>>([])
  const [loadingDownloads, setLoadingDownloads] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoadingDownloads(true)

    const fetchDownloads = async () => {
      try {
        const found: typeof digitalItems = []

        // 1. Verifica pedidos recentes no localStorage
        try {
          const recent = localStorage.getItem('tambli_recent_digital_order') || localStorage.getItem('teknix_recent_digital_order')
          if (recent) {
            const parsed = JSON.parse(recent)
            for (const it of (parsed.items || [])) {
              found.push({
                id: it.id || 'rec-1',
                title: it.name || 'Produto Digital Tambli',
                sku: it.sku || 'DIGITAL',
                image: it.image || '',
                orderNumber: parsed.orderNumber || '#TK-DIGITAL',
                date: parsed.date ? new Date(parsed.date).toLocaleDateString('pt-BR') : 'Hoje',
                downloadUrl: it.digital_download_url || it.download_url || '#',
                status: 'Disponível para download'
              })
            }
          }
        } catch {}

        // 2. Busca do Supabase se o usuário estiver logado
        if (user) {
          const orders: DbOrder[] = await getOrdersByUserId(user.id)
          for (const o of (orders || [])) {
            for (const it of (o.items || [])) {
              const isDig = it.is_digital ||
                String(it.product_name || '').toLowerCase().includes('digital') ||
                String(it.product_name || '').toLowerCase().includes('serviço') ||
                String(o.shipping_method || '').toLowerCase().includes('digital')
              if (isDig) {
                if (!found.some(f => f.orderNumber === o.order_number && f.title === it.product_name)) {
                  found.push({
                    id: it.id,
                    title: it.product_name || 'Produto Digital',
                    sku: it.product_sku || '',
                    image: it.product_image || '',
                    orderNumber: o.order_number || o.id,
                    date: o.created_at ? new Date(o.created_at).toLocaleDateString('pt-BR') : 'Recente',
                    downloadUrl: it.download_url || '#',
                    status: 'Disponível para download'
                  })
                }
              }
            }
          }
        }

        if (active) {
          setDigitalItems(found)
        }
      } catch (err) {
        console.warn('[Account] Erro ao carregar downloads:', err)
      } finally {
        if (active) setLoadingDownloads(false)
      }
    }

    fetchDownloads()
    return () => { active = false }
  }, [user])

  const handleDownloadFile = (item: typeof digitalItems[0]) => {
    setDownloadingId(item.id)
    setTimeout(() => {
      setDownloadingId(null)
      if (item.downloadUrl && item.downloadUrl !== '#') {
        window.open(item.downloadUrl, '_blank')
      } else {
        const element = document.createElement('a')
        const file = new Blob([
          `Tambli - PRODUTO DIGITAL ADQUIRIDO\n\n` +
          `Produto: ${item.title}\n` +
          `Código / SKU: ${item.sku}\n` +
          `Pedido: ${item.orderNumber}\n` +
          `Data da compra: ${item.date}\n` +
          `Status: Licenciado e ativado com sucesso.\n\n` +
          `Acesso aos arquivos e atualizações disponível na sua conta Tambli.\n` +
          `Suporte técnico: sac@teknix.com.br\n` +
          `WhatsApp: +55 (11) 92050-5472\n`
        ], { type: 'text/plain' })
        element.href = URL.createObjectURL(file)
        element.download = `${item.title.replace(/\s+/g, '_')}_Acesso_Tambli.txt`
        document.body.appendChild(element)
        element.click()
        document.body.removeChild(element)
      }
    }, 600)
  }

  if (authLoading || accountLoading) {
    return (
      <div className="account-loading-overlay" role="status" aria-live="polite" aria-label="Carregando sua conta">
        <div className="account-loading-overlay__content">
          <TambliLoader compact active size={88} />
          <p>Carregando sua conta...</p>
        </div>
      </div>
    )
  }
  if (!user) return <Navigate to={`/login?redirect=${encodeURIComponent(pathname || '/conta')}`} replace />
  if (accountError) return <div className="cb-account-wrapper" role="alert">{accountError} <Link to="/conta">Voltar à conta</Link></div>

  const userInitials = (profileName || user.email || 'T')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p: string) => p[0]?.toUpperCase() || '')
    .join('') || 'T'

  return (
    <div className={`cb-account-wrapper ${isOverview ? 'tkn-account-hub-layout' : ''}`}>
      {/* ── NAVEGAÇÃO LATERAL (EXIBIDA APENAS EM SUB-PÁGINAS INTERNAS) ── */}
      {!isOverview && (
      <aside className="cb-account-sidebar">
        <div className="cb-account-greeting" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <div
              className="cb-profile-avatar"
              aria-hidden="true"
              style={{ width: 56, height: 56, fontSize: 18 }}
            >
              {user?.user_metadata?.avatar_url ? (
                <img src={user.user_metadata.avatar_url} alt={profileName} />
              ) : (
                userInitials
              )}
            </div>
            {(user?.email_confirmed_at || user?.user_metadata?.email_verified) && (
              <span
                title="Conta verificada"
                style={{
                  position: 'absolute',
                  bottom: -2,
                  right: -2,
                  width: 22,
                  height: 22,
                  borderRadius: '999px',
                  background: '#ffffff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <svg width="19" height="19" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" aria-label="Conta verificada">
                  <path fill="#2F9BEF" d="M36 5 L29 16 L17 17 L16 29 L6 36 L11 47 L6 59 L16 66 L17 78 L29 79 L36 89 L47 84 L59 89 L66 79 L78 78 L79 66 L89 59 L84 48 L89 36 L79 29 L78 17 L66 16 L59 5 L48 11 Z" />
                  <path d="M31 48 L42 59 L64 37" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="square" strokeLinejoin="miter" />
                </svg>
              </span>
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <Editable as="p" widgetId="account-1" className="cb-account-greeting-prefix">Boas-vindas,</Editable>
            <Editable content={{}} as="h2" widgetId="account-2" className="cb-account-greeting-name">{profileName}</Editable>
          </div>
        </div>

        <nav className="cb-account-nav-list" aria-label="Minha conta">
          <Link to="/pedidos" className="cb-account-nav-item" onClick={beginSectionTransition}>
            <span className="cb-account-nav-icon">
              {/* Ícone Caixa */}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                <line x1="12" y1="22.08" x2="12" y2="12" />
              </svg>
            </span>
            <span>Meus pedidos</span>
          </Link>


<Link to="/conta/enderecos" className="cb-account-nav-item" onClick={beginSectionTransition}>
            <span className="cb-account-nav-icon">
              {/* Ícone Localização */}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
            </span>
            <span>Endereços</span>
          </Link>

<Link to="/conta/dados-cadastrais" className="cb-account-nav-item" onClick={beginSectionTransition}>
            <span className="cb-account-nav-icon">
              {/* Ícone Usuário */}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </span>
            <span>Dados cadastrais</span>
          </Link>



          <Link to="/salvos" className="cb-account-nav-item" onClick={beginSectionTransition}>
            <span className="cb-account-nav-icon">
              {/* Ícone Presente */}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 12 20 22 4 22 4 12" />
                <rect x="2" y="7" width="20" height="5" />
                <line x1="12" y1="22" x2="12" y2="7" />
                <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
                <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
              </svg>
            </span>
            <span>Lista de presentes</span>
          </Link>

<Link to="/conta/seguranca" className="cb-account-nav-item" onClick={beginSectionTransition}>
            <span className="cb-account-nav-icon">
              {/* Ícone Cadeado */}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </span>
            <span>Segurança</span>
          </Link>

<Link to="/conta/garantias" className="cb-account-nav-item" onClick={beginSectionTransition}>
            <span className="cb-account-nav-icon">
              {/* Ícone Escudo */}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </span>
            <span>Garantias e seguros</span>
          </Link>

          <Link to="/conta/downloads" className={`cb-account-nav-item ${pathname === '/conta/downloads' ? 'is-active' : ''}`} onClick={beginSectionTransition}>
            <span className="cb-account-nav-icon">
              <Download size={19} />
            </span>
            <span>Downloads e Digitais</span>
          </Link>

          <a
            href="https://wa.me/5511920505472?text=Ol%C3%A1,%20gostaria%20de%20atendimento%20TEKNIX"
            target="_blank"
            rel="noreferrer"
            className="cb-account-nav-item"
          >
            <span className="cb-account-nav-icon">
              {/* Ícone WhatsApp */}
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.711 2.598 2.664-.699c.97.53 1.871.815 2.796.815 3.183 0 5.769-2.586 5.77-5.766.001-3.181-2.585-5.769-5.77-5.769zm3.376 8.21c-.144.405-.837.774-1.17.824-.312.045-.694.075-2.023-.474-1.697-.703-2.766-2.451-2.85-2.564-.084-.112-.686-.913-.686-1.741 0-.829.434-1.237.588-1.405.155-.168.337-.21.45-.21.112 0 .225.001.324.006.104.005.244-.04.382.291.144.344.492 1.2.535 1.287.043.088.072.19.014.303-.058.112-.087.183-.173.283-.087.1-.183.224-.261.3-.087.085-.178.177-.077.35.101.173.45 1.08 1.155 1.706.911.81 1.68 1.06 1.919 1.178.239.118.379.099.521-.065.141-.164.606-.706.768-.948.162-.242.324-.202.544-.121.22.08 1.393.657 1.632.776.239.119.398.178.456.277.058.1.058.577-.086.982z" />
              </svg>
            </span>
            <span>Me Chama no Zap</span>
          </a>
        </nav>

        <div className="cb-account-logout-wrap">
          <button type="button" className="cb-account-logout-btn" onClick={handleLogout}>
            Desconectar
          </button>
        </div>
      </aside>
      )}

      {/* ── HUB PRINCIPAL DA CONTA (DIAGRAMAÇÃO EDITORIAL ASSIMÉTRICA — UNSLOP TAMBLI) ── */}
      {isOverview && <Editable content={{}} as="section" widgetId="account-3" className="tkn-account-hub" aria-labelledby="account-title">
        <div className="tkn-account-editorial-grid">
          {/* LINHA 1 — ESQUERDA (5 COLS): CARTÃO PASSAPORTE TAMBLI (ONE BRIGHT ELEMENT) */}
          <header className="tkn-passport-card">
            <div className="tkn-passport-top">
              <div className="tkn-passport-avatar" style={{ position: 'relative' }} aria-hidden="true">
                {userInitials}
                {(user?.email_confirmed_at || user?.user_metadata?.email_verified) && (
                  <span
                    title="Conta verificada"
                    style={{
                      position: 'absolute',
                      bottom: -3,
                      right: -3,
                      width: 22,
                      height: 22,
                      borderRadius: '999px',
                      background: '#1D5EFF',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <svg width="19" height="19" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" aria-label="Conta verificada">
                      <path fill="#2F9BEF" d="M36 5 L29 16 L17 17 L16 29 L6 36 L11 47 L6 59 L16 66 L17 78 L29 79 L36 89 L47 84 L59 89 L66 79 L78 78 L79 66 L89 59 L84 48 L89 36 L79 29 L78 17 L66 16 L59 5 L48 11 Z" />
                      <path d="M31 48 L42 59 L64 37" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="square" strokeLinejoin="miter" />
                    </svg>
                  </span>
                )}
              </div>
              <span className="tkn-passport-status">
                <span className="tkn-passport-dot" aria-hidden="true" />
                Conta verificada
              </span>
            </div>
            <div className="tkn-passport-body">
              <Editable as="h1" widgetId="account-4" id="account-title" className="tkn-passport-name">{profileName}</Editable>
              <Editable as="p" widgetId="account-5" className="tkn-passport-email">{user.email || 'Conta Tambli'}</Editable>
            </div>
            <div className="tkn-passport-footer">
              <span className="tkn-passport-brand">Tambli ID</span>
              <button type="button" className="tkn-passport-logout" onClick={handleLogout}>
                Sair
              </button>
            </div>
          </header>

          {/* LINHA 1 — DIREITA (7 COLS): CARD FEATURED MEUS PEDIDOS */}
          <Link to="/pedidos" className="tkn-bento-card tkn-bento-featured">
            <div className="tkn-bento-head">
              <div className="tkn-bento-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                  <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                  <line x1="12" y1="22.08" x2="12" y2="12" />
                </svg>
              </div>
              <span className="tkn-bento-index">01</span>
            </div>
            <div className="tkn-bento-featured-copy">
              <Editable as="h3" widgetId="account-6" className="tkn-bento-title tkn-bento-title--lg">Meus pedidos</Editable>
              <Editable as="p" widgetId="account-7" className="tkn-bento-desc">Acompanhe entregas em tempo real, notas fiscais e todo o histórico de compras.</Editable>
            </div>
            <div className="tkn-bento-cta">
              <span>Acompanhar entregas</span>
              <span className="tkn-bento-arrow" aria-hidden="true">→</span>
            </div>
          </Link>

          {/* LINHA 2 (4 + 4 + 4 COLS) */}
          <Link to="/conta/dados-cadastrais" className="tkn-bento-card tkn-bento-col-4">
            <div className="tkn-bento-head">
              <div className="tkn-bento-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </div>
              <span className="tkn-bento-index">02</span>
            </div>
            <Editable as="h3" widgetId="account-8" className="tkn-bento-title">Dados cadastrais</Editable>
            <Editable as="p" widgetId="account-9" className="tkn-bento-desc">Nome, documento, telefone e informações da conta.</Editable>
          </Link>

          <Link to="/conta/enderecos" className="tkn-bento-card tkn-bento-col-4">
            <div className="tkn-bento-head">
              <div className="tkn-bento-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
              </div>
              <span className="tkn-bento-index">03</span>
            </div>
            <Editable as="h3" widgetId="account-10" className="tkn-bento-title">Endereços</Editable>
            <Editable as="p" widgetId="account-11" className="tkn-bento-desc">Cadastre ou altere seus endereços de entrega.</Editable>
          </Link>

          <Link to="/conta/seguranca" className="tkn-bento-card tkn-bento-col-4">
            <div className="tkn-bento-head">
              <div className="tkn-bento-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </div>
              <span className="tkn-bento-index">04</span>
            </div>
            <Editable as="h3" widgetId="account-12" className="tkn-bento-title">Segurança</Editable>
            <Editable as="p" widgetId="account-13" className="tkn-bento-desc">Senha, sessões ativas e proteção de acesso.</Editable>
          </Link>

          {/* LINHA 3 (7 + 5 COLS) */}
          <Link to="/conta/downloads" className="tkn-bento-card tkn-bento-col-7">
            <div className="tkn-bento-head">
              <div className="tkn-bento-icon is-green">
                <Download size={18} strokeWidth={1.75} />
              </div>
              <div className="tkn-bento-head-right">
                <span className="tkn-bento-pill">Acesso imediato</span>
                <span className="tkn-bento-index">05</span>
              </div>
            </div>
            <h3 className="tkn-bento-title">Downloads e digitais</h3>
            <p className="tkn-bento-desc">Arquivos, softwares, apostilas e licenças adquiridas disponíveis a qualquer momento.</p>
          </Link>

          <Link to="/itens-salvos" className="tkn-bento-card tkn-bento-col-5">
            <div className="tkn-bento-head">
              <div className="tkn-bento-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
              </div>
              <span className="tkn-bento-index">06</span>
            </div>
            <h3 className="tkn-bento-title">Itens salvos</h3>
            <p className="tkn-bento-desc">Seus produtos favoritos reunidos em um só lugar.</p>
          </Link>
        </div>
      </Editable>}

      {!isOverview && <Editable content={{}} as="section" widgetId="account-17" className="cb-account-detail">
        <Link to="/conta" className="cb-account-back">← Voltar para minha conta</Link>
        {pathname === '/conta/lojas-fisicas' && <div className="cb-account-detail-content cb-account-legacy-help">
          <Editable as="h1" widgetId="account-18" className="cb-account-main-title">Meus pedidos lojas físicas</Editable>
          <Editable as="p" widgetId="account-19">Para consultar uma compra feita em loja física, fale com nossa equipe e tenha o número do pedido ou comprovante em mãos.</Editable>
          <Link className="cb-account-support-btn" to="/contato">Consultar uma compra</Link>
        </div>}
        {pathname === '/conta/garantias' && <>
          <Editable as="h1" widgetId="account-20" className="cb-account-main-title">Garantias e seguros</Editable>
          <Editable as="p" widgetId="account-21">Precisa de suporte para um produto? Consulte seu pedido ou entre em contato com nossa equipe para receber orientação.</Editable>
          <div className="cb-modal-actions">
            <Link className="cb-account-support-btn" to="/pedidos">Ver meus pedidos</Link>
            <Link className="cb-account-support-btn" to="/contato">Falar com atendimento</Link>
          </div>
        </>}

      {/* ── MODAL: DADOS CADASTRAIS ── */}
      {activeModal === 'cadastro' && (
        <div className="cb-account-detail-content">
        <div className="cb-account-form-panel cb-account-support-panel">
            <div className="cb-modal-header">
              <div className="cb-profile-heading">
                <label className="cb-profile-avatar-upload" title="Alterar foto de perfil">
                  <span className="cb-profile-avatar">{profileAvatar ? <Editable as="img" widgetId="account-22" src={profileAvatar} alt="Foto de perfil" /> : profileInitials}</span>
                  <span className="cb-profile-avatar-action">{uploadingAvatar ? 'Enviando' : 'Alterar foto'}</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleAvatarChange} disabled={uploadingAvatar} />
                </label>
                <div>
                <Editable as="h1" widgetId="account-23" className="cb-account-main-title">Dados cadastrais</Editable>
                <Editable as="p" widgetId="account-24" className="cb-profile-intro">Suas informações pessoais, sempre à mão.</Editable>
                </div>
              </div>
              {!editingProfile && <button type="button" className="cb-account-support-btn" onClick={startEditingProfile}>Editar dados</button>}
            </div>

            {profileNotice && <Editable content={{}} as="p" widgetId="account-25" className="cb-profile-notice" role="status">{profileNotice}</Editable>}
            {!editingProfile ? <dl className="cb-profile-summary">
              <div><dt>Nome completo</dt><dd>{cadastroData.nome || 'Não informado'}</dd></div>
              <div><dt>CPF</dt><dd>{cadastroData.cpf || 'Não informado'}</dd></div>
              <div><dt>E-mail</dt><dd>{cadastroData.email || 'Não informado'}</dd></div>
              <div><dt>Telefone celular</dt><dd>{cadastroData.telefone || 'Não informado'}</dd></div>
            </dl> : <form onSubmit={saveProfile} className="cb-modal-form">
              <Editable as="p" widgetId="account-26" className="cb-profile-notice">O e-mail de acesso e o documento não são alterados neste formulário.</Editable>
              <div className="cb-form-group">
                <label htmlFor="profile-name">Nome Completo</label>
                <input
                  id="profile-name"
                  type="text"
                  className="cb-form-input"
                  value={cadastroData.nome}
                  onChange={(e) => setCadastroData({ ...cadastroData, nome: e.target.value })}
                  required
                />
              </div>

              <div className="cb-form-group">
                <label htmlFor="profile-cpf">CPF</label>
                <input
                  id="profile-cpf"
                  type="text"
                  className="cb-form-input"
                  value={cadastroData.cpf}
                  disabled
                />
              </div>

              <div className="cb-form-group">
                <label htmlFor="profile-email">E-mail</label>
                <input
                  id="profile-email"
                  readOnly
                  type="email"
                  className="cb-form-input"
                  value={cadastroData.email}
                  onChange={(e) => setCadastroData({ ...cadastroData, email: e.target.value })}
                  required
                />
              </div>

              <div className="cb-form-group">
                <label htmlFor="profile-phone">Telefone Celular</label>
                <input
                  id="profile-phone"
                  type="text"
                  className="cb-form-input"
                  value={cadastroData.telefone}
                  onChange={(e) => setCadastroData({ ...cadastroData, telefone: e.target.value })}
                  required
                />
              </div>

              {savedSuccess && (
                <Editable as="p" widgetId="account-27" style={{ color: '#047857', fontWeight: 'var(--tkn-weight-medium)', margin: 0 }}>
                  ✓ Dados atualizados com sucesso!
                </Editable>
              )}

              <div className="cb-modal-actions">
                <button type="button" className="cb-btn-cancel" disabled={saving} onClick={cancelEditingProfile}>
                  Cancelar
                </button>
                <button type="submit" className="cb-btn-save" disabled={saving}>
                  Salvar alterações
                </button>
              </div>
            </form>}
          </div>
        </div>
      )}

      {/* ── MODAL: ENDEREÇOS ── */}
      {activeModal === 'enderecos' && (
        <div className="cb-account-detail-content">
        <div className="cb-account-form-panel">
            <div className="cb-modal-header">
              <Editable as="h1" widgetId="account-28" className="cb-account-main-title">Endereço de entrega</Editable>
              {!editingAddress && <button type="button" className="cb-account-support-btn" onClick={() => {
                setAddressSnapshot(addressData)
                setAddressNotice('')
                setEditingAddress(true)
              }}>Editar endereço</button>}
            </div>

            {addressNotice && <Editable content={{}} as="p" widgetId="account-29" className="cb-profile-notice" role="status">{addressNotice}</Editable>}
            {!editingAddress ? <dl className="cb-profile-summary">
              <div><dt>CEP</dt><dd>{addressData.cep}</dd></div>
              <div><dt>Logradouro / Rua</dt><dd>{addressData.rua}</dd></div>
              <div><dt>Número</dt><dd>{addressData.numero}</dd></div>
              <div><dt>Complemento</dt><dd>{addressData.complemento || 'Não informado'}</dd></div>
              <div><dt>Bairro</dt><dd>{addressData.bairro}</dd></div>
              <div><dt>Cidade / Estado</dt><dd>{addressData.cidade} / {addressData.estado}</dd></div>
            </dl> : <form onSubmit={saveAddress} className="cb-modal-form">
              <div className="cb-form-group">
                <label>CEP</label>
                <input
                  type="text"
                  className="cb-form-input"
                  value={addressData.cep}
                  onChange={(e) => setAddressData({ ...addressData, cep: e.target.value })}
                  required
                />
              </div>

              <div className="cb-form-group">
                <label>Logradouro / Rua</label>
                <input
                  type="text"
                  className="cb-form-input"
                  value={addressData.rua}
                  onChange={(e) => setAddressData({ ...addressData, rua: e.target.value })}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '12px' }}>
                <div className="cb-form-group">
                  <label>Número</label>
                  <input
                    type="text"
                    className="cb-form-input"
                    value={addressData.numero}
                    onChange={(e) => setAddressData({ ...addressData, numero: e.target.value })}
                    required
                  />
                </div>
                <div className="cb-form-group">
                  <label>Complemento</label>
                  <input
                    type="text"
                    className="cb-form-input"
                    value={addressData.complemento}
                    onChange={(e) => setAddressData({ ...addressData, complemento: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="cb-form-group">
                  <label>Cidade</label>
                  <input
                    type="text"
                    className="cb-form-input"
                    value={addressData.cidade}
                    onChange={(e) => setAddressData({ ...addressData, cidade: e.target.value })}
                    required
                  />
                </div>
                <div className="cb-form-group">
                  <label>Estado</label>
                  <input
                    type="text"
                    className="cb-form-input"
                    value={addressData.estado}
                    onChange={(e) => setAddressData({ ...addressData, estado: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="cb-form-group">
                <label htmlFor="address-neighborhood">Bairro</label>
                <input id="address-neighborhood" className="cb-form-input" value={addressData.bairro} onChange={(event) => setAddressData({ ...addressData, bairro: event.target.value })} required />
              </div>

              <div className="cb-modal-actions">
                <button type="button" className="cb-btn-cancel" disabled={saving} onClick={() => { setAddressData(addressSnapshot); setEditingAddress(false) }}>
                  Cancelar
                </button>
                <button type="submit" className="cb-btn-save" disabled={saving}>
                  {saving ? 'Salvando…' : 'Salvar endereço'}
                </button>
              </div>
            </form>}
          </div>
        </div>
      )}

      {/* ── MODAL: SEGURANÇA ── */}
      {activeModal === 'seguranca' && (
        <div className="cb-account-detail-content">
        <div className="cb-account-form-panel">
            <div className="cb-modal-header">
              <Editable as="h3" widgetId="account-30">Segurança da Conta</Editable>
              <button
                type="button"
                className="cb-modal-close-btn"
                onClick={() => setActiveModal(null)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="cb-modal-form">
              <div className="cb-form-group cb-password-group">
                <label>Senha Atual</label>
                <input
                  type={showSecurityPasswords ? 'text' : 'password'}
                  className="cb-form-input"
                  value={securityData.senhaAtual}
                  onChange={(e) => setSecurityData({ ...securityData, senhaAtual: e.target.value })}
                  placeholder="••••••••"
                  required
                />
                <button type="button" className="cb-password-toggle" onClick={() => setShowSecurityPasswords(open => !open)} aria-label={showSecurityPasswords ? 'Ocultar senhas' : 'Mostrar senhas'}>{showSecurityPasswords ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </div>

              <div className="cb-form-group cb-password-group">
                <label>Nova Senha</label>
                <input
                  type={showSecurityPasswords ? 'text' : 'password'}
                  className="cb-form-input"
                  value={securityData.novaSenha}
                  onChange={(e) => setSecurityData({ ...securityData, novaSenha: e.target.value })}
                  placeholder="No mínimo 8 caracteres"
                  required
                />
                <button type="button" className="cb-password-toggle" onClick={() => setShowSecurityPasswords(open => !open)} aria-label={showSecurityPasswords ? 'Ocultar senhas' : 'Mostrar senhas'}>{showSecurityPasswords ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </div>

              <div className="cb-form-group cb-password-group">
                <label>Confirmar Nova Senha</label>
                <input
                  type={showSecurityPasswords ? 'text' : 'password'}
                  className="cb-form-input"
                  value={securityData.confirmarSenha}
                  onChange={(e) => setSecurityData({ ...securityData, confirmarSenha: e.target.value })}
                  placeholder="Repita a nova senha"
                  required
                />
                <button type="button" className="cb-password-toggle" onClick={() => setShowSecurityPasswords(open => !open)} aria-label={showSecurityPasswords ? 'Ocultar senhas' : 'Mostrar senhas'}>{showSecurityPasswords ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </div>

              {savedSuccess && (
                <Editable as="p" widgetId="account-31" style={{ color: '#047857', fontWeight: 'var(--tkn-weight-medium)', margin: 0 }}>
                  ✓ Senha atualizada com sucesso!
                </Editable>
              )}

              <div className="cb-modal-actions">
                <button type="button" className="cb-btn-cancel" onClick={() => setActiveModal(null)}>
                  Cancelar
                </button>
                <button type="submit" className="cb-btn-save">
                  Alterar senha
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: ATENDIMENTO ── */}
      {activeModal === 'help' && (
        <div className="cb-account-detail-content">
        <div className="cb-account-form-panel">
            <div className="cb-modal-header">
              <Editable as="h3" widgetId="account-32">Central de Atendimento Tambli</Editable>
              <button
                type="button"
                className="cb-modal-close-btn"
                onClick={() => setActiveModal(null)}
              >
                ✕
              </button>
            </div>

            <div className="cb-account-support-content">
              <Editable as="p" widgetId="account-33" className="cb-account-support-intro">
                Estamos à disposição para te ajudar de segunda a sexta-feira, das 8h30 às 18h.
              </Editable>

              <div className="cb-account-support-contact">
                <Editable as="p" widgetId="account-34" className="cb-account-support-label">
                  📱 WhatsApp
                </Editable>
                <a
                  href="https://wa.me/5511920505472?text=Ol%C3%A1,%20gostaria%20de%20atendimento%20Tambli"
                  target="_blank"
                  rel="noreferrer"
                  className="cb-account-support-value"
                  style={{ color: '#059669', textDecoration: 'none', fontWeight: 600 }}
                >
                  Iniciar atendimento online →
                </a>
              </div>

              <div className="cb-account-support-contact">
                <Editable as="p" widgetId="account-36" className="cb-account-support-label">
                  ✉️ E-mail SAC
                </Editable>
                <Editable as="p" widgetId="account-37" className="cb-account-support-value">
                  sac@teknix.com.br
                </Editable>
              </div>
            </div>

            <div className="cb-modal-actions">
              <button type="button" className="cb-btn-cancel" onClick={() => setActiveModal(null)}>
                Fechar
              </button>
              <a
                href="https://wa.me/5511920505472?text=Ol%C3%A1,%20gostaria%20de%20atendimento%20Tambli"
                target="_blank"
                rel="noreferrer"
                className="cb-btn-save"
                style={{ textDecoration: 'none' }}
              >
                Chamar no WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: DOWNLOADS E PRODUTOS DIGITAIS ── */}
      {(activeModal === 'downloads' || activeModal === 'produtos-digitais') && (
        <div className="cb-account-detail-content">
          <div className="cb-account-form-panel cb-account-support-panel" style={{ maxWidth: 860, width: '100%' }}>
            <div className="cb-modal-header" style={{ alignItems: 'flex-start', borderBottom: '1px solid #f1f5f9', paddingBottom: 18, marginBottom: 20 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                  <div style={{ width: 36, height: 36, borderRadius: 8, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Download size={20} />
                  </div>
                  <h1 className="cb-account-main-title" style={{ margin: 0, fontSize: '1.4rem' }}>
                    Produtos Digitais & Downloads
                  </h1>
                </div>
                <p className="cb-profile-intro" style={{ margin: 0, color: '#64748b' }}>
                  Seus arquivos, softwares e licenças adquiridos na Tambli.
                </p>
              </div>
              <button
                type="button"
                className="cb-modal-close-btn"
                onClick={() => setActiveModal(null)}
                title="Fechar"
              >
                ✕
              </button>
            </div>

            {loadingDownloads ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '48px 0', gap: 10, color: '#64748b' }}>
                <TambliLoader compact active size={20} /> Carregando seus conteúdos digitais...
              </div>
            ) : digitalItems.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {digitalItems.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 18,
                      padding: '18px 20px',
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: 12,
                      boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                      flexWrap: 'wrap'
                    }}
                  >
                    <div style={{
                      width: 64,
                      height: 64,
                      borderRadius: 8,
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      flexShrink: 0
                    }}>
                      {item.image ? (
                        <img src={item.image} alt={item.title} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                      ) : (
                        <Package size={28} style={{ color: '#94a3b8' }} />
                      )}
                    </div>

                    <div style={{ flex: '1 1 240px', minWidth: 200 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.72rem', background: '#ecfdf5', color: '#059669', fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                          ✓ Acesso Liberado
                        </span>
                        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                          Pedido {item.orderNumber} • {item.date}
                        </span>
                      </div>
                      <strong style={{ fontSize: '1rem', color: '#0f172a', display: 'block', marginBottom: 2 }}>
                        {item.title}
                      </strong>
                      <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                        Código / SKU: {item.sku || 'DIGITAL'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0, marginLeft: 'auto' }}>
                      <button
                        type="button"
                        onClick={() => handleDownloadFile(item)}
                        disabled={downloadingId === item.id}
                        className="cb-btn-save"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '10px 18px',
                          fontSize: '0.88rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        {downloadingId === item.id ? (
                          <>
                            <TambliLoader compact active size={16} />
                            <span>Baixando…</span>
                          </>
                        ) : (
                          <>
                            <Download size={16} />
                            <span>Baixar arquivo</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{
                textAlign: 'center',
                padding: '40px 24px',
                background: '#f4f4f4',
                border: '1.5px dashed #d1d5db',
                borderRadius: 12
              }}>
                <div style={{
                  width: 48,
                  height: 48,
                  borderRadius: '50%',
                  background: '#ffffff',
                  color: '#94a3b8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 14px'
                }}>
                  <Download size={22} />
                </div>
                <h3 style={{ fontSize: '1rem', color: '#1e293b', fontWeight: 700, margin: '0 0 6px 0' }}>
                  Nenhum produto digital encontrado
                </h3>
                <p style={{ fontSize: '0.82rem', color: '#94a3b8', maxWidth: 340, margin: '0 auto', lineHeight: 1.45 }}>
                  Compre na loja e seus downloads aparecerão aqui.
                </p>
              </div>
            )}

            <div className="cb-modal-actions" style={{ marginTop: 24, borderTop: '1px solid #f1f5f9', paddingTop: 16 }}>
              <button type="button" className="cb-btn-cancel" onClick={() => setActiveModal(null)}>
                Voltar para minha conta
              </button>
            </div>
          </div>
        </div>
      )}
      </Editable>}
      {isSectionTransitioning && (
        <div className="account-section-transition" role="status" aria-live="polite" aria-label="Carregando seção da conta">
          <TambliLoader compact active size={80} duration={520} />
        </div>
      )}
    </div>
  )
}
