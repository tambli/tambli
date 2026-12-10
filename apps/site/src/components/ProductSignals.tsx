import { useEffect, useState } from 'react'
import './ProductSignals.css'
import { remainingOfferTime, type ProductSignalsData } from '../services/productPresentation'

export function OfferCountdown({
  seconds,
  label = 'Oferta termina em',
  badgeTitle = 'OFERTA RELÂMPAGO',
  badgeBg,
  badgeColor,
  boxBg,
  boxColor
}: {
  seconds: number
  label?: string
  badgeTitle?: string
  badgeBg?: string
  badgeColor?: string
  boxBg?: string
  boxColor?: string
}) {
  const parts = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60
  ].map(n => String(Math.max(0, n)).padStart(2, '0'))

  return (
    <span className="offer-countdown" role="timer" aria-label={`${label}: ${parts.join(':')}`}>
      <span
        className="offer-countdown-title"
        style={{
          ...(badgeBg ? { background: badgeBg } : {}),
          ...(badgeColor ? { color: badgeColor } : {})
        }}
      >
        {badgeTitle}
      </span>
      <div className="offer-countdown-boxes">
        <span className="offer-countdown-box" style={{ ...(boxBg ? { background: boxBg } : {}), ...(boxColor ? { color: boxColor } : {}) }}>{parts[0]}</span>
        <b className="offer-countdown-sep">:</b>
        <span className="offer-countdown-box" style={{ ...(boxBg ? { background: boxBg } : {}), ...(boxColor ? { color: boxColor } : {}) }}>{parts[1]}</span>
        <b className="offer-countdown-sep">:</b>
        <span className="offer-countdown-box" style={{ ...(boxBg ? { background: boxBg } : {}), ...(boxColor ? { color: boxColor } : {}) }}>{parts[2]}</span>
      </div>
    </span>
  )
}

export default function ProductSignals({ data, overlay = false }: { data?: ProductSignalsData; overlay?: boolean }) {
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    if (!data?.offerEndsAt) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [data?.offerEndsAt])

  if (!data) return null
  const seconds = remainingOfferTime(data.offerEndsAt, now)

  // Prioridade absoluta: Máximo de 1 selo por card!
  // 1. Oferta Relâmpago (prioridade máxima para conversão)
  // 2. Mais Vendido
  // 3. Oferta Imperdível
  // 4. Oferta do Dia
  // 5. Última Unidade
  let singleBadge = null
  if (seconds > 0) {
    singleBadge = <OfferCountdown seconds={seconds} label="Oferta termina em" />
  } else if (data.bestSeller || data.badge === 'bestseller') {
    singleBadge = <img className="product-signal-best-seller" src="/selo-mais-vendidos-oficial-tambli.svg" alt="Mais vendidos" />
  } else if (data.badge === 'special') {
    singleBadge = <img className="product-signal-icon-badge" src="/tambli-small-launch.svg" alt="Oferta imperdível" />
  } else if (data.badge === 'daily') {
    singleBadge = <img className="product-signal-offer-day" src="/selo-oferta-do-dia-tambli.svg" alt="Oferta do dia" />
  } else if (data.stock === 1) {
    singleBadge = <img className="product-signal-icon-badge" src="/tambli-small-units.svg" alt="Última unidade" />
  }

  if (!singleBadge) return null

  return (
    <div className={`product-signals ${overlay ? 'image-signals' : ''}`} aria-label="Destaques do produto">
      {singleBadge}
    </div>
  )
}
