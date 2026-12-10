import React, { useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'

interface ActionReasonModalProps {
  isOpen: boolean
  title: string
  description: string
  confirmText?: string
  isDestructive?: boolean
  requireReason?: boolean
  onClose: () => void
  onConfirm: (reason: string) => Promise<void>
}

export const ActionReasonModal: React.FC<ActionReasonModalProps> = ({
  isOpen,
  title,
  description,
  confirmText = 'Confirmar Ação',
  isDestructive = true,
  requireReason = true,
  onClose,
  onConfirm
}) => {
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen) return null

  const handleConfirm = async () => {
    if (requireReason && !reason.trim()) {
      setError('O motivo desta ação é obrigatório para fins de auditoria e conformidade.')
      return
    }

    try {
      setSubmitting(true)
      setError(null)
      await onConfirm(reason.trim())
      setReason('')
      onClose()
    } catch (e: any) {
      setError(e?.message || 'Falha ao executar ação.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(15, 23, 42, 0.65)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '1rem',
      backdropFilter: 'blur(4px)'
    }}>
      <div style={{
        background: '#fff',
        borderRadius: 12,
        width: '100%',
        maxWidth: 480,
        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
        overflow: 'hidden'
      }}>
        <div style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {isDestructive && <AlertTriangle size={20} color="#ef4444" />}
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
              {title}
            </h3>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '1.5rem' }}>
          <p style={{ margin: '0 0 1rem 0', fontSize: '0.9rem', color: '#475569', lineHeight: 1.5 }}>
            {description}
          </p>

          {error && (
            <div style={{
              background: '#fef2f2',
              color: '#b91c1c',
              padding: '0.75rem',
              borderRadius: 6,
              fontSize: '0.825rem',
              marginBottom: '1rem'
            }}>
              {error}
            </div>
          )}

          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
            Motivo / Justificativa {requireReason && <span style={{ color: '#ef4444' }}>*</span>}
          </label>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Descreva detalhadamente o motivo que será registrado no log de auditoria..."
            rows={3}
            style={{
              width: '100%',
              padding: '0.6rem',
              borderRadius: 6,
              border: '1px solid #cbd5e1',
              fontSize: '0.875rem',
              fontFamily: 'inherit',
              boxSizing: 'border-box',
              outline: 'none',
              resize: 'vertical'
            }}
          />
        </div>

        <div style={{
          padding: '1rem 1.5rem',
          background: '#f8fafc',
          borderTop: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '0.75rem'
        }}>
          <button
            onClick={onClose}
            disabled={submitting}
            style={{
              padding: '0.55rem 1rem',
              borderRadius: 6,
              border: '1px solid #cbd5e1',
              background: '#fff',
              color: '#475569',
              fontWeight: 600,
              fontSize: '0.85rem',
              cursor: 'pointer'
            }}
          >
            Cancelar
          </button>
          <button
            onClick={handleConfirm}
            disabled={submitting}
            style={{
              padding: '0.55rem 1.25rem',
              borderRadius: 6,
              border: 'none',
              background: isDestructive ? '#dc2626' : '#0284c7',
              color: '#fff',
              fontWeight: 600,
              fontSize: '0.85rem',
              cursor: 'pointer'
            }}
          >
            {submitting ? 'Gravando auditoria...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}
