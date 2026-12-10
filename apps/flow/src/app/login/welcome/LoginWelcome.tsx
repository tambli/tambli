'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

type LoginWelcomeProps = {
  name: string
}

export default function LoginWelcome({ name }: LoginWelcomeProps) {
  const [stage, setStage] = useState(0)
  const router = useRouter()
  const isFinishing = stage === 4
  const firstName = name.charAt(0).toUpperCase() + name.slice(1)
  const messages = [
    `Olá, ${firstName}.`,
    'Aguarde...',
    'Estamos conectando você',
    'com sua conta.',
  ]

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (stage < 4) {
        setStage(current => current + 1)
      } else {
        router.replace('/dashboard')
      }
    }, isFinishing ? 1100 : 3000)

    return () => window.clearTimeout(timer)
  }, [isFinishing, router, stage])

  return (
    <main className={`flow-login-welcome${isFinishing ? ' flow-login-welcome--finishing' : ''}`} aria-live="polite">
      <span className="flow-login-welcome-orb" aria-hidden="true" />
      <div className="flow-login-welcome-content">
        {isFinishing ? (
          <>
            <p>Carregando seu Flow...</p>
            <span className="flow-login-welcome-spinner" aria-hidden="true" />
          </>
        ) : (
          <p>{messages[stage]}</p>
        )}
      </div>
    </main>
  )
}
