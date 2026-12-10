import { useState, useEffect, type FormEvent } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Star, ShieldCheck, Lock } from 'lucide-react'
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
  verified?: boolean
  createdAt: string
}

const QUICK_CHIPS = [
  'Custo e prazo de envio',
  'Devoluções grátis',
  'Meios de pagamento',
  'Garantia',
]

export default function ProductReviewsAndQA({ productKey, productName }: { productKey: string; productName: string }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const qaStorageKey = `tambli_qa_${productKey}`
  const reviewStorageKey = `tambli_reviews_${productKey}`

  const [questions, setQuestions] = useState<QAItem[]>([])
  const [reviews, setReviews] = useState<ReviewItem[]>([])
  const [questionText, setQuestionText] = useState('')
  const [authNotice, setAuthNotice] = useState<string | null>(null)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')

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
        verified: true,
        createdAt: new Date().toLocaleDateString('pt-BR'),
      },
      ...reviews,
    ]
    setReviews(next)
    setReviewComment('')
    setReviewRating(5)
    try { localStorage.setItem(reviewStorageKey, JSON.stringify(next)) } catch {}
  }

  const avgRating = reviews.length
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
    : '5.0'

  const ratingCounts = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: reviews.filter((r) => r.rating === star).length,
    pct: reviews.length ? Math.round((reviews.filter((r) => r.rating === star).length / reviews.length) * 100) : (star === 5 ? 100 : 0),
  }))

  return (
    <section
      aria-label="Perguntas e avaliações"
      style={{
        width: '100%',
        maxWidth: '100%',
        margin: '32px 0 0',
        padding: '0 0 24px',
        boxSizing: 'border-box',
        color: 'rgba(0,0,0,0.9)',
        fontFamily: 'inherit',
      }}
    >
      {/* ── BLOCO 1: PERGUNTAS E RESPOSTAS (1:1 MERCADO LIVRE) ── */}
      <div style={{ borderTop: '1px solid rgba(0,0,0,0.1)', paddingTop: 40, paddingBottom: 40 }}>
        <h2 style={{ margin: '0 0 24px', fontSize: 24, fontWeight: 400, color: 'rgba(0,0,0,0.9)', letterSpacing: '-0.01em' }}>
          Perguntas e respostas
        </h2>

        <div style={{ marginBottom: 28 }}>
          <p style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600, color: 'rgba(0,0,0,0.9)' }}>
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
                  border: 0,
                  borderRadius: 6,
                  background: 'rgba(65,137,230,0.12)',
                  color: '#3483fa',
                  fontSize: 13,
                  fontWeight: 600,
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

        <form onSubmit={handleAsk} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14, maxWidth: 760 }}>
          <input
            type="text"
            value={questionText}
            onChange={(e) => { setQuestionText(e.target.value); if (authNotice) setAuthNotice(null) }}
            placeholder="Escreva sua pergunta..."
            style={{
              flex: '1 1 320px',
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
              background: '#3483fa',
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
            <Lock size={16} color="#3483fa" />
            <span style={{ fontSize: 14, color: 'rgba(0,0,0,0.85)', flex: 1 }}>{authNotice}</span>
            <button
              type="button"
              onClick={redirectToLogin}
              style={{ height: 34, padding: '0 16px', border: 0, borderRadius: 6, background: '#3483fa', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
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
            Ninguém fez perguntas ainda. Seja o primeiro!
          </p>
        ) : (
          <div style={{ display: 'grid', gap: 20, maxWidth: 760 }}>
            {questions.map((item) => (
              <div key={item.id}>
                <p style={{ margin: 0, fontSize: 15, color: 'rgba(0,0,0,0.9)' }}>{item.question}</p>
                <p style={{ margin: '8px 0 0 12px', paddingLeft: 12, borderLeft: '2px solid rgba(0,0,0,0.12)', fontSize: 14, color: 'rgba(0,0,0,0.55)', lineHeight: 1.5 }}>
                  {item.answer || 'Pergunta enviada para a equipe Tambli. Responderemos em breve.'}{' '}
                  <span style={{ fontSize: 12, color: 'rgba(0,0,0,0.4)' }}>{item.createdAt}</span>
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── BLOCO 2: OPINIÕES DO PRODUTO (1:1 MERCADO LIVRE 2 COLUNAS) ── */}
      <div style={{ borderTop: '1px solid rgba(0,0,0,0.1)', paddingTop: 40 }}>
        <h2 style={{ margin: '0 0 28px', fontSize: 24, fontWeight: 400, color: 'rgba(0,0,0,0.9)', letterSpacing: '-0.01em' }}>
          Opiniões do produto
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 280px) minmax(0, 1fr)', gap: 48, alignItems: 'start' }}>
          {/* Coluna esquerda: Nota geral + barras de estrelas */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
              <strong style={{ fontSize: 48, lineHeight: 1, fontWeight: 600, color: '#3483fa' }}>{avgRating}</strong>
              <div>
                <div style={{ display: 'flex', gap: 3, marginBottom: 4 }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} size={18} fill={n <= Math.round(Number(avgRating)) ? '#3483fa' : 'none'} color="#3483fa" />
                  ))}
                </div>
                <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.55)' }}>
                  {reviews.length} {reviews.length === 1 ? 'avaliação' : 'avaliações'}
                </span>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              {ratingCounts.map(({ star, pct }) => (
                <div key={star} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'rgba(0,0,0,0.55)' }}>
                  <div style={{ flex: 1, height: 4, borderRadius: 2, background: 'rgba(0,0,0,0.1)', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: 'rgba(0,0,0,0.55)', borderRadius: 2 }} />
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
                        <Star size={20} fill={n <= reviewRating ? '#3483fa' : 'none'} color="#3483fa" />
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
                  placeholder="Conte o que achou deste produto..."
                  style={{ width: '100%', padding: 12, borderRadius: 6, border: '1px solid rgba(0,0,0,0.22)', background: '#ffffff', fontSize: 14, boxSizing: 'border-box', fontFamily: 'inherit' }}
                />
                <div>
                  <button type="submit" style={{ height: 42, padding: '0 22px', border: 0, borderRadius: 6, background: '#3483fa', color: '#ffffff', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}>
                    Publicar avaliação
                  </button>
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
                  style={{ height: 38, padding: '0 18px', border: 0, borderRadius: 6, background: 'rgba(65,137,230,0.14)', color: '#3483fa', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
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
              <div style={{ display: 'grid', gap: 20, maxWidth: 640 }}>
                {reviews.map((rev) => (
                  <div key={rev.id} style={{ paddingBottom: 18, borderBottom: '1px solid rgba(0,0,0,0.08)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ display: 'flex', gap: 2 }}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star key={n} size={14} fill={n <= rev.rating ? '#3483fa' : 'none'} color="#3483fa" />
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
                    <p style={{ margin: '0 0 4px', fontSize: 15, color: 'rgba(0,0,0,0.9)', lineHeight: 1.5 }}>{rev.comment}</p>
                    <small style={{ color: 'rgba(0,0,0,0.55)', fontSize: 12 }}>{rev.author}</small>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
