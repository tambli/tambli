import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import './WhatsAppFloat.css'
import { DEFAULT_WHATSAPP_SETTINGS, loadWhatsappSettings, type WhatsappSettings } from '../services/storeSettings'

function shouldShowOnPath(pathname: string, settings: WhatsappSettings): boolean {
  if (!settings.enabled) return false
  const mode = settings.pageDisplayMode || 'all'
  if (mode === 'all') return true

  const isHome = pathname === '/'
  const isCart = pathname === '/sacola' || pathname === '/carrinho'
  const isCheckout = pathname.startsWith('/checkout')
  const isAccount = pathname.startsWith('/conta') || pathname.startsWith('/pedidos') || pathname.startsWith('/itens-salvos') || pathname.startsWith('/buscar-pedido') || pathname.startsWith('/login') || pathname.startsWith('/cadastro')
  const isInstitutional = pathname.startsWith('/ajuda') || pathname.startsWith('/legal') || pathname.startsWith('/news') || pathname.startsWith('/blog') || pathname === '/sobre-nos'
  const isCategories = pathname.startsWith('/produtos') || pathname.startsWith('/categoria') || pathname.startsWith('/marcas') || pathname.startsWith('/marca/') || pathname.startsWith('/lojas') || pathname.startsWith('/loja/')
  const isProduct = pathname.startsWith('/produto/') || (!isHome && !isCart && !isCheckout && !isAccount && !isInstitutional && !isCategories)

  const matchedKeys: string[] = []
  if (isHome) matchedKeys.push('home')
  if (isProduct) matchedKeys.push('products')
  if (isCart) matchedKeys.push('cart')
  if (isCheckout) matchedKeys.push('checkout')
  if (isAccount) matchedKeys.push('account')
  if (isInstitutional) matchedKeys.push('institutional')
  if (isCategories) matchedKeys.push('categories')

  const selected = settings.selectedPages || []
  const hasMatch = matchedKeys.some(k => selected.includes(k)) || selected.includes(pathname)

  if (mode === 'specific') {
    return hasMatch
  }
  if (mode === 'exclude') {
    return !hasMatch
  }
  return true
}

export default function WhatsAppFloat() {
  const location = useLocation()
  const [isOpen, setIsOpen] = useState(false)
  const [settings, setSettings] = useState<WhatsappSettings | null>(null)

  useEffect(() => {
    let cancelled = false
    loadWhatsappSettings().then(value => { if (!cancelled) setSettings(value) }).catch(() => {
      if (!cancelled) setSettings(DEFAULT_WHATSAPP_SETTINGS)
    })
    return () => { cancelled = true }
  }, [])

  if (!settings?.enabled || !/^\d{10,15}$/.test(settings.phoneNumber.replace(/\D/g, ''))) return null
  if (!shouldShowOnPath(location.pathname, settings)) return null

  const handleSendMessage = (message?: string) => {
    const text = message || settings.defaultMessage
    window.open(`https://wa.me/${settings.phoneNumber.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
    setIsOpen(false)
  }

  return (
    <div className={`whatsapp-float ${settings.position === 'bl' ? 'left' : ''}`}>
      {isOpen && (
        <div className="whatsapp-popup">
          <div className="whatsapp-popup-header">
            <div>
              <h4>Fale com a Tambli</h4>
              <span>Resposta rápida</span>
            </div>
            <button onClick={() => setIsOpen(false)} aria-label="Fechar">×</button>
          </div>
          <div className="whatsapp-popup-body">
            <p>Como podemos ajudar?</p>
            <button className="whatsapp-quick" onClick={() => handleSendMessage()}>{settings.defaultMessage}</button>
          </div>
        </div>
      )}

      <button
        className={`whatsapp-btn ${isOpen ? 'active' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        aria-label="WhatsApp"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" width="24" height="24">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
        </svg>
      </button>
    </div>
  )
}
