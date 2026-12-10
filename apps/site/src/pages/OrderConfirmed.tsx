import { useEffect, useState, type ComponentProps } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { OrderConfirmedSuccess } from './Checkout'

type Confirmation = Omit<ComponentProps<typeof OrderConfirmedSuccess>, 'storeUrl' | 'isUserLoggedIn'>
const normalize = (value: string) => value.trim().replace(/^#/, '')

function readConfirmation(code: string, state: any): Confirmation | null {
  try {
    const raw = sessionStorage.getItem(`tambli_confirmation:${code}`) || sessionStorage.getItem(`teknix_confirmation:${code}`)
    const data = state?.confirmation || (raw ? JSON.parse(raw) : null)
    return data && normalize(data.orderNumber || '') === code ? data : null
  } catch {
    return null
  }
}

// Route adapter for the existing checkout confirmation. The layout lives in Checkout.
export default function OrderConfirmedPage() {
  const { code = '' } = useParams<{ code: string }>()
  const cleanCode = normalize(code)
  const { state } = useLocation()
  const { user } = useAuth()
  const [confirmation, setConfirmation] = useState<Confirmation | null>(() => readConfirmation(cleanCode, state))
  const [notice, setNotice] = useState('Carregando os detalhes da sua compra…')

  useEffect(() => {
    let cancelled = false
    const saved = readConfirmation(cleanCode, state)
    setConfirmation(saved)
    if (saved) { setNotice(''); return }
    setNotice('Carregando os detalhes da sua compra…')
    async function load() {
      try {
        const { data: order, error } = await supabase.from('store_orders')
          .select('*, store_order_items(*)')
          .in('order_number', [cleanCode, `#${cleanCode}`])
          .maybeSingle()
        if (cancelled) return
        if (error) throw error
        if (!order) {
          setNotice('Os detalhes deste pedido ainda não estão disponíveis. Acesse sua conta em “Ir para pedidos”.')
          return
        }
        const method = String(order.payment_method || '').toLowerCase()
        setConfirmation({
          orderNumber: order.order_number,
          orderId: order.id,
          total: Number(order.total || 0),
          customerName: order.customer_name,
          address: order.address || { street: order.delivery_address },
          paymentMethod: method.includes('pix') ? 'pix' : method.includes('cart') || method.includes('credit') ? 'credit_card' : 'boleto',
          paymentApproved: ['approved', 'paid'].includes(order.payment_status) || order.status === 'paid',
          items: (order.store_order_items || []).map((item: any) => ({
            ...item,
            name: item.product_name || item.name,
            image: item.product_image || item.image_url || item.image,
            price: Number(item.price || 0),
            quantity: Number(item.quantity || 1)
          }))
        })
        setNotice('')
      } catch {
        if (!cancelled) setNotice('Para consultar os detalhes desta compra, acesse sua conta em “Ir para pedidos”.')
      }
    }
    void load()
    return () => { cancelled = true }
  }, [cleanCode, state, user?.id])

  return <OrderConfirmedSuccess
    {...(confirmation || { orderNumber: cleanCode, paymentApproved: false })}
    storeUrl={path => path}
    isUserLoggedIn={!!user}
    detailsAvailable={!!confirmation}
    detailsNotice={notice || undefined}
  />
}
