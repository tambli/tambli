import { useState, useEffect, type FormEvent } from 'react'
import { Star, MessageSquare, Send } from 'lucide-react'

interface QAItem {
  id: string
  question: string
  answer?: string
  createdAt: string
}

interface ReviewItem {
  id: string
  author: string
  rating: number
  comment: string
  createdAt: string
}

export default function ProductReviewsAndQA({ productKey, productName }: { productKey: string; productName: string }) {
  const qaStorageKey = `tambli_qa_${productKey}`
  const reviewStorageKey = `tambli_reviews_${productKey}`

  const [questions, setQuestions] = useState<QAItem[]>([])
  const [reviews, setReviews] = useState<ReviewItem[]>([])
  const [questionText, setQuestionText] = useState('')
  const [reviewAuthor, setReviewAuthor] = useState('')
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

  function handleAsk(e: FormEvent) {
    e.preventDefault()
    const trimmed = questionText.trim()
    if (!trimmed) return
    const next: QAItem[] = [
      { id: `${Date.now()}`, question: trimmed, createdAt: new Date().toLocaleDateString('pt-BR') },
      ...questions,
    ]
    setQuestions(next)
    setQuestionText('')
    try { localStorage.setItem(qaStorageKey, JSON.stringify(next)) } catch {}
  }

  function handleReview(e: FormEvent) {
    e.preventDefault()
    const trimmed = reviewComment.trim()
    if (!trimmed) return
    const next: ReviewItem[] = [
      {
        id: `${Date.now()}`,
        author: reviewAuthor.trim() || 'Cliente verificado',
        rating: reviewRating,
        comment: trimmed,
        createdAt: new Date().toLocaleDateString('pt-BR'),
      },
      ...reviews,
    ]
    setReviews(next)
    setReviewAuthor('')
    setReviewComment('')
    setReviewRating(5)
    try { localStorage.setItem(reviewStorageKey, JSON.stringify(next)) } catch {}
  }

  const avgRating = reviews.length
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
    : '5.0'

  return (
    <section aria-label="Perguntas e avaliações" style={{ maxWidth: 1180, margin: '48px auto 64px', padding: '0 24px', display: 'grid', gap: 32 }}>
      {/* Perguntas e Respostas (Padrão Mercado Livre) */}
      <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <MessageSquare size={20} color="#2454e8" />
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 600, color: '#111' }}>Perguntas e respostas</h2>
        </div>

        <form onSubmit={handleAsk} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 24 }}>
          <input
            type="text"
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder={`Escreva sua pergunta sobre ${productName}...`}
            style={{ flex: '1 1 280px', height: 46, padding: '0 14px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 15 }}
          />
          <button type="submit" style={{ height: 46, padding: '0 22px', border: 0, borderRadius: 6, background: '#3483fa', color: '#fff', fontWeight: 600, fontSize: 15, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Send size={15} /> Perguntar
          </button>
        </form>

        {questions.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: '#6b7280' }}>
            Ainda não há perguntas para este produto. Faça a primeira pergunta acima!
          </p>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            {questions.map((item) => (
              <div key={item.id} style={{ paddingBottom: 14, borderBottom: '1px solid #f3f4f6' }}>
                <p style={{ margin: 0, fontSize: 15, color: '#111', fontWeight: 500 }}>{item.question}</p>
                <p style={{ margin: '6px 0 0 14px', fontSize: 14, color: '#6b7280' }}>
                  {item.answer || 'Pergunta enviada para a equipe Tambli. Responderemos em breve.'} · <small>{item.createdAt}</small>
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Opiniões do Produto */}
      <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 600, color: '#111' }}>Opiniões do produto</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <strong style={{ fontSize: 28, color: '#2454e8' }}>{avgRating}</strong>
              <div style={{ display: 'flex', gap: 2 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} size={18} fill={n <= Math.round(Number(avgRating)) ? '#3483fa' : 'none'} color="#3483fa" />
                ))}
              </div>
              <span style={{ fontSize: 13, color: '#6b7280' }}>({reviews.length} {reviews.length === 1 ? 'avaliação' : 'avaliações'})</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleReview} style={{ display: 'grid', gap: 12, marginBottom: 24, padding: 16, background: '#f9fafb', borderRadius: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 14, fontWeight: 500 }}>Sua nota:</span>
            <div style={{ display: 'flex', gap: 4 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" onClick={() => setReviewRating(n)} aria-label={`${n} estrelas`} style={{ border: 0, background: 'none', cursor: 'pointer', padding: 2 }}>
                  <Star size={20} fill={n <= reviewRating ? '#3483fa' : 'none'} color="#3483fa" />
                </button>
              ))}
            </div>
            <input
              type="text"
              value={reviewAuthor}
              onChange={(e) => setReviewAuthor(e.target.value)}
              placeholder="Seu nome (opcional)"
              style={{ flex: '1 1 200px', height: 38, padding: '0 12px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 14 }}
            />
          </div>
          <textarea
            rows={2}
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder="Conte o que achou deste produto..."
            style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid #d1d5db', fontSize: 14, boxSizing: 'border-box', fontFamily: 'inherit' }}
          />
          <div>
            <button type="submit" style={{ height: 40, padding: '0 20px', border: 0, borderRadius: 6, background: '#2454e8', color: '#fff', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}>
              Publicar avaliação
            </button>
          </div>
        </form>

        {reviews.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: '#6b7280' }}>Seja o primeiro a avaliar este produto.</p>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            {reviews.map((rev) => (
              <div key={rev.id} style={{ paddingBottom: 14, borderBottom: '1px solid #f3f4f6' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <div style={{ display: 'flex', gap: 2 }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} size={14} fill={n <= rev.rating ? '#3483fa' : 'none'} color="#3483fa" />
                    ))}
                  </div>
                  <strong style={{ fontSize: 14 }}>{rev.author}</strong>
                  <small style={{ color: '#6b7280' }}>{rev.createdAt}</small>
                </div>
                <p style={{ margin: 0, fontSize: 14, color: '#374151', lineHeight: 1.5 }}>{rev.comment}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
