import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Boxes, IndianRupee, Package, TriangleAlert, Receipt, Wallet, ClipboardCheck, TrendingUp } from 'lucide-react'
import { useAuth, useCompany } from '../context/AuthContext'
import { Card, PageHeader } from '../components/ui/Card'
import { DataTable, type Column } from '../components/ui/DataTable'
import { Badge } from '../components/ui/Feedback'
import { StatCard } from '../features/dashboard/StatCard'
import * as api from '../features/dashboard/api'
import { addDays, formatDate, formatMoney, formatQty, todayInTz } from '../lib/format'
import { friendlyError } from '../lib/errors'
import { isBuilt } from '../config/builtRoutes'
import type { RecentMovement, ReorderAlert } from '../types/domain'

export default function DashboardPage() {
  const { can } = useAuth()
  const { company } = useCompany()
  const cid = company.id
  const currency = company.currency_code
  const today = todayInTz(company.timezone)
  const from30 = addDays(today, -29)

  const canDash = can('dashboard.view')
  const summary = useQuery({ queryKey: ['dashboard', 'summary', cid], queryFn: api.getDashboardSummary, enabled: canDash })
  const totalQty = useQuery({ queryKey: ['dashboard', 'total-qty', cid], queryFn: api.getTotalStockQuantity, enabled: can('products.view') })
  const inward = useQuery({ queryKey: ['dashboard', 'inward', cid], queryFn: () => api.getRecentMovements('inward'), enabled: can('stock_inward.view') })
  const outward = useQuery({ queryKey: ['dashboard', 'outward', cid], queryFn: () => api.getRecentMovements('outward'), enabled: can('stock_outward.view') })
  const movement = useQuery({ queryKey: ['dashboard', 'movement', cid, from30, today], queryFn: () => api.getStockSummary(from30, today), enabled: can('reports.view') })
  const alerts = useQuery({ queryKey: ['dashboard', 'alerts', cid], queryFn: api.getReorderAlerts, enabled: canDash || can('reports.view') })

  const movementTotals = useMemo(() => {
    const rows = movement.data ?? []
    return {
      received: rows.reduce((s, r) => s + r.received_qty, 0),
      issued: rows.reduce((s, r) => s + r.issued_qty, 0),
      adjusted: rows.reduce((s, r) => s + r.adjusted_qty, 0),
      top: [...rows].filter((r) => r.issued_qty > 0).sort((a, b) => b.issued_qty - a.issued_qty).slice(0, 5),
    }
  }, [movement.data])

  const s = summary.data
  const sumLoading = summary.isLoading
  const sumError = summary.isError

  const movementCols = (kind: 'inward' | 'outward'): Column<RecentMovement>[] => [
    { key: 'date', header: 'Date', render: (r) => formatDate(r.transaction_date) },
    { key: 'product', header: 'Product', render: (r) => <span className="font-medium text-slate-800">{r.product_name}</span> },
    { key: 'qty', header: 'Qty', align: 'right', render: (r) => formatQty(kind === 'inward' ? r.quantity_in : r.quantity_out) },
    { key: 'ref', header: 'Reference', render: (r) => r.reference_number ?? '-' },
  ]

  const alertCols: Column<ReorderAlert>[] = [
    { key: 'name', header: 'Product', render: (r) => <span className="font-medium text-slate-800">{r.product_name}</span> },
    { key: 'qty', header: 'In stock', align: 'right', render: (r) => `${formatQty(r.current_quantity)} ${r.unit_of_measurement ?? ''}` },
    { key: 'lvl', header: 'Reorder level', align: 'right', render: (r) => formatQty(r.reorder_level) },
    { key: 'st', header: 'Status', render: (r) => r.alert_level === 'out_of_stock' ? <Badge tone="red">Out of stock</Badge> : <Badge tone="amber">Low stock</Badge> },
  ]

  return (
    <div>
      <PageHeader title="Dashboard" subtitle={`${company.name} - ${formatDate(today)}`} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {canDash && <StatCard label="Total products" icon={<Package className="h-4 w-4" />} loading={sumLoading} error={sumError} value={s ? formatQty(s.product_count) : undefined} hint="Active products" />}
        {can('products.view') && <StatCard label="Total stock quantity" icon={<Boxes className="h-4 w-4" />} loading={totalQty.isLoading} error={totalQty.isError} value={totalQty.data !== undefined ? formatQty(totalQty.data) : undefined} hint="Units across all products" />}
        {canDash && <StatCard label="Inventory value" icon={<IndianRupee className="h-4 w-4" />} loading={sumLoading} error={sumError} value={s ? formatMoney(s.stock_value, currency) : undefined} hint="At weighted average cost" />}
        {canDash && <StatCard label="Low-stock products" tone="warn" icon={<TriangleAlert className="h-4 w-4" />} loading={sumLoading} error={sumError} value={s ? formatQty(s.low_stock_count) : undefined} hint="At or below reorder level" />}
        {canDash && can('invoices.view') && <StatCard label="Today's sales" icon={<Receipt className="h-4 w-4" />} loading={sumLoading} error={sumError} value={s ? formatMoney(s.today_sales, currency) : undefined} hint="Finalized invoices" />}
        {canDash && can('invoices.view') && <StatCard label="This month's sales" icon={<TrendingUp className="h-4 w-4" />} loading={sumLoading} error={sumError} value={s ? formatMoney(s.month_sales, currency) : undefined} />}
        {canDash && can('invoices.view') && <StatCard label="Unpaid invoices" tone="warn" icon={<Wallet className="h-4 w-4" />} loading={sumLoading} error={sumError} value={s ? formatMoney(s.unpaid_amount, currency) : undefined} hint={s ? `${s.unpaid_count} invoice${s.unpaid_count === 1 ? '' : 's'}` : undefined} />}
        {canDash && can('reconciliation.view') && <StatCard label="Pending stock counts" icon={<ClipboardCheck className="h-4 w-4" />} loading={sumLoading} error={sumError} value={s ? formatQty(s.pending_adjustments) : undefined} hint="Waiting for approval" />}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {can('stock_inward.view') && (
          <Card title="Recent stock inward">
            <DataTable columns={movementCols('inward')} rows={inward.data} rowKey={(r) => r.id} loading={inward.isLoading} error={inward.isError ? friendlyError(inward.error) : null} onRetry={() => void inward.refetch()} pageSize={6} emptyTitle="No stock inward yet" emptyHint="Posted purchase receipts will appear here." />
          </Card>
        )}
        {can('stock_outward.view') && (
          <Card title="Recent stock outward">
            <DataTable columns={movementCols('outward')} rows={outward.data} rowKey={(r) => r.id} loading={outward.isLoading} error={outward.isError ? friendlyError(outward.error) : null} onRetry={() => void outward.refetch()} pageSize={6} emptyTitle="No stock outward yet" emptyHint="Posted stock issues and invoice sales will appear here." />
          </Card>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {can('reports.view') && (
          <Card title="Stock movement - last 30 days">
            {movement.isLoading ? <p className="py-6 text-center text-sm text-slate-500">Loading...</p>
              : movement.isError ? <p className="py-6 text-center text-sm text-red-600">{friendlyError(movement.error)}</p>
              : (
                <>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-lg bg-emerald-50 p-3"><p className="text-xs text-emerald-700">Received</p><p className="text-lg font-semibold text-emerald-800">{formatQty(movementTotals.received)}</p></div>
                    <div className="rounded-lg bg-indigo-50 p-3"><p className="text-xs text-indigo-700">Issued</p><p className="text-lg font-semibold text-indigo-800">{formatQty(movementTotals.issued)}</p></div>
                    <div className="rounded-lg bg-slate-100 p-3"><p className="text-xs text-slate-600">Adjusted (net)</p><p className="text-lg font-semibold text-slate-800">{formatQty(movementTotals.adjusted)}</p></div>
                  </div>
                  <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Most issued products</p>
                  {movementTotals.top.length === 0 ? <p className="text-sm text-slate-500">No stock was issued in this period.</p> : (
                    <ul className="divide-y divide-slate-100 text-sm">
                      {movementTotals.top.map((r) => (
                        <li key={r.product_id} className="flex items-center justify-between py-2"><span className="text-slate-700">{r.product_name}</span><span className="font-medium text-slate-900">{formatQty(r.issued_qty)} {r.unit_of_measurement ?? ''}</span></li>
                      ))}
                    </ul>
                  )}
                </>
              )}
          </Card>
        )}
        {(canDash || can('reports.view')) && (
          <Card title="Reorder alerts" action={isBuilt('/reorder-alerts') ? <Link to="/reorder-alerts" className="text-xs font-medium text-indigo-600 hover:underline">View all</Link> : undefined}>
            <DataTable columns={alertCols} rows={alerts.data} rowKey={(r) => r.product_id} loading={alerts.isLoading} error={alerts.isError ? friendlyError(alerts.error) : null} onRetry={() => void alerts.refetch()} pageSize={6} emptyTitle="All stock levels are healthy" emptyHint="Products at or below their reorder level will appear here. Set a reorder level on a product to enable alerts." />
          </Card>
        )}
      </div>
    </div>
  )
}
