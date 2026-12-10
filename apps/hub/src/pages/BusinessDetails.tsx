import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Building2,
  Users,
  Grid,
  History,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
  PauseCircle,
  PlayCircle
} from 'lucide-react'
import { BusinessAdminService } from '../services/businessAdminService'
import { ActionReasonModal } from '../components/ActionReasonModal'
import { usePermissions } from '../hooks/usePermissions'
import type { Business, BusinessMember, BusinessModule, BusinessModuleRequest } from '@tambli/types'
import './BusinessDetails.css'

export default function BusinessDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { can } = usePermissions()

  const [business, setBusiness] = useState<Business | null>(null)
  const [members, setMembers] = useState<BusinessMember[]>([])
  const [modules, setModules] = useState<BusinessModule[]>([])
  const [history, setHistory] = useState<BusinessModuleRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'dados' | 'membros' | 'modulos' | 'historico'>('dados')

  // Modal de Motivo Obrigatório
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean
    title: string
    description: string
    confirmText?: string
    isDestructive?: boolean
    onConfirm: (reason: string) => Promise<void>
  }>({
    isOpen: false,
    title: '',
    description: '',
    onConfirm: async () => {}
  })

  const loadData = async () => {
    if (!id) return
    setLoading(true)
    setError(null)
    try {
      const data = await BusinessAdminService.getBusinessDetails(id)
      setBusiness(data.business)
      setMembers(data.members)
      setModules(data.modules)
      setHistory(data.requestsHistory)
    } catch (err: any) {
      setError(err?.message || 'Falha ao carregar dados da empresa.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [id])

  if (loading) {
    return (
      <div className="hub-page">
        <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
          Carregando ficha da empresa...
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="hub-page">
        <div style={{ padding: '3rem', textAlign: 'center' }}>
          <p style={{ color: '#ef4444', fontWeight: 600 }}>{error}</p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12 }}>
            <button onClick={loadData} className="hub-btn hub-btn-primary">
              Tentar Novamente
            </button>
            <button onClick={() => navigate('/hub/negocios')} className="hub-btn hub-btn-secondary">
              Voltar para Empresas
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!business) {
    return (
      <div className="hub-page">
        <div style={{ padding: '3rem', textAlign: 'center' }}>
          <p style={{ color: '#ef4444', fontWeight: 600 }}>Empresa não encontrada no banco de dados.</p>
          <button onClick={() => navigate('/hub/negocios')} className="hub-btn-secondary">
            Voltar para Empresas
          </button>
        </div>
      </div>
    )
  }

  // Ações de Status da Empresa (Suspender / Bloquear / Reativar)
  const handleTriggerBusinessStatus = (newStatus: 'active' | 'suspended' | 'blocked') => {
    const isDestructive = newStatus !== 'active'
    const title = newStatus === 'active' ? 'Reativar Conta da Empresa' : newStatus === 'suspended' ? 'Suspender Conta da Empresa' : 'Bloquear Conta da Empresa'
    const desc = newStatus === 'active'
      ? `Confirma a reativação da conta de "${business.trade_name}"?`
      : `ATENÇÃO: A alteração para "${newStatus.toUpperCase()}" pausará ou revogará os acessos dos membros. O motivo é obrigatório para auditoria.`

    setModalConfig({
      isOpen: true,
      title,
      description: desc,
      isDestructive,
      confirmText: newStatus === 'active' ? 'Reativar Conta' : 'Confirmar Alteração',
      onConfirm: async (reason: string) => {
        const res = await BusinessAdminService.setBusinessStatus(business.id, newStatus, reason)
        if (!res.success) throw new Error(res.error)
        await loadData()
      }
    })
  }

  // Ações de Módulos (Conceder / Suspender / Bloquear)
  const handleTriggerModuleStatus = (moduleKey: string, newStatus: 'active' | 'suspended' | 'blocked' | 'available') => {
    const title = newStatus === 'active' ? `Conceder Módulo ${moduleKey.toUpperCase()}` : `Alterar Módulo ${moduleKey.toUpperCase()} para ${newStatus.toUpperCase()}`
    const desc = `Esta ação atualizará atomicamente a capacidade da empresa no banco e gravará log em audit_logs.`

    setModalConfig({
      isOpen: true,
      title,
      description: desc,
      isDestructive: newStatus !== 'active',
      confirmText: 'Confirmar Módulo',
      onConfirm: async (reason: string) => {
        const res = await BusinessAdminService.setModuleStatus(business.id, moduleKey, newStatus, reason)
        if (!res.success) throw new Error(res.error)
        await loadData()
      }
    })
  }

  return (
    <div className="hub-page biz-details-container">
      {/* Header com Voltar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
        <button
          onClick={() => navigate('/hub/negocios')}
          className="hub-btn-icon"
          title="Voltar para Empresas"
          style={{ padding: '6px 12px', border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: '#475569' }}
        >
          <ArrowLeft size={16} /> Voltar
        </button>
        <span style={{ fontSize: 13, color: '#94a3b8' }}>/ Gestão de Empresas / Ficha</span>
      </div>

      {/* Cartão Superior com Status e Ações Rápidas */}
      <div className="biz-details-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ width: 48, height: 48, borderRadius: 12, background: '#e0f2fe', color: '#0369a1', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 20 }}>
            <Building2 size={26} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: '#0f172a' }}>
              {business.trade_name}
            </h1>
            <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
              {business.legal_name} • Documento: {business.document || 'Não informado'}
            </div>
          </div>
        </div>

        {/* Status e Ações Administrativas de Conta */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{
            padding: '4px 12px',
            borderRadius: 9999,
            fontSize: 12,
            fontWeight: 700,
            background: business.status === 'active' ? '#dcfce7' : business.status === 'suspended' ? '#fee2e2' : '#fef3c7',
            color: business.status === 'active' ? '#15803d' : business.status === 'suspended' ? '#b91c1c' : '#b45309'
          }}>
            Conta: {business.status.toUpperCase()}
          </span>

          {can('businesses.status_manage') && (
            <div style={{ display: 'flex', gap: 6 }}>
              {business.status !== 'active' && (
                <button
                  onClick={() => handleTriggerBusinessStatus('active')}
                  className="hub-btn-primary"
                  style={{ fontSize: 12, padding: '6px 12px' }}
                >
                  <PlayCircle size={14} style={{ marginRight: 4 }} /> Ativar Conta
                </button>
              )}
              {business.status === 'active' && (
                <button
                  onClick={() => handleTriggerBusinessStatus('suspended')}
                  style={{ background: '#fff', border: '1px solid #fca5a5', color: '#dc2626', borderRadius: 6, padding: '6px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                >
                  <PauseCircle size={14} style={{ marginRight: 4 }} /> Suspender
                </button>
              )}
              {business.status !== 'blocked' && (
                <button
                  onClick={() => handleTriggerBusinessStatus('blocked')}
                  style={{ background: '#1e293b', border: 'none', color: '#fff', borderRadius: 6, padding: '6px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                >
                  <Lock size={14} style={{ marginRight: 4 }} /> Bloquear
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="biz-tabs-nav">
        <button
          className={`biz-tab-btn ${activeTab === 'dados' ? 'active' : ''}`}
          onClick={() => setActiveTab('dados')}
        >
          Dados Cadastrais
        </button>
        <button
          className={`biz-tab-btn ${activeTab === 'membros' ? 'active' : ''}`}
          onClick={() => setActiveTab('membros')}
        >
          Equipe ({members.length})
        </button>
        <button
          className={`biz-tab-btn ${activeTab === 'modulos' ? 'active' : ''}`}
          onClick={() => setActiveTab('modulos')}
        >
          Capacidades & Módulos ({modules.length})
        </button>
        <button
          className={`biz-tab-btn ${activeTab === 'historico' ? 'active' : ''}`}
          onClick={() => setActiveTab('historico')}
        >
          Histórico de Solicitações ({history.length})
        </button>
      </div>

      {/* ABA 1: DADOS CADASTRAIS */}
      {activeTab === 'dados' && (
        <div className="biz-card-section">
          <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '1.25rem', color: '#0f172a' }}>
            Informações do Registro
          </h3>
          <div className="biz-grid-2">
            <div className="biz-data-item">
              <span className="biz-data-label">Razão Social</span>
              <span className="biz-data-val">{business.legal_name}</span>
            </div>
            <div className="biz-data-item">
              <span className="biz-data-label">Nome Fantasia</span>
              <span className="biz-data-val">{business.trade_name}</span>
            </div>
            <div className="biz-data-item">
              <span className="biz-data-label">Documento (CNPJ/CPF)</span>
              <span className="biz-data-val">{business.document || 'Não informado'}</span>
            </div>
            <div className="biz-data-item">
              <span className="biz-data-label">Status KYC</span>
              <span className="biz-data-val" style={{ textTransform: 'capitalize' }}>{business.kyc_status}</span>
            </div>
            <div className="biz-data-item">
              <span className="biz-data-label">Data de Registro</span>
              <span className="biz-data-val">{business.created_at ? new Date(business.created_at).toLocaleString('pt-BR') : '—'}</span>
            </div>
            <div className="biz-data-item">
              <span className="biz-data-label">Identificador (UUID)</span>
              <span className="biz-data-val" style={{ fontFamily: 'monospace', fontSize: 12 }}>{business.id}</span>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: EQUIPE */}
      {activeTab === 'membros' && (
        <div className="biz-card-section">
          <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '1rem', color: '#0f172a' }}>
            Colaboradores Vinculados
          </h3>
          {members.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.875rem' }}>Nenhum membro cadastrado.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {members.map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.85rem 1rem',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    background: '#f8fafc'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>User ID: {m.user_id}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Papel: {m.role.toUpperCase()}</div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 9999, background: m.is_active ? '#dcfce7' : '#fee2e2', color: m.is_active ? '#15803d' : '#b91c1c' }}>
                    {m.is_active ? 'ATIVO' : 'INATIVO'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 3: CAPACIDADES E MÓDULOS */}
      {activeTab === 'modulos' && (
        <div className="biz-card-section">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: '#0f172a' }}>
              Capacidades Atuais da Empresa
            </h3>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {modules.map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '1rem',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  background: '#fff'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#0f172a' }}>
                      {m.module_key.toUpperCase()}
                    </span>
                    <span style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: 9999,
                      background: m.status === 'active' ? '#dcfce7' : m.status === 'suspended' ? '#fee2e2' : '#f1f5f9',
                      color: m.status === 'active' ? '#15803d' : m.status === 'suspended' ? '#b91c1c' : '#475569'
                    }}>
                      {m.status.toUpperCase()}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    Política: {m.activation_policy} | Visibilidade: {m.visibility}
                  </div>
                </div>

                {/* Ações Granulares do Módulo */}
                <div style={{ display: 'flex', gap: 6 }}>
                  {m.status !== 'active' && can('modules.grant') && (
                    <button
                      onClick={() => handleTriggerModuleStatus(m.module_key, 'active')}
                      style={{ padding: '4px 10px', fontSize: 11, fontWeight: 600, borderRadius: 6, border: '1px solid #bbf7d0', background: '#f0fdf4', color: '#16a34a', cursor: 'pointer' }}
                    >
                      Conceder / Ativar
                    </button>
                  )}
                  {m.status === 'active' && can('modules.suspend') && (
                    <button
                      onClick={() => handleTriggerModuleStatus(m.module_key, 'suspended')}
                      style={{ padding: '4px 10px', fontSize: 11, fontWeight: 600, borderRadius: 6, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', cursor: 'pointer' }}
                    >
                      Suspender
                    </button>
                  )}
                  {m.status !== 'blocked' && can('modules.block') && (
                    <button
                      onClick={() => handleTriggerModuleStatus(m.module_key, 'blocked')}
                      style={{ padding: '4px 10px', fontSize: 11, fontWeight: 600, borderRadius: 6, border: '1px solid #cbd5e1', background: '#0f172a', color: '#fff', cursor: 'pointer' }}
                    >
                      Bloquear
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ABA 4: HISTÓRICO DE SOLICITAÇÕES */}
      {activeTab === 'historico' && (
        <div className="biz-card-section">
          <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '1rem', color: '#0f172a' }}>
            Histórico Imutável de Solicitações & Análises
          </h3>
          {history.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.875rem' }}>Nenhuma solicitação registrada até o momento.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {history.map((req) => (
                <div
                  key={req.id}
                  style={{
                    padding: '1rem',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    background: req.status === 'approved' ? '#f0fdf4' : req.status === 'rejected' ? '#fef2f2' : '#f8fafc'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                      Módulo: {req.module_key.toUpperCase()}
                    </div>
                    <span style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: 9999,
                      background: req.status === 'approved' ? '#dcfce7' : req.status === 'rejected' ? '#fee2e2' : '#fef3c7',
                      color: req.status === 'approved' ? '#15803d' : req.status === 'rejected' ? '#b91c1c' : '#b45309'
                    }}>
                      {req.status.toUpperCase()}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.8rem', color: '#475569', marginBottom: 4 }}>
                    Solicitado em: {new Date(req.requested_at).toLocaleString('pt-BR')}
                    {req.reviewed_at && ` • Analisado em: ${new Date(req.reviewed_at).toLocaleString('pt-BR')}`}
                  </div>

                  {req.decision_reason && (
                    <div style={{ marginTop: 6, padding: '0.5rem', background: '#fff', borderRadius: 4, border: '1px dashed #cbd5e1', fontSize: '0.8rem', color: '#334155' }}>
                      <strong>Motivo / Parecer:</strong> {req.decision_reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Reutilizável de Justificativa */}
      <ActionReasonModal
        isOpen={modalConfig.isOpen}
        title={modalConfig.title}
        description={modalConfig.description}
        confirmText={modalConfig.confirmText}
        isDestructive={modalConfig.isDestructive}
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))}
        onConfirm={modalConfig.onConfirm}
      />
    </div>
  )
}
