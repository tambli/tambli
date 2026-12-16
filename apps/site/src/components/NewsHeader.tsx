import { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import './NewsHeader.css'

type ActivePage = 'sobre' | 'ecossistema' | 'investidores' | 'sustentabilidade' | 'noticias' | ''

interface NewsHeaderProps {
  activePage?: ActivePage
  hideMenu?: boolean
  loggedUserName?: string
}

export default function NewsHeader({ activePage, hideMenu = false, loggedUserName }: NewsHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()

  // Determina página ativa por prop ou por rota atual
  const getActive = (): ActivePage => {
    if (activePage !== undefined) return activePage
    const p = location.pathname
    if (p.startsWith('/news/sobre-nos') || p.startsWith('/news/sobrenos')) return 'sobre'
    if (p.startsWith('/news/nosso-ecossistema')) return 'ecossistema'
    if (p.startsWith('/news/investidores')) return 'investidores'
    if (p.startsWith('/news/sustentabilidade')) return 'sustentabilidade'
    if (p.startsWith('/noticias') || p.startsWith('/blog')) return 'noticias'
    return ''
  }

  const current = getActive()
  const isActive = (page: ActivePage) => current === page ? 'news-menu-active' : ''

  // Fecha menu no mobile ao mudar de rota
  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  // Fecha no ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <>
      <header className="news-shared-header" role="banner">
        <div className="news-header-inner">
          <Link
            className="news-header-logo"
            to={location.pathname.startsWith('/legal') || location.pathname.startsWith('/ajuda') ? '/ajuda' : '/news'}
            onClick={() => setMenuOpen(false)}
            aria-label={location.pathname.startsWith('/legal') || location.pathname.startsWith('/ajuda') ? 'Tambli Ajuda' : 'Tambli News - Home'}
          >
            <img src="/tambli-logo-azul.svg" alt="Tambli" width="114" height="27" />
          </Link>

          {hideMenu && (
            <div className="help-header-utility" aria-label="Acesso rápido">
              {!loggedUserName && <Link to="/cadastro">Crie a sua conta</Link>}
              <Link
                to={loggedUserName ? '/conta' : '/login'}
                style={loggedUserName ? { display: 'inline-flex', alignItems: 'center', gap: 8 } : undefined}
              >
                {loggedUserName && (
                  <span
                    aria-hidden="true"
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '999px',
                      background: '#1D5EFF',
                      color: '#ffffff',
                      fontSize: 11,
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {loggedUserName.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <span>{loggedUserName ? `Olá, ${loggedUserName}` : 'Entre'}</span>
              </Link>
            </div>
          )}

          {!hideMenu && <nav role="navigation" aria-label="Menu principal">
            {/* Botão Hambúrguer Mobile */}
            <button
              id="news-mobile-menu-btn"
              className={`news-mobile-btn${menuOpen ? ' active' : ''}`}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
              onClick={() => setMenuOpen(prev => !prev)}
            >
              <div className="news-hamburger" aria-hidden="true">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </button>

            {/* Menu Desktop e Dropdown Mobile */}
            <div className={`news-header-menu-wrapper${menuOpen ? ' active' : ''}`}>
              <ul className="news-header-menu">
                <li className={isActive('sobre')}>
                  <Link to="/news/sobre-nos" onClick={() => setMenuOpen(false)}>
                    Sobre nós
                  </Link>
                </li>
                <li className={isActive('ecossistema')}>
                  <Link to="/news/nosso-ecossistema" onClick={() => setMenuOpen(false)}>
                    Nosso Ecossistema
                  </Link>
                </li>
                <li className={isActive('investidores')}>
                  <Link to="/news/investidores" onClick={() => setMenuOpen(false)}>
                    Investidores
                  </Link>
                </li>
                <li className={isActive('sustentabilidade')}>
                  <Link to="/news/sustentabilidade" onClick={() => setMenuOpen(false)}>
                    Sustentabilidade
                  </Link>
                </li>
                <li className={`news-menu-noticias ${isActive('noticias')}`}>
                  <Link to="/noticias" onClick={() => setMenuOpen(false)}>
                    Notícias
                  </Link>
                </li>
              </ul>
            </div>
          </nav>}
        </div>
        <div aria-hidden="true" style={{ width: '100%', lineHeight: 0, overflow: 'hidden' }}>
          <style>{`
            @keyframes tambliNewsLineFlow {
              0% { background-position: 200% 0; }
              100% { background-position: 0% 0; }
            }
          `}</style>
          <div
            style={{
              width: '100%',
              height: '4px',
              background: 'linear-gradient(90deg, #2454e8 0%, #3479ff 18%, #ffffff 34%, #b8f66a 50%, #cefb33 66%, #ffffff 82%, #2454e8 100%)',
              backgroundSize: '200% 100%',
              animation: 'tambliNewsLineFlow 6s linear infinite',
            }}
          />
        </div>
      </header>

      {/* Backdrop escurecido no mobile quando menu está aberto */}
      {menuOpen && (
        <div
          className="news-mobile-overlay"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}
    </>
  )
}
