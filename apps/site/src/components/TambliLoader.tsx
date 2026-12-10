import { useEffect, useRef } from 'react'
import './TambliLoader.css'

interface TambliLoaderProps {
  fullScreen?: boolean
  isLeaving?: boolean
  active?: boolean
  compact?: boolean
  duration?: number
  size?: number
}

/** Assinatura de carregamento Tambli: arco aberto azul. */
export default function TambliLoader({ fullScreen = false, isLeaving = false, active = false, compact = false, duration = 1040, size }: TambliLoaderProps) {
  const arcRef = useRef<SVGPathElement>(null)
  const activeRef = useRef(active)

  useEffect(() => { activeRef.current = active }, [active])

  useEffect(() => {
    const arc = arcRef.current
    if (!arc) return

    const length = arc.getTotalLength()
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const drawDuration = Math.max(1, duration)
    let frame = 0
    let startedAt = 0

    const draw = (progress: number) => {
      arc.style.strokeDasharray = `${length} ${length}`
      arc.style.strokeDashoffset = `${length * (1 - progress)}`
      arc.style.opacity = progress ? '1' : '0'
    }

    if (reducedMotion) {
      draw(1)
      return
    }

    const animate = (now: number) => {
      if (!startedAt) startedAt = now
      const elapsed = now - startedAt
      // O traço é concluído uma vez e permanece no estado final enquanto a
      // página ainda estiver carregando. Assim o arco não "volta ao início"
      // no meio de uma navegação lenta.
      const phaseElapsed = Math.min(elapsed, drawDuration)
      const progress = phaseElapsed / drawDuration
      draw(progress)

      if (elapsed < drawDuration) frame = window.requestAnimationFrame(animate)
    }

    frame = window.requestAnimationFrame(animate)
    return () => window.cancelAnimationFrame(frame)
  }, [duration])

  return (
    <div className={`tambli-loader${fullScreen ? ' tambli-loader--screen' : ''}${compact ? ' tambli-loader--compact' : ''}${isLeaving ? ' tambli-loader--leaving' : ''}`} role="status" aria-label="Carregando">
      <div className="tambli-loader__mark" aria-hidden="true" style={size ? { width: size, height: size } : undefined}>
        <svg className="tambli-loader__svg" viewBox="0 0 80 80" focusable="false">
          <defs>
            <radialGradient id="tambli-loader-blue" cx="76%" cy="18%" r="95%">
              <stop offset="0" stopColor="#1748D8" />
              <stop offset=".24" stopColor="#3972F2" />
              <stop offset=".57" stopColor="#8FB4FF" />
              <stop offset="1" stopColor="#DAE7FF" />
            </radialGradient>
          </defs>
          <path ref={arcRef} className="tambli-loader__arc" d="M 68.2 46.8 A 29 29 0 1 1 60.5 19.5" />
        </svg>
      </div>
    </div>
  )
}
