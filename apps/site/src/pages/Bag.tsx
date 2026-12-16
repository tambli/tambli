import { Editable } from '../components/page-widgets/PageWidgets'
import EditableFlow from '../components/page-widgets/EditableFlow'
import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ShoppingBag, Minus, Plus, Trash2, Package, ShieldCheck, Lock, Share2 } from 'lucide-react'
import { useCart, getCheckoutHref } from '../context/CartContext'
import { loadFreeShippingSettings, DEFAULT_FREE_SHIPPING_SETTINGS, type FreeShippingSettings } from '../services/storeSettings'
import './Bag.css'

const formatPrice = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export default function Bag() {
  const { items, totalItems, removeFromCart, updateQuantity, totalPrice } = useCart()
  const [notice, setNotice] = useState('')
  const [freeShippingConfig, setFreeShippingConfig] = useState<FreeShippingSettings>(DEFAULT_FREE_SHIPPING_SETTINGS)

  useEffect(() => {
    loadFreeShippingSettings().then(setFreeShippingConfig).catch(() => {})
  }, [])

  const totalSavings = items.reduce((acc, item) => {
    const base = Number(item.price || 0)
    const promo = Number(item.promo_price || 0)
    if (promo > 0 && promo < base) return acc + (base - promo) * item.quantity
    return acc
  }, 0)

  const thresholdActive = freeShippingConfig.enabled && freeShippingConfig.minOrderValue > 0
  const missingForFreeShipping = thresholdActive ? Math.max(0, freeShippingConfig.minOrderValue - totalPrice) : 0
  const allItemsFreeShipping =
    (items.length > 0 && items.every((item) => Boolean(item.commerce?.freeShipping))) ||
    (thresholdActive && missingForFreeShipping === 0)

  const handleShareBag = async () => {
    const summary = items.map((i) => `${i.quantity}x ${i.name}`).join(', ')
    const shareText = `Minha sacola Tambli: ${summary} (${window.location.origin}/sacola)`
    try {
      await navigator.clipboard.writeText(shareText)
      setNotice('Resumo da sacola copiado para compartilhar.')
    } catch {
      setNotice('Copie o endereço da página para compartilhar sua sacola.')
    }
  }
  return (
    <div className="cb-bag-page">
      <div className="cb-bag-container">
        <EditableFlow id="bag-page" label="Estrutura da sacola">
        <Editable as="nav" widgetId="bag-breadcrumbs" label="Navegação da sacola" widgetType="container" editorKind="container" renderContent={false} className="cb-bag-breadcrumbs" aria-label="Navegação estrutural">
          <Link to="/">Início</Link><span aria-hidden="true">/</span><span aria-current="page">Sacola</span>
        </Editable>
        <Editable as="header" widgetId="bag-heading" label="Cabeçalho da sacola" widgetType="container" editorKind="container" renderContent={false} className="cb-bag-heading">
          <div><Editable as="h1" widgetId="bag-1">Minha sacola <span>{totalItems}</span></Editable><Editable content={{}} as="p" widgetId="bag-2">{items.length ? 'Revise seus itens.' : 'Escolha seus produtos.'}</Editable></div>
          {items.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <button
                type="button"
                onClick={handleShareBag}
                className="cb-bag-text-link"
                style={{ border: 0, background: 'transparent', cursor: 'pointer', padding: 0 }}
                aria-label="Compartilhar sacola"
              >
                <Share2 size={15} />
                <span>Compartilhar</span>
              </button>
              <Link to="/produtos" className="cb-bag-text-link" aria-label="Continuar comprando"><span className="cb-bag-continue-text">Continuar comprando </span><ArrowRight size={18} /></Link>
            </div>
          )}
        </Editable>
        <Editable content={{}} as="p" widgetId="bag-3" className="cb-bag-notice" role="status">{notice}</Editable>
        {items.length === 0 ? (
          <Editable as="section" widgetId="bag-4" className="cb-bag-empty">
            <div className="cb-bag-empty-icon"><ShoppingBag size={38} strokeWidth={1.3} /></div>
            <Editable as="h2" widgetId="bag-5">Sua sacola está vazia</Editable>
            <Editable as="p" widgetId="bag-6">Encontre o que você precisa e adicione à sacola.</Editable>
            <Link to="/salvos" className="cb-bag-text-link">Ver meus itens salvos</Link>
          </Editable>
        ) : (
          <Editable as="div" widgetId="bag-layout" label="Produtos e resumo" widgetType="container" editorKind="container" renderContent={false} className="cb-bag-layout">
            <EditableFlow id="bag-columns" label="Colunas da sacola" compact>
            <Editable content={{}} as="section" widgetId="bag-7" className="cb-bag-items" aria-label="Produtos na sacola">
              <EditableFlow id="bag-items" label="Produtos da sacola" compact>
              {items.map(item => {
                const price = item.promo_price && item.promo_price > 0 ? item.promo_price : item.price
                const productSlug = (item as any).slug || (item as any).store_meta?.slug || item.sku || item.id
                const productUrl = '/' + encodeURIComponent(String(productSlug).replace(/^\/+/, ''))
                const cardKey = `bag-item-${item.id}`
                return <Editable as="article" key={item.id} widgetId={cardKey} productId={item.id} label={`Produto: ${item.name}`} widgetType="storefrontCard" editorKind="widget" renderContent={false} className="cb-bag-item">
                  <Editable as={Link} widgetId={`${cardKey}-image`} productId={item.id} label={`Imagem: ${item.name}`} widgetType="image" content={{ src: item.image || '', alt: item.name }} renderContent={false} to={productUrl} className="cb-bag-item-image" aria-label={'Ver ' + item.name}>
                    {item.image ? <img src={item.image} alt={item.name} /> : <Package size={36} />}
                  </Editable>
                  <div className="cb-bag-item-info">
                    <div className="cb-bag-item-top">
                      <Editable as={Link} widgetId={`${cardKey}-name`} productId={item.id} label={`Título: ${item.name}`} widgetType="heading" to={productUrl} className="cb-bag-item-name">{item.name}</Editable>
                      <Editable as="div" widgetId={`${cardKey}-total`} productId={item.id} label="Total do produto" widgetType="text" className="cb-bag-item-total">{formatPrice(price * item.quantity)}</Editable>
                    </div>
                    <div className="cb-bag-item-meta">
                      {item.sku && <Editable as="span" widgetId={`${cardKey}-sku`} productId={item.id} label="SKU" widgetType="text" className="cb-bag-item-sku">SKU: {item.sku}</Editable>}
                      <Editable as="span" widgetId={`${cardKey}-unit-price`} productId={item.id} label="Preço unitário" widgetType="text" className="cb-bag-unit-price">{formatPrice(price)} cada</Editable>
                      {item.seller_name && <span className="cb-bag-item-sku">Vendido por: {item.seller_name}</span>}
                      {item.stock > 0 && item.stock <= 5 && (
                        <span style={{ fontSize: 12, fontWeight: 500, color: '#b45309' }}>
                          Restam {item.stock} {item.stock === 1 ? 'unidade' : 'unidades'}
                        </span>
                      )}
                    </div>
                    <div className="cb-bag-item-controls">
                      <div className="cb-bag-quantity" role="group" aria-label={'Quantidade de ' + item.name}>
                        <button type="button" disabled={item.quantity <= 1} aria-label={'Diminuir quantidade de ' + item.name} onClick={() => updateQuantity(item.id, item.quantity - 1)}><Minus size={14} /></button>
                        <span aria-live="polite">{item.quantity}</span>
                        <button type="button" disabled={item.stock <= 0 || item.quantity >= item.stock} aria-label={'Aumentar quantidade de ' + item.name} onClick={() => updateQuantity(item.id, item.quantity + 1)}><Plus size={14} /></button>
                      </div>
                      <Editable as="button" widgetId={`${cardKey}-remove`} productId={item.id} label="Botão remover" widgetType="button" renderContent={false} type="button" className="cb-bag-remove" aria-label={'Remover ' + item.name} onClick={() => { removeFromCart(item.id); setNotice(item.name + ' removido da sacola.') }}>
                        <Trash2 size={14} />
                        <span>Remover</span>
                      </Editable>
                    </div>
                  </div>
                </Editable>
              })}
              </EditableFlow>
            </Editable>
            <Editable as="aside" widgetId="bag-summary" label="Resumo do pedido" widgetType="container" editorKind="container" renderContent={false} className="cb-bag-summary" aria-label="Resumo da sacola">
              <Editable as="h2" widgetId="bag-8">Resumo do pedido</Editable>
              <dl className="cb-bag-summary-list">
                <div className="cb-bag-summary-row">
                  <dt>Produtos ({totalItems})</dt>
                  <dd>{formatPrice(totalPrice + totalSavings)}</dd>
                </div>
                {totalSavings > 0 && (
                  <div className="cb-bag-summary-row">
                    <dt>Descontos</dt>
                    <dd style={{ color: '#15803d', fontWeight: 600 }}>- {formatPrice(totalSavings)}</dd>
                  </div>
                )}
                <div className="cb-bag-summary-row">
                  <dt>Entrega</dt>
                  <dd className="cb-bag-shipping-calc" style={allItemsFreeShipping ? { color: '#15803d', fontWeight: 600 } : undefined}>
                    {allItemsFreeShipping ? 'Frete grátis' : 'A calcular'}
                  </dd>
                </div>
                {thresholdActive && missingForFreeShipping > 0 && !allItemsFreeShipping && (
                  <div style={{ fontSize: 12, color: '#475569', padding: '8px 10px', borderRadius: 6, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                    Faltam <strong>{formatPrice(missingForFreeShipping)}</strong> para ganhar frete grátis.
                  </div>
                )}
                <div className="cb-bag-total">
                  <div>
                    <dt>Subtotal</dt>
                    <span className="cb-bag-installments-hint">Em até 12x no cartão</span>
                  </div>
                  <dd>{formatPrice(totalPrice)}</dd>
                </div>
              </dl>
              <div className="cb-bag-summary-security">
                <ShieldCheck size={16} />
                <Editable as="p" widgetId="bag-9">Frete e pagamento calculados na próxima etapa.</Editable>
              </div>
              <a href={getCheckoutHref(items)} className="cb-bag-primary">
                <span>Continuar para pagamento ({totalItems})</span>
                <ArrowRight size={18} />
              </a>
              <div className="cb-bag-summary-footer">
                <Lock size={13} />
                <span className="cb-bag-summary-note">Ambiente criptografado e 100% seguro</span>
              </div>
            </Editable>
            </EditableFlow>
          </Editable>
        )}
        </EditableFlow>
      </div>
    </div>
  )
}
