import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, RefreshCw, Eye, ShieldCheck, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { HubDataTable, type HubColumn } from '../components/ui/HubDataTable'
import { BusinessAdminService, type BusinessWithStats } from '../services/businessAdminService'
import { usePermissions } from '../hooks/usePermissions'

const STATUS_BADGES: Record<string, { label: string; bg: string; color: string }> = {
  active: { label: 'Ativa', bg: '#dcfce7', color: '#15803d' },
  pending: { label: 'Pendente', bg: '#fef3c7', color: '#b45309' },
  suspended: { label: 'Suspensa', bg: '#fee2e2', color: '#b91c1c' },
  blocked: { label: 'Bloqueada', bg: '#f3f4f6', color: '#1f2937' }
}

const KYC_BADGES: Record<string, { label: string; bg: string; color: string }> = {
  verified: { label: 'Verificado', bg: '#dcfce7', color: '#15803d' },
  pending: { label: 'Em Análise', bg: '#fef3c7', color: '#b45309' },
  unverified: { label: 'Não Verificado', bg: '#f1f5f9', color: '#64748b' },
  rejected: { label: 'Recusado', bg: '#fee2e2', color: '#b91c1c' }
}

export default function BusinessesList() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const [businesses, setBusinesses] = useState<BusinessWithStats[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<string>('all')

  const fetchBusinesses = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await BusinessAdminService.listBusinesses()
      setBusinesses(data)
    } catch (err: any) {
      setError(err?.message || 'Não foi possível carregar as empresas do banco de dados.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchBusinesses()
  }, [])

  const filteredBusinesses = useMemo(() => {
    if (statusFilter === 'all') return businesses
    return businesses.filter(b => b.status === statusFilter)
  }, [businesses, statusFilter])

  const columns: HubColumn<BusinessWithStats>[] = [
    {
      key: 'trade_name',
      label: 'Empresa / Negócio',
      render: (b) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 38,
            height: 38,
            borderRadius: 8,
            background: '#e0f2fe',
            color: '#0369a1',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 700,
            fontSize: 16
          }}>
            <Building2 size={20} />
          </div>
          <div>
            <div className="hub-cell-bold">{b.trade_name}</div>
            <div style={{ fontSize: 11, color: '#64748b' }}>
              {b.legal_name} {b.document ? `• ${b.document}` : ''}
            </div>
          </div>
        </div>
      ),
      exportValue: (b) => b.trade_name
    },
    {
      key: 'status',
      label: 'Status da Conta',
      render: (b) => {
        const badge = STATUS_BADGES[b.status] || STATUS_BADGES.pending
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '2px 8px',
            borderRadius: 9999,
            fontSize: 11,
            fontWeight: 600,
            background: badge.bg,
            color: badge.color
          }}>
            {badge.label}
          </span>
        )
      },
      exportValue: (b) => b.status
    },
    {
      key: 'kyc_status',
      label: 'KYC / Documentos',
      render: (b) => {
        const badge = KYC_BADGES[b.kyc_status] || KYC_BADGES.unverified
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '2px 8px',
            borderRadius: 9999,
            fontSize: 11,
            fontWeight: 600,
            background: badge.bg,
            color: badge.color
          }}>
            {b.kyc_status === 'verified' && <ShieldCheck size={12} />}
            {badge.label}
          </span>
        )
      },
      exportValue: (b) => b.kyc_status
    },
    {
      key: 'active_modules_count',
      label: 'Módulos Ativos',
      render: (b) => (
        <div>
          <span className="hub-cell-bold">{b.active_modules_count || 0} ativos</span>
          {b.pending_requests_count ? (
            <div style={{ fontSize: 11, color: '#b45309', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 2 }}>
              <Clock size={11} /> {b.pending_requests_count} em análise
            </div>
          ) : null}
        </div>
      ),
      exportValue: (b) => (b.active_modules_count || 0).toString()
    },
    {
      key: 'created_at',
      label: 'Data de Cadastro',
      render: (b) => (
        <span className="hub-cell-text">
          {b.created_at ? new Date(b.created_at).toLocaleDateString('pt-BR') : '—'}
        </span>
      ),
      exportValue: (b) => b.created_at || ''
    },
    {
      key: 'id',
      label: 'Ações',
      render: (b) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            onClick={() => navigate(`/hub/negocios/${b.id}`)}
            className="hub-btn-icon"
            title="Ver Ficha da Empresa"
            style={{
              padding: '6px 10px',
              borderRadius: 6,
              border: '1px solid #e2e8f0',
              background: '#fff',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 12,
              fontWeight: 600,
              color: '#334155'
            }}
          >
            <Eye size={14} /> Ficha
          </button>
        </div>
      )
    }
  ]

  return (
    <HubDataTable<BusinessWithStats>
      title="Empresas & Negócios"
      description="Control Center de negócios do ecossistema Tambli: gerenciamento de contas, membros e capacidades."
      headerActions={
        <button
          onClick={fetchBusinesses}
          className="hub-btn hub-btn-secondary"
          disabled={loading}
          style={{ display: 'flex', alignItems: 'center', gap: 6 }}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} /> Atualizar
        </button>
      }
      headerTopActions={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
          {error && (
            <div style={{
              padding: '10px 14px',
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
                <AlertTriangle size={16} />
                <span>{error}</span>
              </div>
              <button
                onClick={fetchBusinesses}
                className="hub-btn-secondary"
                style={{ padding: '4px 10px', fontSize: 12, cursor: 'pointer' }}
              >
                Tentar novamente
              </button>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
          {[
            { id: 'all', label: 'Todas as Empresas' },
            { id: 'active', label: 'Ativas' },
            { id: 'pending', label: 'Pendentes' },
            { id: 'suspended', label: 'Suspensas' },
            { id: 'blocked', label: 'Bloqueadas' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              style={{
                padding: '6px 14px',
                borderRadius: 20,
                fontSize: 12,
                fontWeight: 600,
                border: '1px solid',
                borderColor: statusFilter === tab.id ? '#0284c7' : '#e2e8f0',
                background: statusFilter === tab.id ? '#e0f2fe' : '#fff',
                color: statusFilter === tab.id ? '#0369a1' : '#64748b',
                cursor: 'pointer'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      }
      columns={columns}
      rows={filteredBusinesses}
      loading={loading}
      onRowClick={(b) => navigate(`/hub/negocios/${b.id}`)}
      searchPlaceholder="Buscar por nome da empresa ou documento..."
    />
  )
}
