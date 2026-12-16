import SiteStandards from './components/page-widgets/SiteStandards'
import PageScope from './components/page-widgets/PageScope'
import EditableFlow from './components/page-widgets/EditableFlow'
import { Editable } from './components/page-widgets/PageWidgets'
import WidgetPreview from './pages/WidgetPreview'
import { Routes, Route, useLocation, Navigate, useParams } from 'react-router-dom'
import { AuthProvider } from './hooks/useAuth'
import { CartProvider } from './context/CartContext'
import { FavoritesProvider } from './context/FavoritesContext'
import { CompareProvider } from './context/CompareContext'
import { useEffect, useState, type ReactNode } from 'react'

import Contact from './pages/Contact'
import PagePreview from './pages/PagePreview'
import Home from './pages/Home'
import Login from './pages/Login'
import DefinirSenha from './pages/DefinirSenha'
import Register from './pages/Register'
import ForgotPassword from './pages/ForgotPassword'
import AuthCallback from './pages/AuthCallback'
import OrdersList from './pages/OrdersList'
import OrderLookup from './pages/OrderLookup'
import SavedItems from './pages/SavedItems'
import Bag from './pages/Bag'
import Checkout from './pages/Checkout'
import OrderConfirmedPage from './pages/OrderConfirmed'
import Product from './pages/Product'
import SearchResults from './pages/SearchResults'
import CategoryPage from './pages/CategoryPage'
import DynamicPage from './pages/DynamicPage'
import ComparePage from './pages/ComparePage'
import Account from './pages/Account'
import Blog from './pages/Blog'
import News from './pages/News'
import NewsAbout from './pages/NewsAbout'
import NewsEcosystem from './pages/NewsEcosystem'
import NewsInvestors from './pages/NewsInvestors'
import NewsSustainability from './pages/NewsSustainability'
import NewsArticle from './pages/NewsArticle'
import NewsIndex from './pages/NewsIndex'
import HelpCenter from './pages/HelpCenter'
import HelpTopic from './pages/HelpTopic'
import LegalPage from './pages/LegalPage'
import EmailPreview from './pages/EmailPreview'
import MelhorEnvioTest from './pages/MelhorEnvioTest'
import SitemapPage from './pages/SitemapPage'
import MerchantFeedPage from './pages/MerchantFeedPage'
import BrandPage from './pages/BrandPage'
import StorePage from './pages/StorePage'
import './App.css'

import TambliHeader from './components/TambliHeader'
import TambliFooter from './components/TambliFooter'
import CartTray from './components/CartTray'
import CompareTray from './components/CompareTray'
import WhatsAppFloat from './components/WhatsAppFloat'
import { Ads } from './components/Ads'
import CookieNotice from './components/CookieNotice'
import NewsHeader from './components/NewsHeader'
import ProtectedRoute from './components/ProtectedRoute'
import { useAuth } from './hooks/useAuth'
import TambliLoader from './components/TambliLoader'

function NativePageCanvas({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()
  const pageKey = pathname.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home'
  return (
    <EditableFlow id={`page-canvas-${pageKey}`} label={`Estrutura da página ${pathname}`} compact>
      <Editable
        as="div"
        widgetId={`page:${pageKey}:content`}
        label="Conteúdo original da página"
        widgetType="container"
        editorKind="container"
        renderContent={false}
        style={{ display: 'contents' }}
      >
        {children}
      </Editable>
    </EditableFlow>
  )
}

/** Feedback imediato para toda navegação interna, antes que a nova rota termine de montar. */
function GlobalNavigationLoader({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [isNavigating, setIsNavigating] = useState(false)

  useEffect(() => {
    if (!isNavigating) return
    const timer = window.setTimeout(() => setIsNavigating(false), 620)
    return () => window.clearTimeout(timer)
  }, [isNavigating, pathname])

  const handleLinkCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

    const anchor = (event.target as Element | null)?.closest('a[href]') as HTMLAnchorElement | null
    if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return

    const href = anchor.getAttribute('href')
    if (!href || href.startsWith('#') || /^(mailto:|tel:)/.test(href)) return

    const destination = new URL(href, window.location.href)
    if (destination.origin !== window.location.origin || destination.pathname === pathname) return

    setIsNavigating(true)
  }

  return (
    <div className="site-navigation-loader-root" onClickCapture={handleLinkCapture}>
      {children}
      {isNavigating && (
        <div className="site-navigation-loader" role="status" aria-live="polite" aria-label="Carregando página">
          <TambliLoader compact active size={84} duration={520} />
        </div>
      )}
    </div>
  )
}

export function SiteLayout({ children, hideHeader, hideFooter }: { children: React.ReactNode; hideHeader?: boolean; hideFooter?: boolean }) {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const isBlog = pathname.startsWith('/blog')
  const isHelp = pathname === '/ajuda' || pathname === '/ajuda/' || pathname.startsWith('/ajuda/') || pathname.startsWith('/legal/')
  const loggedUserName = user ? String(user.user_metadata?.first_name || user.user_metadata?.name || user.email?.split('@')[0] || 'Cliente').split(' ')[0] : undefined
  return (
    <div className={`site-layout-wrapper${isHelp ? ' help-layout' : ''}`} style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {!hideHeader && !isHelp && <Ads position="promo-bar" />}
      {!hideHeader && (isHelp ? <NewsHeader activePage="" hideMenu loggedUserName={loggedUserName} /> : <TambliHeader />)}
      {!hideHeader && !isHelp && <Ads position="global-header" />}
      {isBlog && <Ads position="blog-header" />}
      <main style={{ flex: '1 0 auto' }}>
        <NativePageCanvas>{children}</NativePageCanvas>
      </main>
      {isBlog && <Ads position="blog-middle" />}
      {isBlog && <Ads position="blog-footer" />}
      {!hideFooter && <Ads position="global-footer" />}
      {!hideFooter && <TambliFooter />}
      {pathname !== '/sacola' && !isHelp && <CartTray />}
      <CompareTray />
      <WhatsAppFloat />
    </div>
  )
}

function LegacyProductRedirect() {
  const { slug = '' } = useParams()
  return <Navigate to={`/${encodeURIComponent(slug)}`} replace />
}

function CheckoutEntryTransition() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    // A assinatura Tambli deve nascer uma única vez — sem repetir como spinner.
    const timer = window.setTimeout(() => setReady(true), 4000)
    return () => window.clearTimeout(timer)
  }, [])

  if (!ready) {
    return (
      <div className="checkout-entry-transition" role="status" aria-live="polite">
        <div className="checkout-entry-transition__content">
          <strong>Preparando tudo para sua compra</strong>
          <TambliLoader compact duration={3850} />
        </div>
      </div>
    )
  }

  return <NativePageCanvas><Checkout /></NativePageCanvas>
}


function App() {
  const { pathname } = useLocation()
  const isNewsHost = typeof window !== 'undefined' && window.location.hostname.startsWith('news.')
  const isNewsRoute = pathname.startsWith('/news') || pathname.startsWith('/blog') || pathname === '/noticias' || pathname === '/sobre' || pathname === '/sobre-nos' || pathname === '/quem-somos' || pathname === '/nosso-ecossistema'
  if (isNewsHost || isNewsRoute) {
    if (pathname === '/noticias') return <NewsIndex />
    if (pathname.startsWith('/blog/')) return <NewsArticle />
    if (pathname === '/news/sobre-nos' || pathname === '/news/sobrenos' || pathname === '/news/acercade' || pathname === '/sobre' || pathname === '/sobre-nos' || pathname === '/quem-somos') return <NewsAbout />
    if (pathname === '/news/nosso-ecossistema' || pathname === '/news/nuestro-ecosistema' || pathname === '/nosso-ecossistema') return <NewsEcosystem />
    if (pathname === '/news/investidores' || pathname === '/news/inversores') return <NewsInvestors />
    if (pathname === '/news/sustentabilidade' || pathname === '/news/sustentabilidad') return <NewsSustainability />
    return <News />
  }

  const hostname = typeof window !== 'undefined' ? window.location.hostname : ''
  const isPlayHost = hostname.startsWith('play.') || hostname === 'play.tambli.com.br' || hostname === 'play.tamblibrasil.com.br' || hostname === 'play.teknixbrasil.com.br'
  const isMainProdSite = hostname === 'tambli.com.br' || hostname === 'www.tambli.com.br' || hostname === 'tamblibrasil.com.br' || hostname === 'www.tamblibrasil.com.br' || hostname === 'teknixbrasil.com.br' || hostname === 'www.teknixbrasil.com.br'
  const officialPlayDomain = 'https://play.tambli.com.br'
  const officialMainDomain = 'https://tambli.com.br'

  // Em ambiente local (porta 5173), redireciona qualquer /checkout para o domínio do Tambli Play (porta 5176) SEM "/checkout" na URL
  if (
    typeof window !== 'undefined' &&
    (hostname === 'localhost' || hostname === '127.0.0.1') &&
    window.location.port === '5173' &&
    pathname.startsWith('/checkout') &&
    window.self === window.top
  ) {
    const rawCode = pathname.replace(/^\/checkout\/?/, '')
    const targetUrl = rawCode
      ? `http://localhost:5176/${rawCode}${window.location.search}`
      : `http://localhost:5176/${window.location.search}`
    window.location.replace(targetUrl)
    return null
  }

  // Redirecionamento de produção do site oficial para o domínio oficial de checkout play.*
  if (isMainProdSite) {
    if (pathname.startsWith('/checkout')) {
      const rawCode = pathname.replace(/^\/checkout\/?/, '')
      const targetUrl = rawCode ? `${officialPlayDomain}/${rawCode}` : `${officialPlayDomain}/`
      window.location.replace(targetUrl)
      return null
    }

    const cleanPath = pathname.replace(/^\/+|\/+$/g, '')
    // Se for um código numérico de sessão de sacola/checkout (ex: 998904892 ou 049034384083)
    if (/^\d{6,14}$/.test(cleanPath)) {
      window.location.replace(`${officialPlayDomain}/${cleanPath}${window.location.search}`)
      return null
    }
  }

  // Em desenvolvimento local: se acessar /998904892 diretamente, encaminha para /checkout/998904892
  if (!isPlayHost && !isMainProdSite) {
    const cleanPath = pathname.replace(/^\/+|\/+$/g, '')
    if (/^\d{6,14}$/.test(cleanPath)) {
      return <Navigate to={`/checkout/${cleanPath}${window.location.search}`} replace />
    }
  }

  // Suporte nativo ao domínio oficial de checkout play.teknixbrasil.com.br
  if (isPlayHost) {
    // Se o usuário tentar navegar no domínio play para páginas comuns do site oficial,
    // redireciona imediatamente para o site oficial teknixbrasil.com.br para não manter play na URL.
    // NOTA: /sacola e /carrinho no domínio play são fluxos de checkout e NÃO devem sair do play!
    const siteExitRoutes = ['/conta', '/pedidos', '/buscar-pedido', '/salvos', '/itens-salvos', '/login', '/cadastro', '/ajuda', '/contato', '/produtos', '/noticias', '/blog']
    const isExit = siteExitRoutes.some(r => pathname === r || pathname.startsWith(r + '/'))
    if (isExit) {
      window.location.replace(`${officialMainDomain}${pathname}`)
      return null
    }

    // No domínio play, o termo "/checkout" é estritamente proibido na URL
    if (pathname.startsWith('/checkout')) {
      const cleanCode = pathname.replace(/^\/checkout\/?/, '')
      return <Navigate to={cleanCode ? `/${cleanCode}` : '/'} replace />
    }

    return (
      <AuthProvider>
        <CartProvider>
          <FavoritesProvider>
            <CompareProvider>
              <CookieNotice />
              <SiteStandards>
                <PageScope key={pathname} path={pathname}>
                  <Routes>
                    <Route path="/" element={<NativePageCanvas><Checkout /></NativePageCanvas>} />
                    <Route path="/:code" element={<NativePageCanvas><Checkout /></NativePageCanvas>} />
                    <Route path="*" element={<NativePageCanvas><Checkout /></NativePageCanvas>} />
                  </Routes>
                </PageScope>
              </SiteStandards>
            </CompareProvider>
          </FavoritesProvider>
        </CartProvider>
      </AuthProvider>
    )
  }

  // Se o Site estiver dentro do iframe do Tambli Play e sair de /checkout (ex: clicou no logo para ir à Home ou Sacola),
  // avisa o Play via postMessage (cross-origin safe) para redirecionar a janela principal para o Site (5173 / tambli.com.br).
  if (
    typeof window !== 'undefined' &&
    window.self !== window.top &&
    !pathname.startsWith('/checkout') &&
    !pathname.startsWith('/preview')
  ) {
    try {
      window.parent.postMessage({ type: 'TAMBLI_PLAY_EXIT', url: window.location.href }, '*')
      window.top!.location.href = window.location.href
    } catch {
      // postMessage já disparou o redirecionamento cross-origin no Tambli Play
    }
    return null
  }

  return (
    <AuthProvider>
      <CartProvider>
        <FavoritesProvider>
          <CompareProvider>
            <CookieNotice />
            <GlobalNavigationLoader><SiteStandards><PageScope key={pathname} path={pathname}><Routes>
              {/* Ambiente privado de homologação, fora do layout e da navegação pública. */}
              <Route path="/integracoes/melhor-envio/teste" element={<MelhorEnvioTest />} />
              <Route path="/preview/:id" element={<SiteLayout><PagePreview /></SiteLayout>} />
              {/* Sitemaps XML dinâmicos e modulares */}
              <Route path="/sitemap.xml" element={<SitemapPage />} />
              <Route path="/sitemap-products.xml" element={<SitemapPage />} />
              <Route path="/sitemap-categories.xml" element={<SitemapPage />} />
              <Route path="/sitemap-brands.xml" element={<SitemapPage />} />
              <Route path="/sitemap-stores.xml" element={<SitemapPage />} />
              <Route path="/sitemap-blog.xml" element={<SitemapPage />} />
              <Route path="/sitemap-pages.xml" element={<SitemapPage />} />
              {/* Google Merchant Center XML Feed */}
              <Route path="/merchant-feed.xml" element={<MerchantFeedPage />} />
              {/* Validação Google Search Console por arquivo HTML */}
              <Route path="/googlec2bf8a2dc9f8b874.html" element={<div style={{ fontFamily: 'monospace', padding: 20 }}>google-site-verification: googlec2bf8a2dc9f8b874.html</div>} />
              {/* 0. Home oficial */}
              <Route path="/" element={<Home />} />

              {/* 1. Autenticação IDMS */}
              <Route path="/login" element={<NativePageCanvas><Login /></NativePageCanvas>} />
              <Route path="/cadastro" element={<NativePageCanvas><Register /></NativePageCanvas>} />
              <Route path="/password" element={<NativePageCanvas><ForgotPassword /></NativePageCanvas>} />
              <Route path="/definir-senha" element={<NativePageCanvas><DefinirSenha /></NativePageCanvas>} />
              <Route path="/redefinir-senha" element={<NativePageCanvas><DefinirSenha /></NativePageCanvas>} />
              <Route path="/auth/callback" element={<AuthCallback />} />

              {/* 2. Páginas Nativas e Protegidas do Sistema */}
              <Route path="/conta" element={<ProtectedRoute><SiteLayout><Account /></SiteLayout></ProtectedRoute>} />
              {['dados-cadastrais', 'enderecos', 'seguranca', 'garantias', 'lojas-fisicas', 'atendimento', 'downloads', 'produtos-digitais'].map(section => (
                <Route key={section} path={`/conta/${section}`} element={<ProtectedRoute><SiteLayout><Account /></SiteLayout></ProtectedRoute>} />
              ))}
              <Route path="/minha-conta" element={<ProtectedRoute><SiteLayout><Account /></SiteLayout></ProtectedRoute>} />
              <Route path="/account" element={<ProtectedRoute><SiteLayout><Account /></SiteLayout></ProtectedRoute>} />
              <Route path="/pedidos" element={<ProtectedRoute><SiteLayout><OrdersList /></SiteLayout></ProtectedRoute>} />
              <Route path="/order/list" element={<ProtectedRoute><SiteLayout><OrdersList /></SiteLayout></ProtectedRoute>} />
              <Route path="/buscar-pedido" element={<ProtectedRoute><SiteLayout hideHeader hideFooter><OrderLookup /></SiteLayout></ProtectedRoute>} />
              <Route path="/localizar-pedido" element={<ProtectedRoute><SiteLayout><OrderLookup /></SiteLayout></ProtectedRoute>} />
              <Route path="/order/link/verify" element={<ProtectedRoute><SiteLayout><OrderLookup /></SiteLayout></ProtectedRoute>} />
              <Route path="/salvos" element={<ProtectedRoute><SiteLayout><SavedItems /></SiteLayout></ProtectedRoute>} />
              <Route path="/itens-salvos" element={<ProtectedRoute><SiteLayout><SavedItems /></SiteLayout></ProtectedRoute>} />
              <Route path="/sacola" element={<SiteLayout><Bag /></SiteLayout>} />

              {/* 3. Suporte e Contato */}
              <Route path="/contato" element={<Navigate to="/ajuda" replace />} />
              <Route path="/ajuda" element={<SiteLayout><HelpCenter /></SiteLayout>} />
              <Route path="/ajuda/:slug" element={<SiteLayout><HelpTopic /></SiteLayout>} />
              <Route path="/legal/:slug" element={<SiteLayout><LegalPage /></SiteLayout>} />
              <Route path="/institucional/*" element={<DynamicPage />} />

              {/* 4. Checkout Oficial */}
              <Route path="/checkout" element={<CheckoutEntryTransition />} />
              <Route path="/checkout/:code" element={<CheckoutEntryTransition />} />
              <Route path="/checkout/:code/confirmado" element={<NativePageCanvas><OrderConfirmedPage /></NativePageCanvas>} />

              {/* 4b. Pré-visualizador dos Templates de E-mail Brevo */}
              <Route path="/email-preview" element={<EmailPreview />} />
              <Route path="/emails" element={<Navigate to="/email-preview" replace />} />

              {/* 5. Busca de Produtos */}
              <Route path="/busca" element={<SiteLayout><SearchResults /></SiteLayout>} />

              {/* 5b. Catálogo de Produtos (legado) */}
              <Route path="/produtos" element={<SiteLayout><SearchResults /></SiteLayout>} />

              {/* 6a. Redirecionamentos 301 de URLs legadas com prefixo para a raiz canônica oficial */}
              <Route path="/produto/:slug" element={<LegacyProductRedirect />} />
              <Route path="/produto/:categoria/:slug" element={<LegacyProductRedirect />} />
              <Route path="/produtos/:slug" element={<LegacyProductRedirect />} />

              {/* 6b. Comparar Produtos */}
              <Route path="/comparar" element={<SiteLayout><ComparePage /></SiteLayout>} />

              {/* 6c. Blog público */}
              <Route path="/blog" element={<SiteLayout><Blog /></SiteLayout>} />
              <Route path="/blog/:slug" element={<SiteLayout><Blog /></SiteLayout>} />

              {/* 6d. Marcas e Fabricantes */}
              <Route path="/marcas" element={<SiteLayout><BrandPage /></SiteLayout>} />
              <Route path="/marca/:brand" element={<SiteLayout><BrandPage /></SiteLayout>} />

              {/* 6e. Lojas e Vendedores Marketplace */}
              <Route path="/lojas" element={<SiteLayout><StorePage /></SiteLayout>} />
              <Route path="/loja" element={<SiteLayout><StorePage /></SiteLayout>} />
              <Route path="/loja/:store" element={<SiteLayout><StorePage /></SiteLayout>} />

              {/* 7. Páginas de Categoria e Subcategorias */}
              <Route path="/categoria/:parentSlug/:subSlug" element={<SiteLayout><CategoryPage /></SiteLayout>} />
              <Route path="/categoria/:slug" element={<SiteLayout><CategoryPage /></SiteLayout>} />
              <Route path="/:segmento/:categoria" element={<SiteLayout><CategoryPage /></SiteLayout>} />

              {/* 8. Página de Produto Oficial na RAIZ do domínio: https://teknixbrasil.com.br/{slug} */}
              <Route path="/:slug" element={<SiteLayout><Product /></SiteLayout>} />

              {/* 9. Rota catch-all — páginas dinâmicas do Page Builder */}
              <Route path="*" element={<DynamicPage />} />
            </Routes></PageScope></SiteStandards></GlobalNavigationLoader>
          </CompareProvider>
        </FavoritesProvider>
      </CartProvider>
    </AuthProvider>
  )
}

export default App
