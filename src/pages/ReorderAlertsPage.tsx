import { useQuery } from '@tanstack/react-query'
import { getReorderAlerts } from '../features/dashboard/api'
import { useCompany } from '../context/AuthContext'
import { Card, PageHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Feedback'
import { DataTable, type Column } from '../components/ui/DataTable'
import { downloadCsv } from '../lib/csv'
import { formatQty } from '../lib/format'
import { friendlyError } from '../lib/errors'
import type { ReorderAlert } from '../types/domain'

export default function ReorderAlertsPage() {
  const { company } = useCompany()
  const q = useQuery({ queryKey: ['stock', 'alerts', company.id], queryFn: getReorderAlerts })
  const rows = q.data ?? []

  const columns: Column<ReorderAlert>[] = [
    { key: 'n', header: 'Product', sortValue: (r) => r.product_name, render: (r) => <div><p className="font-medium text-slate-800">{r.product_name}</p>{r.sku && <p className="text-xs text-slate-500">{r.sku}</p>}</div> },
    { key: 'c', header: 'Category', render: (r) => r.category_name ?? '-' },
    { key: 'q', header: 'In stock', align: 'right', sortValue: (r) => r.current_quantity, render: (r) => `${formatQty(r.current_quantity)} ${r.unit_of_measurement ?? ''}` },
    { key: 'l', header: 'Reorder level', align: 'right', render: (r) => formatQty(r.reorder_level) },
    { key: 's', header: 'Short by', align: 'right', sortValue: (r) => r.shortfall, render: (r) => <span className="font-medium text-red-600">{formatQty(r.shortfall)}</span> },
    { key: 'st', header: 'Status', render: (r) => (r.alert_level === 'out_of_stock' ? <Badge tone="red">Out of stock</Badge> : <Badge tone="amber">Low stock</Badge>) },
  ]

  return (
    <div>
      <PageHeader title="Reorder Alerts" subtitle="Active products at or below their reorder level"
        actions={<Button variant="secondary" disabled={rows.length === 0} onClick={() => downloadCsv('reorder-alerts.csv', ['Product', 'SKU', 'Category', 'In stock', 'Reorder level', 'Short by', 'Status'],
          rows.map((r) => [r.product_name, r.sku, r.category_name, r.current_quantity, r.reorder_level, r.shortfall, r.alert_level]))}>Export CSV</Button>} />
      <Card>
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.product_id} loading={q.isLoading} error={q.isError ? friendlyError(q.error) : null} onRetry={() => void q.refetch()}
          searchText={(r) => `${r.product_name} ${r.sku ?? ''}`} pageSize={25}
          emptyTitle="All stock levels are healthy" emptyHint="Set a reorder level on a product to get alerts." />
      </Card>
    </div>
  )
}
