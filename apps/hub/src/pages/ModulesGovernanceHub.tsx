import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  ShieldCheck,
  Clock,
  CheckCircle,
  XCircle,
  Building2,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  AlertTriangle
} from 'lucide-react'
import { BusinessAdminService } from '../services/businessAdminService'
import { ActionReasonModal } from '../components/ActionReasonModal'
import { usePermissions } from '../hooks/usePermissions'
import type { BusinessModuleRequest } from '@tambli/types'
import './ModulesGovernanceHub.css'

export default function ModulesGovernanceHub() {
  const { can } = usePermissions()
  const [requests, setRequests] = useState<BusinessModuleRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Modal para rejeição de solicitação com motivo obrigatório
  const [rejectModalConfig, setRejectModalConfig] = useState<{
    isOpen: boolean
    requestId: string
    businessName: string
    moduleKey: string
  }>({
    isOpen: false,
    requestId: '',
    businessName: '',
    moduleKey: ''
  })

  const loadRequests = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await BusinessAdminService.listPendingRequests()
      setRequests(data)
    } catch (err: any) {
      setError(err?.message || 'Falha ao carregar solicitações de módulos.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadRequests()
  }, [])

  // Ação de Aprovação (Atômica via RPC)
  const handleApprove = async (req: BusinessModuleRequest) => {
    const confirmApprove = window.confirm(
      `Confirma a APROVAÇÃO do módulo ${req.module_key.toUpperCase()} para a empresa "${req.business?.trade_name || req.business_id}"?\n\nEsta ação ativará a capacidade no negócio e gravará a trilha de auditoria no banco.`
    )
    if (!confirmApprove) return

    const res = await BusinessAdminService.governRequest(req.id, 'approved')
    if (!res.success) {
      alert(`Erro ao aprovar solicitação: ${res.error}`)
      return
    }
    await loadRequests()
  }

  // Ação de Rejeição com Motivo Obrigatório (Atômica via RPC)
  const handleConfirmReject = async (reason: string) => {
    const res = await BusinessAdminService.governRequest(rejectModalConfig.requestId, 'rejected', reason)
    if (!res.success) {
      throw new Error(res.error)
    }
    await loadRequests()
  }

  return (
    <div className="hub-page">
      <div className="hub-page-header">
        <div>
          <h1 className="hub-page-title">Governança de Módulos</h1>
          <p className="hub-page-subtitle">
            Mesa de análise e moderação de capacidades reguladas solicitadas pelos negócios da plataforma.
          </p>
        </div>

        <button
          onClick={loadRequests}
          className="hub-btn-secondary"
          disabled={loading}
          style={{ display: 'flex', alignItems: 'center', gap: 6 }}
        >
          <RefreshCw size={15} className={loading ? 'spin' : ''} /> Atualizar Fila
        </button>
      </div>

      <div style={{
        background: '#eff6ff',
        borderLeft: '4px solid #3b82f6',
        padding: '1rem',
        borderRadius: 6,
        fontSize: '0.85rem',
        color: '#1e40af',
        marginBottom: '1.5rem',
        lineHeight: 1.5
      }}>
        <strong>Mesa de Moderação Segura:</strong> Decisões executadas aqui disparam transações atômicas via PostgreSQL Stored Procedure (RPC). O histórico da solicitação, a capacidade operacional da empresa e a trilha de auditoria são comitados simultaneamente.
      </div>

      {error && (
        <div style={{
          padding: '12px 16px',
          marginBottom: '1.5rem',
          borderRadius: 8,
          background: '#fef2f2',
          border: '1px solid #fecaca',
          color: '#b91c1c',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 13,
          fontWeight: 600
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={18} />
            <span>{error}</span>
          </div>
          <button
            onClick={loadRequests}
            className="hub-btn-secondary"
            style={{ padding: '4px 10px', fontSize: 12, cursor: 'pointer' }}
          >
            Tentar novamente
          </button>
        </div>
      )}

      {loading ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
          Carregando fila de solicitações pendentes...
        </div>
      ) : requests.length === 0 ? (
        <div style={{
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
          padding: '3rem 2rem',
          textAlign: 'center'
        }}>
          <CheckCircle size={40} color="#16a34a" style={{ marginBottom: '1rem' }} />
          <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.1rem', color: '#0f172a' }}>
            Fila de Moderação Zerada
          </h3>
          <p style={{ margin: 0, fontSize: '0.875rem', color: '#64748b' }}>
            Não existem solicitações de módulos aguardando análise no momento.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {requests.map((req) => (
            <div key={req.id} className="gov-hub-card">
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                <div style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  background: '#fef3c7',
                  color: '#b45309',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <Clock size={22} />
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span className="gov-badge-module">
                      {req.module_key}
                    </span>
                    <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                      {req.business?.trade_name || 'Empresa sem nome'}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: 4 }}>
                    {req.business?.legal_name} • Doc: {req.business?.document || '—'}
                  </div>

                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                    Solicitado em: {new Date(req.requested_at).toLocaleString('pt-BR')} • Solicitação: {req.id.slice(0, 8)}
                  </div>
                </div>
              </div>

              {/* Botões de Ação de Moderação */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Link
                  to={`/hub/negocios/${req.business_id}`}
                  style={{
                    padding: '0.5rem 0.85rem',
                    borderRadius: 6,
                    border: '1px solid #cbd5e1',
                    background: '#fff',
                    color: '#334155',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4
                  }}
                >
                  <ExternalLink size={13} /> Ficha da Empresa
                </Link>

                {can('modules.review') && (
                  <>
                    <button
                      onClick={() => setRejectModalConfig({
                        isOpen: true,
                        requestId: req.id,
                        businessName: req.business?.trade_name || 'Empresa',
                        moduleKey: req.module_key
                      })}
                      style={{
                        padding: '0.5rem 0.85rem',
                        borderRadius: 6,
                        border: '1px solid #fecaca',
                        background: '#fef2f2',
                        color: '#dc2626',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4
                      }}
                    >
                      <XCircle size={14} /> Rejeitar
                    </button>

                    <button
                      onClick={() => handleApprove(req)}
                      style={{
                        padding: '0.5rem 1rem',
                        borderRadius: 6,
                        border: 'none',
                        background: '#16a34a',
                        color: '#fff',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4
                      }}
                    >
                      <CheckCircle size={14} /> Aprovar
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal de Rejeição com Motivo Obrigatório */}
      <ActionReasonModal
        isOpen={rejectModalConfig.isOpen}
        title={`Rejeitar Solicitação de ${rejectModalConfig.moduleKey.toUpperCase()}`}
        description={`Informe o motivo da recusa para a empresa "${rejectModalConfig.businessName}". Este motivo será exibido ao lojista no painel de negócios e registrado perenemente no log de auditoria.`}
        confirmText="Confirmar Rejeição"
        isDestructive={true}
        requireReason={true}
        onClose={() => setRejectModalConfig(prev => ({ ...prev, isOpen: false }))}
        onConfirm={handleConfirmReject}
      />
    </div>
  )
}
