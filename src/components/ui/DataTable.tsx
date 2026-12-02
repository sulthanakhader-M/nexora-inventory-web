import { useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { EmptyState, ErrorState, Spinner } from './Feedback'

export interface Column<T> {
  key: string
  header: string
  render?: (row: T) => ReactNode
  /** Provide to make the column sortable. */
  sortValue?: (row: T) => string | number | null
  align?: 'left' | 'right' | 'center'
  className?: string
}

interface Props<T> {
  columns: Column<T>[]
  rows: T[] | undefined
  rowKey: (row: T) => string
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  /** Provide to show a search box (client-side filter). */
  searchText?: (row: T) => string
  searchPlaceholder?: string
  pageSize?: number
  emptyTitle?: string
  emptyHint?: string
  toolbar?: ReactNode
  onRowClick?: (row: T) => void
}

const alignClass = { left: 'text-left', right: 'text-right', center: 'text-center' }

export function DataTable<T>({
  columns, rows, rowKey, loading, error, onRetry, searchText, searchPlaceholder = 'Search...',
  pageSize = 10, emptyTitle = 'Nothing to show', emptyHint, toolbar, onRowClick,
}: Props<T>) {
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(0)

  const processed = useMemo(() => {
    let out = rows ?? []
    const q = query.trim().toLowerCase()
    if (q && searchText) out = out.filter((r) => searchText(r).toLowerCase().includes(q))
    const col = columns.find((c) => c.key === sortKey)
    if (col?.sortValue) {
      const get = col.sortValue
      out = [...out].sort((a, b) => {
        const av = get(a), bv = get(b)
        if (av === bv) return 0
        if (av === null) return 1
        if (bv === null) return -1
        const cmp = av < bv ? -1 : 1
        return sortDir === 'asc' ? cmp : -cmp
      })
    }
    return out
  }, [rows, query, searchText, sortKey, sortDir, columns])

  const pages = Math.max(1, Math.ceil(processed.length / pageSize))
  const safePage = Math.min(page, pages - 1)
  const visible = processed.slice(safePage * pageSize, safePage * pageSize + pageSize)

  function toggleSort(key: string) {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else { setSortKey(key); setSortDir('asc') }
    setPage(0)
  }

  return (
    <div>
      {(searchText || toolbar) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {searchText ? (
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input value={query} onChange={(e) => { setQuery(e.target.value); setPage(0) }} placeholder={searchPlaceholder} aria-label="Search"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
            </div>
          ) : <span />}
          {toolbar}
        </div>
      )}

      {error ? <ErrorState message={error} onRetry={onRetry} />
        : loading ? <Spinner />
        : processed.length === 0 ? <EmptyState title={query ? 'No matching results' : emptyTitle} hint={query ? 'Try a different search.' : emptyHint} />
        : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <th key={c.key} scope="col" className={`whitespace-nowrap px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500 ${alignClass[c.align ?? 'left']}`}>
                        {c.sortValue ? (
                          <button onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-slate-800">
                            {c.header}
                            {sortKey === c.key && (sortDir === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
                          </button>
                        ) : c.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visible.map((row) => (
                    <tr key={rowKey(row)} onClick={onRowClick ? () => onRowClick(row) : undefined} className={onRowClick ? 'cursor-pointer hover:bg-slate-50' : ''}>
                      {columns.map((c) => (
                        <td key={c.key} className={`px-3 py-2.5 text-slate-700 ${alignClass[c.align ?? 'left']} ${c.className ?? ''}`}>
                          {c.render ? c.render(row) : String((row as unknown as Record<string, unknown>)[c.key] ?? '-')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pages > 1 && (
              <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                <span>{processed.length} records</span>
                <div className="flex items-center gap-2">
                  <button aria-label="Previous page" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} className="rounded border border-slate-300 p-1 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
                  <span>Page {safePage + 1} of {pages}</span>
                  <button aria-label="Next page" disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)} className="rounded border border-slate-300 p-1 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
                </div>
              </div>
            )}
          </>
        )}
    </div>
  )
}
