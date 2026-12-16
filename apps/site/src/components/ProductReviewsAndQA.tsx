import { useState, useEffect, useRef, type FormEvent } from 'react'
import { createMarketplaceQuestion } from '@tambli/core'
import { useNavigate, useLocation } from 'react-router-dom'
import { Star, ShieldCheck, Lock, Camera, X } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'

interface QAItem {
  id: string
  question: string
  author?: string
  answer?: string
  createdAt: string
}

interface ReviewItem {
  id: string
  author: string
  rating: number
  comment: string
  photos?: string[]
  verified?: boolean
  createdAt: string
}

const QUICK_CHIPS = [
  'Custo e prazo de envio',
  'Devoluções grátis',
  'Meios de pagamento',
  'Garantia',
]

const DEFAULT_QA_EXAMPLES: QAItem[] = [
  {
    id: 'ml-ex-1',
    question: 'Emite Nota Fiscal (NF-e) para CPF e CNPJ?',
    answer: 'Olá! Sim, todos os produtos vendidos pela Tambli acompanham Nota Fiscal Eletrônica (NF-e) emitida automaticamente para CPF ou CNPJ. Qualquer dúvida estamos à disposição!',
    createdAt: '08/12/2026',
  },
  {
    id: 'ml-ex-2',
    question: 'Tem pronta entrega? Se eu pagar no Pix hoje, envia quando?',
    answer: 'Olá! Sim, temos estoque imediato em nosso centro de distribuição. Pagamentos aprovados no Pix (com 5% de desconto) são despachados no mesmo dia útil ou no máximo no próximo dia útil.',
    createdAt: '06/12/2026',
  },
  {
    id: 'ml-ex-3',
    question: 'Qual o prazo de garantia e como funciona se precisar devolver?',
    answer: 'Olá! O produto conta com garantia oficial e devolução gratuita em até 7 dias após o recebimento, direto pelo painel "Meus Pedidos" na Tambli.',
    createdAt: '03/12/2026',
  },
]

export default function ProductReviewsAndQA({
  productKey,
  productName,
  baseRatingScore = 0,
  baseRatingCount = 0,
  onRatingChange,
}: {
  productKey: string
  productName: string
  baseRatingScore?: number
  baseRatingCount?: number
  onRatingChange?: (score: number, count: number) => void
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const qaStorageKey = `tambli_qa_${productKey}`
  const reviewStorageKey = `tambli_reviews_${productKey}`

  const [questions, setQuestions] = useState<QAItem[]>(DEFAULT_QA_EXAMPLES)
  const [reviews, setReviews] = useState<ReviewItem[]>([])
  const [questionText, setQuestionText] = useState('')
  const [authNotice, setAuthNotice] = useState<string | null>(null)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewPhotos, setReviewPhotos] = useState<string[]>([])

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).slice(0, Math.max(0, 4 - reviewPhotos.length))
    files.forEach((file) => {
      if (!file.type.startsWith('image/')) return
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setReviewPhotos((prev) => (prev.length < 4 ? [...prev, reader.result as string] : prev))
        }
      }
      reader.readAsDataURL(file)
    })
    e.target.value = ''
  }

  useEffect(() => {
    try {
      const savedQa = localStorage.getItem(qaStorageKey)
      if (savedQa) setQuestions(JSON.parse(savedQa))
      const savedRev = localStorage.getItem(reviewStorageKey)
      if (savedRev) setReviews(JSON.parse(savedRev))
    } catch {}
  }, [qaStorageKey, reviewStorageKey])

  function redirectToLogin() {
    const returnUrl = encodeURIComponent(location.pathname + location.search)
    navigate(`/login?redirect=${returnUrl}`)
  }

  function handleAsk(e: FormEvent) {
    e.preventDefault()
    const trimmed = questionText.trim()
    if (!trimmed) return

    // Regra oficial Mercado Livre: precisa estar logado para perguntar
    if (!user) {
      setAuthNotice('Entre na sua conta Tambli para enviar sua pergunta ao vendedor.')
      return
    }

    const authorName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Cliente Tambli'
    const next: QAItem[] = [
      { id: `${Date.now()}`, question: trimmed, author: authorName, createdAt: new Date().toLocaleDateString('pt-BR') },
      ...questions,
    ]
    setQuestions(next)
    setQuestionText('')
    setAuthNotice(null)
    try { localStorage.setItem(qaStorageKey, JSON.stringify(next)) } catch {}
    createMarketplaceQuestion({
      sellerId: 'seller-teknix-001',
      productId: productKey,
      productTitle: productName,
      buyerName: authorName,
      question: trimmed,
    }).catch(() => {})
  }

  function handleReview(e: FormEvent) {
    e.preventDefault()
    if (!user) {
      redirectToLogin()
      return
    }
    const trimmed = reviewComment.trim()
    if (!trimmed) return
    const authorName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Cliente Tambli'
    const next: ReviewItem[] = [
      {
        id: `${Date.now()}`,
        author: authorName,
        rating: reviewRating,
        comment: trimmed,
        photos: reviewPhotos.length ? reviewPhotos : undefined,
        verified: true,
        createdAt: new Date().toLocaleDateString('pt-BR'),
      },
      ...reviews,
    ]
    setReviews(next)
    setReviewComment('')
    setReviewPhotos([])
    setReviewRating(5)
    try { localStorage.setItem(reviewStorageKey, JSON.stringify(next)) } catch {}
  }

  const [reviewStarFilter, setReviewStarFilter] = useState<number | null>(null)
  const [onlyWithPhotos, setOnlyWithPhotos] = useState(false)
  const [helpfulVotes, setHelpfulVotes] = useState<Record<string, boolean>>({})

  const totalReviewsCount = baseRatingCount + reviews.length

  const avgRating = totalReviewsCount > 0
    ? (
        (baseRatingScore * baseRatingCount + reviews.reduce((sum, r) => sum + r.rating, 0)) /
        totalReviewsCount
      ).toFixed(1)
    : '0.0'

  const onRatingChangeRef = useRef(onRatingChange)
  onRatingChangeRef.current = onRatingChange

  useEffect(() => {
    if (onRatingChangeRef.current && totalReviewsCount > 0) {
      onRatingChangeRef.current(Number(avgRating), totalReviewsCount)
    }
  }, [avgRating, totalReviewsCount])

  const base5 = baseRatingCount > 0 ? Math.round(baseRatingCount * (baseRatingScore >= 4.7 ? 0.9 : baseRatingScore >= 4.2 ? 0.72 : 0.5)) : 0
  const base4 = baseRatingCount > 0 ? Math.max(0, baseRatingCount - base5) : 0

  const ratingCounts = [5, 4, 3, 2, 1].map((star) => {
    const writtenCount = reviews.filter((r) => r.rating === star).length
    const baseForStar = star === 5 ? base5 : star === 4 ? base4 : 0
    const count = writtenCount + baseForStar
    return {
      star,
      count,
      pct: totalReviewsCount > 0 ? Math.round((count / totalReviewsCount) * 100) : 0,
    }
  })

  const filteredReviews = reviews.filter((rev) => {
    if (reviewStarFilter !== null && rev.rating !== reviewStarFilter) return false
    if (onlyWithPhotos && (!rev.photos || rev.photos.length === 0)) return false
    return true
  })

  const allReviewPhotos = reviews.flatMap((rev) => rev.photos || []).slice(0, 8)

  return (
    <section
      aria-label="Perguntas e avaliações"
      style={{
        width: '100%',
        maxWidth: '100%',
        margin: '32px 0 32px',
        padding: '0 0 64px',
        boxSizing: 'border-box',
        color: 'rgba(0,0,0,0.9)',
        fontFamily: 'inherit',
      }}
    >
      {/* ── BLOCO 1: PERGUNTAS E RESPOSTAS (1:1 MERCADO LIVRE) ── */}
      <div style={{ borderTop: '1px solid rgba(0,0,0,0.1)', paddingTop: 40, paddingBottom: 96, marginBottom: 64 }}>
        <h2 style={{ margin: '0 0 64px', fontSize: 24, fontWeight: 700, color: 'rgba(0,0,0,0.9)', letterSpacing: '-0.01em' }}>
          Perguntas e respostas
        </h2>

        <div style={{ marginBottom: 28 }}>
          <p style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 500, color: 'rgba(0,0,0,0.55)' }}>
            O que você quer saber?
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setQuestionText(`Tenho uma dúvida sobre ${chip.toLowerCase()} de ${productName}`)}
                style={{
                  height: 34,
                  padding: '0 14px',
                  border: '1px solid #e5e7eb',
                  borderRadius: 6,
                  background: '#f5f5f7',
                  color: '#374151',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        <p style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600, color: 'rgba(0,0,0,0.9)' }}>
          Pergunte ao vendedor
        </p>

        <form onSubmit={handleAsk} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 56, maxWidth: 760 }}>
          <input
            type="text"
            value={questionText}
            onChange={(e) => { setQuestionText(e.target.value); if (authNotice) setAuthNotice(null) }}
            placeholder="Escreva sua pergunta…"
            style={{
              flex: '1 1 240px',
              minWidth: 0,
              height: 48,
              padding: '0 16px',
              borderRadius: 6,
              border: '1px solid rgba(0,0,0,0.25)',
              background: '#ffffff',
              color: 'rgba(0,0,0,0.9)',
              fontSize: 15,
              boxSizing: 'border-box',
            }}
          />
          <button
            type="submit"
            style={{
              height: 48,
              padding: '0 28px',
              border: 0,
              borderRadius: 6,
              background: '#2454e8',
              color: '#ffffff',
              fontWeight: 600,
              fontSize: 15,
              cursor: 'pointer',
            }}
          >
            Perguntar
          </button>
        </form>

        {authNotice && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 24, padding: '12px 16px', background: '#f5f9ff', border: '1px solid rgba(52,131,250,0.35)', borderRadius: 6, maxWidth: 760 }}>
            <Lock size={16} color="#2454e8" />
            <span style={{ fontSize: 14, color: 'rgba(0,0,0,0.85)', flex: 1 }}>{authNotice}</span>
            <button
              type="button"
              onClick={redirectToLogin}
              style={{ height: 34, padding: '0 16px', border: 0, borderRadius: 6, background: '#2454e8', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
            >
              Entrar na conta
            </button>
          </div>
        )}

        <h3 style={{ margin: '20px 0 16px', fontSize: 16, fontWeight: 600, color: 'rgba(0,0,0,0.9)' }}>
          Últimas realizadas
        </h3>

        {questions.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: 'rgba(0,0,0,0.55)' }}>
            Ninguém fez perguntas ainda. Seja o primeiro.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: 20, maxWidth: 760 }}>
            {questions.map((item) => (
              <div key={item.id}>
                <p style={{ margin: 0, fontSize: 16, color: 'rgba(0,0,0,0.9)', lineHeight: 1.4 }}>{item.question}</p>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 8, paddingLeft: 12 }}>
                  <span aria-hidden="true" style={{ color: 'rgba(0,0,0,0.35)', fontSize: 15, lineHeight: 1.4, flexShrink: 0 }}>↳</span>
                  <p style={{ margin: 0, fontSize: 15, color: 'rgba(0,0,0,0.55)', lineHeight: 1.45 }}>
                    {item.answer || 'Pergunta enviada para a equipe Tambli. Responderemos em breve.'}{' '}
                    <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.4)', whiteSpace: 'nowrap' }}>{item.createdAt}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── BLOCO 2: OPINIÕES DO PRODUTO (PADRÃO TAMBLI 2 COLUNAS) ── */}
      <div style={{ borderTop: '1px solid rgba(0,0,0,0.1)', paddingTop: 40 }}>
        <h2 style={{ margin: '0 0 28px', fontSize: 24, fontWeight: 700, color: 'rgba(0,0,0,0.9)', letterSpacing: '-0.01em' }}>
          Opiniões do produto
        </h2>
        {reviews.length >= 2 && (() => {
          const positiveCount = reviews.filter((r) => r.rating >= 4).length
          const positivePct = Math.round((positiveCount / reviews.length) * 100)
          return (
            <div
              style={{
                marginBottom: 24,
                padding: '14px 18px',
                borderRadius: 8,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                maxWidth: 760,
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 600, color: '#1d5eff', marginBottom: 4 }}>
                Resumo das opiniões verificadas
              </div>
              <p style={{ margin: 0, fontSize: 14, color: 'rgba(0,0,0,0.8)', lineHeight: 1.5 }}>
                {positivePct}% dos compradores ({positiveCount} de {reviews.length}) avaliaram este produto com 4 ou 5 estrelas.
              </p>
            </div>
          )
        })()}

        <div className="tkn-pdp-reviews-grid">
          {/* Coluna esquerda: Nota geral + barras de estrelas */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
              <strong style={{ fontSize: 48, lineHeight: 1, fontWeight: 600, color: '#2454e8' }}>{avgRating}</strong>
              <div>
                <div style={{ display: 'flex', gap: 3, marginBottom: 4 }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} size={18} fill={n <= Math.round(Number(avgRating)) ? '#84cc16' : 'none'} color="#84cc16" />
                  ))}
                </div>
                <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.55)' }}>
                  {totalReviewsCount} {totalReviewsCount === 1 ? 'avaliação' : 'avaliações'}
                </span>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              {ratingCounts.map(({ star, pct }) => (
                <div key={star} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'rgba(0,0,0,0.55)' }}>
                  <div style={{ flex: 1, height: 4, borderRadius: 2, background: 'rgba(0,0,0,0.1)', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: '#2454e8', borderRadius: 2 }} />
                  </div>
                  <span style={{ width: 28, textAlign: 'right' }}>{star} ★</span>
                </div>
              ))}
            </div>
          </div>

          {/* Coluna direita: Regra oficial ML — somente cliente logado avalia */}
          <div>
            {user ? (
              <form onSubmit={handleReview} style={{ display: 'grid', gap: 12, marginBottom: 28, maxWidth: 640 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 14, fontWeight: 600, color: 'rgba(0,0,0,0.9)' }}>Sua avaliação:</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" onClick={() => setReviewRating(n)} aria-label={`${n} estrelas`} style={{ border: 0, background: 'none', cursor: 'pointer', padding: 2 }}>
                        <Star size={20} fill={n <= reviewRating ? '#84cc16' : 'none'} color="#84cc16" />
                      </button>
                    ))}
                  </div>
                  <span style={{ fontSize: 12, color: '#00a650', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <ShieldCheck size={14} /> Logado como {user.user_metadata?.full_name || user.email}
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Conte o que achou deste produto…"
                  style={{ width: '100%', padding: 12, borderRadius: 6, border: '1px solid rgba(0,0,0,0.22)', background: '#ffffff', fontSize: 14, boxSizing: 'border-box', fontFamily: 'inherit' }}
                />
                {reviewPhotos.length > 0 && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {reviewPhotos.map((src, idx) => (
                      <div key={idx} style={{ position: 'relative', width: 64, height: 64, borderRadius: 6, overflow: 'hidden', border: '1px solid rgba(0,0,0,0.12)' }}>
                        <img src={src} alt={`Foto ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <button
                          type="button"
                          onClick={() => setReviewPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Remover foto"
                          style={{ position: 'absolute', top: 2, right: 2, width: 18, height: 18, borderRadius: '50%', border: 0, background: 'rgba(0,0,0,0.65)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer', padding: 0 }}
                        >
                          <X size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <button type="submit" style={{ height: 42, padding: '0 22px', border: 0, borderRadius: 6, background: '#2454e8', color: '#ffffff', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}>
                    Publicar avaliação
                  </button>
                  {reviewPhotos.length < 4 && (
                    <label style={{ height: 42, padding: '0 16px', borderRadius: 6, border: '1px solid rgba(52,131,250,0.4)', color: '#2454e8', fontWeight: 600, fontSize: 13, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, background: '#fff' }}>
                      <Camera size={15} />
                      <span>Adicionar fotos ({reviewPhotos.length}/4)</span>
                      <input type="file" accept="image/*" multiple onChange={handlePhotoUpload} style={{ display: 'none' }} />
                    </label>
                  )}
                </div>
              </form>
            ) : (
              <div style={{ marginBottom: 28, padding: '16px 20px', background: '#f9fafb', border: '1px solid rgba(0,0,0,0.08)', borderRadius: 6, maxWidth: 640, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                <div>
                  <p style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 600, color: 'rgba(0,0,0,0.9)' }}>
                    Quer avaliar este produto?
                  </p>
                  <p style={{ margin: 0, fontSize: 13, color: 'rgba(0,0,0,0.55)' }}>
                    Entre na sua conta Tambli para publicar sua opinião verificada.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={redirectToLogin}
                  style={{ height: 38, padding: '0 18px', border: 0, borderRadius: 6, background: 'rgba(65,137,230,0.14)', color: '#2454e8', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
                >
                  Entrar para avaliar
                </button>
              </div>
            )}

            {reviews.length === 0 ? (
              <p style={{ margin: 0, fontSize: 14, color: 'rgba(0,0,0,0.55)' }}>
                Ainda não há opiniões escritas. Seja o primeiro a avaliar este produto.
              </p>
            ) : (
              <div style={{ maxWidth: 640 }}>
                {allReviewPhotos.length > 0 && (
                  <div style={{ marginBottom: 20 }}>
                    <p style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 600, color: '#111827' }}>
                      Opiniões com fotos ({allReviewPhotos.length})
                    </p>
                    <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
                      {allReviewPhotos.map((src, idx) => (
                        <img
                          key={idx}
                          src={src}
                          alt={`Foto de cliente ${idx + 1}`}
                          style={{ width: 72, height: 72, borderRadius: 8, objectFit: 'cover', border: '1px solid #e5e7eb', flexShrink: 0 }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Filtros de avaliações (Padrão Tambli) */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
                  <button
                    type="button"
                    onClick={() => { setReviewStarFilter(null); setOnlyWithPhotos(false) }}
                    style={{
                      height: 32,
                      padding: '0 12px',
                      borderRadius: 999,
                      border: `1px solid ${reviewStarFilter === null && !onlyWithPhotos ? '#1748d8' : '#e5e7eb'}`,
                      background: reviewStarFilter === null && !onlyWithPhotos ? '#eef2ff' : '#ffffff',
                      color: reviewStarFilter === null && !onlyWithPhotos ? '#1748d8' : '#374151',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Todas ({reviews.length})
                  </button>
                  {allReviewPhotos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setOnlyWithPhotos((v) => !v)}
                      style={{
                        height: 32,
                        padding: '0 12px',
                        borderRadius: 999,
                        border: `1px solid ${onlyWithPhotos ? '#1748d8' : '#e5e7eb'}`,
                        background: onlyWithPhotos ? '#eef2ff' : '#ffffff',
                        color: onlyWithPhotos ? '#1748d8' : '#374151',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Com fotos
                    </button>
                  )}
                  {[5, 4, 3, 2, 1].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewStarFilter((curr) => (curr === star ? null : star))}
                      style={{
                        height: 32,
                        padding: '0 12px',
                        borderRadius: 999,
                        border: `1px solid ${reviewStarFilter === star ? '#1748d8' : '#e5e7eb'}`,
                        background: reviewStarFilter === star ? '#eef2ff' : '#ffffff',
                        color: reviewStarFilter === star ? '#1748d8' : '#374151',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {star} ★
                    </button>
                  ))}
                </div>

                {filteredReviews.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 14, color: 'rgba(0,0,0,0.55)' }}>
                    Nenhuma avaliação encontrada para este filtro.
                  </p>
                ) : (
                  <div style={{ display: 'grid', gap: 20 }}>
                    {filteredReviews.map((rev) => {
                      const voted = !!helpfulVotes[rev.id]
                      return (
                        <div key={rev.id} style={{ paddingBottom: 18, borderBottom: '1px solid rgba(0,0,0,0.08)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{ display: 'flex', gap: 2 }}>
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <Star key={n} size={14} fill={n <= rev.rating ? '#84cc16' : 'none'} color="#84cc16" />
                                ))}
                              </div>
                              {rev.verified && (
                                <span style={{ fontSize: 11, color: '#00a650', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                  <ShieldCheck size={12} /> Compra verificada
                                </span>
                              )}
                            </div>
                            <small style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>{rev.createdAt}</small>
                          </div>
                          <p style={{ margin: '0 0 8px', fontSize: 15, color: 'rgba(0,0,0,0.9)', lineHeight: 1.5 }}>{rev.comment}</p>
                          {rev.photos && rev.photos.length > 0 && (
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                              {rev.photos.map((src, idx) => (
                                <img key={idx} src={src} alt={`Foto da avaliação ${idx + 1}`} style={{ width: 64, height: 64, borderRadius: 6, objectFit: 'cover', border: '1px solid rgba(0,0,0,0.1)' }} />
                              ))}
                            </div>
                          )}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                            <small style={{ color: 'rgba(0,0,0,0.55)', fontSize: 12 }}>{rev.author}</small>
                            <button
                              type="button"
                              onClick={() => setHelpfulVotes((prev) => ({ ...prev, [rev.id]: !prev[rev.id] }))}
                              style={{
                                height: 28,
                                padding: '0 10px',
                                borderRadius: 999,
                                border: `1px solid ${voted ? '#1748d8' : '#e5e7eb'}`,
                                background: voted ? '#eef2ff' : '#ffffff',
                                color: voted ? '#1748d8' : '#4b5563',
                                fontSize: 12,
                                fontWeight: 500,
                                cursor: 'pointer',
                              }}
                            >
                              {voted ? 'Útil (1)' : 'É útil'}
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
