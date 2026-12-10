'use client'

import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export default function PasswordField() {
  const [visible, setVisible] = useState(false)

  return (
    <div className="flow-password-input-wrap">
      <input
        id="password"
        name="password"
        type={visible ? 'text' : 'password'}
        placeholder="••••••••"
        required
        className="flow-input-field flow-password-input"
        autoComplete="current-password"
      />
      <button className="flow-password-toggle" type="button" onClick={() => setVisible(value => !value)} aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  )
}
