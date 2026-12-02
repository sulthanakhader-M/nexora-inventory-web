import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { rpc } from '../lib/supabase'
import { useCategories } from '../features/common/lookups'
import { useCompany } from '../context/AuthContext'
import { Card, PageHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Feedback'
import { DataTable, type Column } from '../components/ui/DataTable'
import { SelectField } from '../components/ui/Fields'
import { downloadCsv } from '../lib/csv'
import { formatMoney, formatQty, toNumber } from '../lib/format'
import { friendlyError } from '../lib/errors'

export interface ValuationRow {
  product_id: string; product_name: string; sku: string | null; category_name: string | null; unit_of_measurement: string | null
  current_quantity: number; weighted_average_cost: number; stock_value: number; selling_price: number | null; retail_value: number; is_active: boolean
}

export default function ValuationPage() {
  const { company } = useCompany()
  const categories = useCategories()
  const [category, setCategory] = useState('')
  const [zero, setZero] = useState(false)
  const [inactive, setInactive] = useState(false)
  const cur = company.currency_code

  const q = useQuery({
    queryKey: ['reports', 'valuation', company.id, category, zero, inactive],
    queryFn: () => rpc<ValuationRow[]>('get_stock_valuation', { p_category_id: category || null, p_include_zero: zero, p_include_inactive: inactive }),
  })
  const rows = q.data ?? []
  const totals = useMemo(() => ({ cost: rows.reduce((s, r) => s + toNumber(r.stock_value), 0), retail: rows.reduce((s, r) => s + toNumber(r.retail_value), 0) }), [rows])

  const columns: Column<ValuationRow>[] = [
    { key: 'n', header: 'Product', sortValue: (r) => r.product_name, render: (r) => <div><p className="font-medium text-slate-800">{r.product_name}</p>{r.sku && <p className="text-xs text-slate-500">{r.sku}</p>}</div> },
    { key: 'c', header: 'Category', render: (r) => r.category_name ?? '-' },
    { key: 'q', header: 'Quantity', align: 'right', sortValue: (r) => toNumber(r.current_quantity), render: (r) => `${formatQty(r.current_quantity)} ${r.unit_of_measurement ?? ''}` },
    { key: 'w', header: 'Avg cost', align: 'right', render: (r) => formatMoney(r.weighted_average_cost, cur) },
    { key: 'v', header: 'Stock value', align: 'right', sortValue: (r) => toNumber(r.stock_value), render: (r) => <span className="font-medium">{formatMoney(r.stock_value, cur)}</span> },
    { key: 'rv', header: 'At selling price', align: 'right', render: (r) => formatMoney(r.retail_value, cur) },
    { key: 's', header: '', render: (r) => (r.is_active ? null : <Badge>Inactive</Badge>) },
  ]

  return (
    <div>
      <PageHeader title="Inventory Valuation" subtitle="Current stock valued at weighted average cost"
        actions={<Button variant="secondary" disabled={rows.length === 0} onClick={() => downloadCsv('inventory-valuation.csv',
          ['Product', 'SKU', 'Category', 'Quantity', 'Unit', 'Average cost', 'Stock value', 'Selling price', 'Value at selling price'],
          rows.map((r) => [r.product_name, r.sku, r.category_name, r.current_quantity, r.unit_of_measurement, r.weighted_average_cost, r.stock_value, r.selling_price, r.retail_value]))}>Export CSV</Button>} />
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Total stock value (cost)</p><p className="mt-1 text-2xl font-semibold text-slate-900">{formatMoney(totals.cost, cur)}</p></div>
        <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Value at selling price</p><p className="mt-1 text-2xl font-semibold text-slate-900">{formatMoney(totals.retail, cur)}</p></div>
      </div>
      <Card>
        <div className="mb-3 flex flex-wrap items-end gap-4">
          <div className="w-56"><SelectField label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>{(categories.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</SelectField></div>
          <label className="flex items-center gap-2 pb-2 text-sm text-slate-600"><input type="checkbox" checked={zero} onChange={(e) => setZero(e.target.checked)} /> Include zero stock</label>
          <label className="flex items-center gap-2 pb-2 text-sm text-slate-600"><input type="checkbox" checked={inactive} onChange={(e) => setInactive(e.target.checked)} /> Include inactive</label>
        </div>
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.product_id} loading={q.isLoading} error={q.isError ? friendlyError(q.error) : null} onRetry={() => void q.refetch()}
          searchText={(r) => `${r.product_name} ${r.sku ?? ''}`} pageSize={25} emptyTitle="No stock to value" />
      </Card>
    </div>
  )
}
