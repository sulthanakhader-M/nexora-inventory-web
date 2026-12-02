import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useAuth, useCompany } from '../context/AuthContext'
import { Card, PageHeader } from '../components/ui/Card'
import { DataTable, type Column } from '../components/ui/DataTable'
import { StockEntryForm } from '../features/stock/StockEntryForm'
import { getRecentMovements } from '../features/dashboard/api'
import { formatDate, formatMoney, formatQty } from '../lib/format'
import { friendlyError } from '../lib/errors'
import { isBuilt } from '../config/builtRoutes'
import type { RecentMovement } from '../types/domain'

export default function StockEntryPage({ kind }: { kind: 'inward' | 'outward' }) {
  const { can } = useAuth()
  const { company } = useCompany()
  const [formKey, setFormKey] = useState(0)
  const inward = kind === 'inward'
  const canCreate = can(`stock_${kind}.create`)

  const recent = useQuery({ queryKey: ['stock', 'recent', kind, company.id], queryFn: () => getRecentMovements(kind, 10) })

  const columns: Column<RecentMovement>[] = [
    { key: 'd', header: 'Date', render: (r) => formatDate(r.transaction_date) },
    { key: 'p', header: 'Product', render: (r) => <span className="font-medium text-slate-800">{r.product_name}</span> },
    { key: 'q', header: 'Qty', align: 'right', render: (r) => formatQty(inward ? r.quantity_in : r.quantity_out) },
    { key: 'r', header: 'Rate', align: 'right', render: (r) => (r.rate != null ? formatMoney(r.rate, company.currency_code) : '-') },
    { key: 'ref', header: 'Reference', render: (r) => r.reference_number ?? '-' },
  ]

  return (
    <div>
      <PageHeader title={inward ? 'Stock Inward' : 'Stock Outward'}
        subtitle={inward ? 'Record purchases and stock received' : 'Record stock issued out (invoices post outward stock automatically)'}
        actions={isBuilt('/stock-drafts') ? <Link to="/stock-drafts" className="text-sm font-medium text-indigo-600 hover:underline">View draft entries</Link> : undefined} />
      {canCreate ? (
        <Card title={inward ? 'New inward entry' : 'New outward entry'} className="mb-6">
          <StockEntryForm key={formKey} kind={kind} onDone={() => setFormKey((k) => k + 1)} />
        </Card>
      ) : <p className="mb-6 rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-600">You can view entries but your role cannot create them.</p>}
      <Card title="Recent posted entries">
        <DataTable columns={columns} rows={recent.data} rowKey={(r) => r.id} loading={recent.isLoading} error={recent.isError ? friendlyError(recent.error) : null}
          onRetry={() => void recent.refetch()} pageSize={10} emptyTitle="Nothing posted yet" />
      </Card>
    </div>
  )
}
