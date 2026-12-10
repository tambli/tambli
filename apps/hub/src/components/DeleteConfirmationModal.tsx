import { useState, useEffect } from 'react'
import { X, AlertTriangle } from 'lucide-react'
import './DeleteConfirmationModal.css'

interface DeleteConfirmationModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  itemName?: string
  description?: string
  actionWord?: string
  actionTitle?: string
  buttonText?: string
}

export default function DeleteConfirmationModal({ 
  isOpen, onClose, onConfirm, itemName, description,
  actionWord = 'EXCLUIR',
  actionTitle = 'Exclusão',
  buttonText = 'Sim, Excluir'
}: DeleteConfirmationModalProps) {
  const [confirmationText, setConfirmationText] = useState('')

  useEffect(() => {
    if (!isOpen) {
      setConfirmationText('')
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const isConfirmed = confirmationText.trim().toUpperCase() === actionWord.toUpperCase()

  const handleConfirm = () => {
    if (isConfirmed) {
      onConfirm()
      setConfirmationText('')
    }
  }

  const handleClose = () => {
    setConfirmationText('')
    onClose()
  }

  return (
    <div 
      className="tk-modal-overlay" 
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
    >
      <div 
        className="tk-modal-card"
        onClick={e => e.stopPropagation()}
      >
        {/* Topo com Ícone de Alerta e Botão Fechar */}
        <div className="tk-modal-header">
          <div className="tk-modal-icon-badge">
            <AlertTriangle size={22} strokeWidth={2.2} />
          </div>
          <button 
            type="button"
            onClick={handleClose} 
            className="tk-modal-close-btn"
            title="Fechar"
            aria-label="Fechar"
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        {/* Título e Texto */}
        <div className="tk-modal-body">
          <h2 className="tk-modal-title">
            Confirmar {actionTitle}
          </h2>
          <p className="tk-modal-text">
            Deseja realmente excluir <strong className="tk-modal-highlight">"{itemName || 'este item'}"</strong>? Esta ação é irreversível.
          </p>
          {description && (
            <p className="tk-modal-description">
              {description}
            </p>
          )}
        </div>

        {/* Campo de Confirmação */}
        <div className="tk-modal-field">
          <label className="tk-modal-label">
            Digite <span className="tk-modal-keyword">{actionWord}</span> para confirmar:
          </label>
          <input 
            type="text" 
            placeholder={`DIGITE ${actionWord}`}
            value={confirmationText}
            onChange={(e) => setConfirmationText(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && isConfirmed) {
                e.preventDefault()
                handleConfirm()
              }
            }}
            className="tk-modal-input"
            autoFocus
          />
        </div>

        {/* Ações com Botões Espaçados */}
        <div className="tk-modal-actions">
          <button 
            type="button"
            onClick={handleClose}
            className="tk-modal-btn tk-modal-btn-cancel"
          >
            Cancelar
          </button>
          <button 
            type="button"
            onClick={handleConfirm}
            disabled={!isConfirmed}
            className="tk-modal-btn tk-modal-btn-confirm"
          >
            {buttonText}
          </button>
        </div>
      </div>
    </div>
  )
}
