import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { resolveProductBuyBox, type RankedBuyBoxOffer } from '@tambli/core'

interface BuyBoxOffersCardProps {
  productId: string
  productName: string
  productEan?: string | null
  productSku?: string | null
  onSelectOffer?: (offer: RankedBuyBoxOffer) => void
}

function formatBRL(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export default function BuyBoxOffersCard({
  productId,
  productName,
  productEan,
  productSku,
  onSelectOffer,
}: BuyBoxOffersCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null)

  const buyBox = useMemo(
    () =>
      resolveProductBuyBox({
        id: productId,
        title: productName,
        ean: productEan,
        sku: productSku,
      }),
    [productId, productName, productEan, productSku]
  )

  if (buyBox.totalOffers <= 1 || buyBox.otherOffers.length === 0) {
    return null
  }

  return (
    <aside
      aria-label="Outras opções de compra"
      style={{
        marginTop: 16,
        padding: '18px 20px',
        background: '#ffffff',
        border: '1px solid #e6e8ec',
        borderRadius: 10,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: '#111111' }}>
            Outras opções de compra
          </div>
          <div style={{ fontSize: 12.5, color: '#666666', marginTop: 2 }}>
            {buyBox.otherOffers.length}{' '}
            {buyBox.otherOffers.length === 1 ? 'outra loja vende' : 'outras lojas vendem'} este produto
            {buyBox.lowestPrice != null ? ` a partir de ${formatBRL(buyBox.lowestPrice)}` : ''}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          style={{
            border: 0,
            background: 'transparent',
            color: '#1d5eff',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            padding: 0,
          }}
        >
          {expanded ? 'Ocultar' : `Ver ${buyBox.otherOffers.length}`}
        </button>
      </div>

      {expanded && (
        <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {buyBox.allOffers.map((item) => {
            const isSelected = selectedOfferId === item.offer.id || (!selectedOfferId && item.isWinner)
            return (
              <div
                key={item.offer.id}
                style={{
                  padding: '14px 16px',
                  borderRadius: 8,
                  border: isSelected ? '1px solid #1d5eff' : '1px solid #eceef2',
                  background: isSelected ? '#f8faff' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Link
                      to={`/loja/${item.sellerSlug}`}
                      style={{ fontSize: 13.5, fontWeight: 600, color: '#111111', textDecoration: 'none' }}
                    >
                      {item.sellerName}
                    </Link>
                    {item.isWinner && (
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          color: '#15803d',
                          background: '#f0fdf4',
                          border: '1px solid #bbf7d0',
                          borderRadius: 999,
                          padding: '2px 8px',
                        }}
                      >
                        Melhor opção
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: '#666666', marginTop: 4 }}>
                    {item.shippingLabel} · Despacho em {item.handlingDays}{' '}
                    {item.handlingDays === 1 ? 'dia útil' : 'dias úteis'} · {item.stock} em estoque
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 16, fontWeight: 600, color: '#111111' }}>
                      {formatBRL(item.effectivePrice)}
                    </div>
                    {item.originalPrice && (
                      <div style={{ fontSize: 11.5, color: '#8c95a4', textDecoration: 'line-through' }}>
                        {formatBRL(item.originalPrice)}
                      </div>
                    )}
                  </div>
                  {onSelectOffer && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOfferId(item.offer.id)
                        onSelectOffer(item)
                      }}
                      style={{
                        height: 34,
                        padding: '0 14px',
                        borderRadius: 6,
                        border: isSelected ? '1px solid #1d5eff' : '1px solid #d0d5dd',
                        background: isSelected ? '#1d5eff' : '#ffffff',
                        color: isSelected ? '#ffffff' : '#111111',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {isSelected ? 'Selecionada' : 'Comprar desta loja'}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </aside>
  )
}
