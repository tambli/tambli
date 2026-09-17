/**
 * HubDataTable — Componente Global de Tabela do TEKNIX HUB
 *
 * Padrão oficial para TODAS as listagens administrativas.
 * Inclui: checkbox, busca, filtros, ordenação, exportação, bulk actions, paginação.
 */

import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { MoreVertical, Package, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { HubTableToolbar, type SortOption } from './HubTableToolbar'
import type { BulkAction } from './HubBulkActions'
import type { ExportColumn, ExportRow } from '../../../lib/exportTable'
import './HubDataTable.css'

// ── Column definition ─────────────────────────────────────────
export interface HubColumn<T = any> {
  key: string
  label: string
  width?: string
  minWidth?: string
  align?: 'left' | 'center' | 'right'
  sortable?: boolean
  /** Função de render da célula */
  render?: (row: T) => React.ReactNode
  /** Campo para exportação (valor texto) */
  exportValue?: (row: T) => string | number
}

// ── Props ─────────────────────────────────────────────────────
export interface HubDataTableProps<T extends { id: string }> {
  /** Título da página */
  title: string
  /** Subtítulo / descrição */
  description?: string
  /** Botões do header (Novo, Importar, etc.) */
  headerActions?: React.ReactNode
  /** Ações exibidas acima da toolbar da tabela */
  headerTopActions?: React.ReactNode
  /** Colunas */
  columns: HubColumn<T>[]
  /** Dados já filtrados e carregados */
  rows: T[]
  /** Loading state */
  loading?: boolean
  /** Campo de busca */
  searchValue?: string
  onSearchChange?: (v: string) => void
  searchPlaceholder?: string
  /** Filtros */
  onFilter?: () => void
  filterActive?: boolean
  /** Ordenação */
  sortOptions?: SortOption[]
  currentSort?: string
  onSortChange?: (v: string) => void
  /** Ações em massa */
  bulkActions?: BulkAction[]
  entityLabel?: string
  /** Ações da linha (menu 3 pontos) */
  renderRowActions?: (row: T, onClose: () => void) => React.ReactNode
  /** Exportação */
  exportColumns?: ExportColumn[]
  exportTitle?: string
  exportFilename?: string
  activeFilters?: string
  /** Estado vazio */
  emptyMessage?: string
  emptyDescription?: string
  /** Paginação */
  pageSize?: number
  pageSizeOptions?: number[]
  /** Contador */
  totalCount?: number
  /** Ação ao clicar na linha da tabela */
  onRowClick?: (row: T) => void
  /** Extra na toolbar */
  toolbarExtra?: React.ReactNode
}

// ── Skeleton ──────────────────────────────────────────────────
function TableSkeleton({ columns, rows = 6 }: { columns: number; rows?: number }) {
  return (
    <div className="hub-table-skeleton">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="hub-skeleton-row"
          style={{ gridTemplateColumns: `20px repeat(${columns - 1}, 1fr) 40px` }}
        >
          <div className="hub-skeleton-cell" style={{ width: 15, height: 15, borderRadius: 4 }} />
          {Array.from({ length: columns - 1 }).map((_, j) => (
            <div key={j} className="hub-skeleton-cell" style={{ width: j === 0 ? '60%' : '80%' }} />
          ))}
          <div className="hub-skeleton-cell" style={{ width: 20, height: 20, borderRadius: 8, margin: '0 auto' }} />
        </div>
      ))}
    </div>
  )
}

// ── Main component ─────────────────────────────────────────────
export function HubDataTable<T extends { id: string }>({
  title,
  description,
  headerActions,
  headerTopActions,
  columns,
  rows,
  loading = false,
  searchValue = '',
  onSearchChange,
  searchPlaceholder,
  onFilter,
  filterActive,
  sortOptions,
  currentSort,
  onSortChange,
  bulkActions = [],
  entityLabel = 'registro',
  renderRowActions,
  exportColumns,
  exportTitle,
  exportFilename,
  activeFilters,
  emptyMessage = 'Nenhum registro encontrado.',
  emptyDescription,
  pageSize = 10,
  pageSizeOptions = [10, 25, 50, 100],
  totalCount,
  onRowClick,
  toolbarExtra,
}: HubDataTableProps<T>) {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [currentPageSize, setCurrentPageSize] = useState<number>(pageSize || 10)

  // Sincroniza se a prop pageSize mudar
  useEffect(() => {
    if (pageSize) setCurrentPageSize(pageSize)
  }, [pageSize])

  // Fecha menu ao clicar fora
  useEffect(() => {
    function handle() { setOpenMenuId(null) }
    window.addEventListener('click', handle)
    return () => window.removeEventListener('click', handle)
  }, [])

  // Reset seleção ao mudar dados ou tamanho de página
  useEffect(() => {
    setSelectedIds([])
    setPage(1)
  }, [rows.length, currentPageSize])

  // ── Paginação & Limitador ──
  const totalPages = Math.max(1, Math.ceil(rows.length / currentPageSize))
  const startItem = rows.length === 0 ? 0 : (page - 1) * currentPageSize + 1
  const endItem = Math.min(page * currentPageSize, rows.length)
  const paginatedRows = rows.slice((page - 1) * currentPageSize, page * currentPageSize)

  // Gerar páginas visíveis com ellipsis inteligente
  const visiblePages = useMemo(() => {
    const pages: (number | 'ellipsis')[] = []
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i)
    } else {
      pages.push(1)
      if (page > 3) pages.push('ellipsis')

      const start = Math.max(2, page - 1)
      const end = Math.min(totalPages - 1, page + 1)
      for (let i = start; i <= end; i++) {
        if (!pages.includes(i)) pages.push(i)
      }

      if (page < totalPages - 2) pages.push('ellipsis')
      if (!pages.includes(totalPages)) pages.push(totalPages)
    }
    return pages
  }, [page, totalPages])

  // ── Seleção ──
  const allSelected = paginatedRows.length > 0 && paginatedRows.every(r => selectedIds.includes(r.id))
  const someSelected = paginatedRows.some(r => selectedIds.includes(r.id)) && !allSelected

  const headerCheckboxRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = someSelected
    }
  }, [someSelected])

  const toggleSelectAll = useCallback(() => {
    if (allSelected) {
      setSelectedIds(prev => prev.filter(id => !paginatedRows.find(r => r.id === id)))
    } else {
      const newIds = paginatedRows.map(r => r.id)
      setSelectedIds(prev => [...new Set([...prev, ...newIds])])
    }
  }, [allSelected, paginatedRows])

  const toggleRow = useCallback((id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }, [])

  // ── Grid template columns ──
  const colWidths = [
    '20px', // checkbox
    ...columns.map(c => c.width || '1fr'),
    renderRowActions ? '44px' : undefined // ações
  ].filter(Boolean).join(' ')

  // ── Export rows ──
  const resolvedExportCols: ExportColumn[] = (exportColumns && exportColumns.length > 0)
    ? exportColumns
    : (columns.some(c => c.exportValue)
        ? columns.filter(c => c.exportValue).map(c => ({ key: c.key, label: c.label }))
        : columns.map(c => ({ key: c.key, label: c.label }))
      )

  const exportRows: ExportRow[] = rows.map(row => {
    const r: ExportRow = {}
    resolvedExportCols.forEach(col => {
      const hubCol = columns.find(c => c.key === col.key)
      r[col.key] = hubCol?.exportValue ? hubCol.exportValue(row) : String((row as any)[col.key] ?? '')
    })
    return r
  })

  const getRowById = (id: string): ExportRow | undefined => {
    const idx = rows.findIndex(r => r.id === id)
    return idx >= 0 ? exportRows[idx] : undefined
  }

  return (
    <div className="hub-page-container">
      <div className="hub-page-wrapper">

        {headerTopActions && (
          <div className="hub-table-top-actions">
            {headerTopActions}
          </div>
        )}

        {/* ── Toolbar Unificada (Busca + Tabs + Ações + Export + Bulk Actions tudo integrado) ── */}
        {(onSearchChange || headerActions || toolbarExtra || selectedIds.length > 0) && (
          <HubTableToolbar
            searchValue={searchValue}
            onSearchChange={onSearchChange || (() => {})}
            searchPlaceholder={searchPlaceholder}
            onFilter={onFilter}
            filterActive={filterActive}
            sortOptions={sortOptions}
            currentSort={currentSort}
            onSortChange={onSortChange}
            exportColumns={resolvedExportCols}
            exportRows={exportRows}
            selectedIds={selectedIds}
            getRowById={getRowById}
            exportTitle={exportTitle || title}
            exportFilename={exportFilename}
            activeFilters={activeFilters}
            headerActions={headerActions}
            extra={toolbarExtra}
            bulkActions={bulkActions}
            onClearSelection={() => setSelectedIds([])}
            entityLabel={entityLabel}
          />
        )}

        {/* ── Table Card ── */}
        <div className="hub-table-card">

          {/* Header */}
          <div
            className="hub-table-header"
            style={{ gridTemplateColumns: colWidths }}
            role="row"
          >
            {/* Checkbox header */}
            <div className="hub-checkbox-cell">
              <input
                ref={headerCheckboxRef}
                type="checkbox"
                className="hub-checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                aria-label="Selecionar todos"
                disabled={loading || rows.length === 0}
              />
            </div>

            {/* Column headers */}
            {columns.map(col => (
              <div
                key={col.key}
                className="hub-table-header-cell"
                style={{ justifyContent: col.align === 'right' ? 'flex-end' : col.align === 'center' ? 'center' : 'flex-start' }}
                role="columnheader"
              >
                {col.label}
              </div>
            ))}

            {/* Ações header */}
            {renderRowActions && (
              <div className="hub-table-header-cell" style={{ justifyContent: 'flex-end' }}>
                Ações
              </div>
            )}
          </div>

          {/* Body */}
          {loading ? (
            <TableSkeleton columns={columns.length + 2} />
          ) : paginatedRows.length === 0 ? (
            <div className="hub-empty-state" role="status">
              <div className="hub-empty-icon">
                <Package size={22} />
              </div>
              <p className="hub-empty-title">{emptyMessage}</p>
              {emptyDescription && <p className="hub-empty-desc">{emptyDescription}</p>}
            </div>
          ) : (
            paginatedRows.map((row, index) => {
              const isSelected = selectedIds.includes(row.id)
              const isMenuOpen = openMenuId === row.id
              const isNearBottom = index >= Math.max(0, paginatedRows.length - 2) && paginatedRows.length >= 3

              return (
                <div
                  key={row.id}
                  className={`hub-table-row${isSelected ? ' selected' : ''}${isMenuOpen ? ' menu-open' : ''}`}
                  style={{ gridTemplateColumns: colWidths, cursor: onRowClick ? 'pointer' : undefined }}
                  role="row"
                  aria-selected={isSelected}
                  onClick={(e) => {
                    const target = e.target as HTMLElement
                    if (
                      target.closest('.hub-checkbox-cell') ||
                      target.closest('.hub-actions-cell') ||
                      target.closest('a') ||
                      target.closest('button') ||
                      target.closest('input')
                    ) {
                      return
                    }
                    if (onRowClick) {
                      onRowClick(row)
                    }
                  }}
                >
                  {/* Checkbox */}
                  <div className="hub-checkbox-cell">
                    <input
                      type="checkbox"
                      className="hub-checkbox"
                      checked={isSelected}
                      onChange={() => toggleRow(row.id)}
                      aria-label={`Selecionar registro ${row.id}`}
                    />
                  </div>

                  {/* Cells */}
                  {columns.map(col => (
                    <div
                      key={col.key}
                      style={{
                        overflow: 'hidden',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: col.align === 'right' ? 'flex-end' : col.align === 'center' ? 'center' : 'flex-start'
                      }}
                    >
                      {col.render ? col.render(row) : (
                        <span className="hub-cell-text">
                          {String((row as any)[col.key] ?? '—')}
                        </span>
                      )}
                    </div>
                  ))}

                  {/* Row actions */}
                  {renderRowActions && (
                    <div className="hub-actions-cell">
                      <div className="hub-action-wrapper">
                        <button
                          type="button"
                          className={`hub-action-dots-btn${openMenuId === row.id ? ' active' : ''}`}
                          title="Mais opções"
                          aria-label="Mais opções"
                          onClick={e => {
                            e.stopPropagation()
                            setOpenMenuId(openMenuId === row.id ? null : row.id)
                          }}
                        >
                          <MoreVertical size={16} />
                        </button>

                        {openMenuId === row.id && (
                          <div
                            className={`hub-action-dropdown${isNearBottom ? ' dropdown-up' : ''}`}
                            onClick={e => e.stopPropagation()}
                            role="menu"
                          >
                            {renderRowActions(row, () => setOpenMenuId(null))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>

        {/* ── Limitador & Paginação no Final da Página (Padrão TEKNIX Oficial 1:1 com FLOW) ── */}
        {!loading && rows.length > 0 && (
          <div className="hub-table-footer">
            {/* Esquerda: Contador de registros e seletor de limite por página */}
            <div className="hub-footer-left">
              <span className="hub-footer-counter">
                Mostrando <strong className="hub-footer-strong">{startItem}</strong>–<strong className="hub-footer-strong">{endItem}</strong> de <strong className="hub-footer-strong">{rows.length}</strong> {entityLabel}{rows.length !== 1 ? 's' : ''}
              </span>

              <div className="hub-footer-limiter">
                <span className="hub-limiter-label">Exibir</span>
                <select
                  value={currentPageSize}
                  onChange={(e) => {
                    const newSize = Number(e.target.value)
                    setCurrentPageSize(newSize)
                    setPage(1)
                  }}
                  className="hub-page-size-select"
                  aria-label="Itens por página"
                >
                  {pageSizeOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt} por pág.
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Direita: Controles de navegação de páginas */}
            <div className="hub-pagination">
              {/* Primeira página */}
              <button
                type="button"
                className="hub-page-btn hub-page-btn-icon"
                onClick={() => setPage(1)}
                disabled={page <= 1}
                title="Primeira página"
                aria-label="Primeira página"
              >
                <ChevronsLeft size={15} />
              </button>

              {/* Página anterior */}
              <button
                type="button"
                className="hub-page-btn hub-page-btn-text"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
                title="Página anterior"
                aria-label="Página anterior"
              >
                <ChevronLeft size={15} />
                <span className="hub-page-btn-label">Anterior</span>
              </button>

              {/* Números das páginas */}
              <div className="hub-page-numbers">
                {visiblePages.map((p, idx) => {
                  if (p === 'ellipsis') {
                    return (
                      <span key={`ell-${idx}`} className="hub-page-ellipsis">
                        …
                      </span>
                    )
                  }
                  const isCurrent = p === page
                  return (
                    <button
                      key={p}
                      type="button"
                      className={`hub-page-btn${isCurrent ? ' active' : ''}`}
                      onClick={() => setPage(p)}
                      aria-label={`Página ${p}`}
                      aria-current={isCurrent ? 'page' : undefined}
                    >
                      {p}
                    </button>
                  )
                })}
              </div>

              {/* Próxima página */}
              <button
                type="button"
                className="hub-page-btn hub-page-btn-text"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                title="Próxima página"
                aria-label="Próxima página"
              >
                <span className="hub-page-btn-label">Próxima</span>
                <ChevronRight size={15} />
              </button>

              {/* Última página */}
              <button
                type="button"
                className="hub-page-btn hub-page-btn-icon"
                onClick={() => setPage(totalPages)}
                disabled={page >= totalPages}
                title="Última página"
                aria-label="Última página"
              >
                <ChevronsRight size={15} />
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}
