import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { rpc } from '../lib/supabase'
import { useAuth, useCompany } from '../context/AuthContext'
import { Card, PageHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { DataTable, type Column } from '../components/ui/DataTable'
import { SelectField, TextField } from '../components/ui/Fields'
import { downloadCsv, type CsvCell } from '../lib/csv'
import { addDays, formatDate, formatMoney, formatQty, todayInTz } from '../lib/format'
import { friendlyError } from '../lib/errors'

type Row = Record<string, any>
type ReportKey = 'summary' | 'movement' | 'valuation' | 'lowstock' | 'purchases' | 'sales' | 'gst'

interface ReportDef {
  key: ReportKey; label: string; permission: string; needsDates: boolean
  fn: string; args: (f: string, t: string) => Record<string, unknown>
  columns: (cur: string) => { header: string; get: (r: Row) => CsvCell; money?: boolean; qty?: boolean; date?: boolean; align?: 'right' }[]
}

const REPORTS: ReportDef[] = [
  { key: 'summary', label: 'Stock summary', permission: 'reports.view', needsDates: true, fn: 'get_stock_summary_report', args: (f, t) => ({ p_from: f, p_to: t }),
    columns: () => [{ header: 'Product', get: (r) => r.product_name }, { header: 'SKU', get: (r) => r.sku }, { header: 'Opening', get: (r) => r.opening_qty, qty: true, align: 'right' },
      { header: 'Received', get: (r) => r.received_qty, qty: true, align: 'right' }, { header: 'Issued', get: (r) => r.issued_qty, qty: true, align: 'right' },
      { header: 'Adjusted', get: (r) => r.adjusted_qty, qty: true, align: 'right' }, { header: 'Closing', get: (r) => r.closing_qty, qty: true, align: 'right' }] },
  { key: 'movement', label: 'Stock movement', permission: 'reports.view', needsDates: true, fn: 'get_stock_movement_report', args: (f, t) => ({ p_from: f, p_to: t, p_limit: 1000, p_offset: 0 }),
    columns: () => [{ header: 'Date', get: (r) => r.transaction_date, date: true }, { header: 'Product', get: (r) => r.product_name }, { header: 'Type', get: (r) => r.transaction_type },
      { header: 'In', get: (r) => r.quantity_in, qty: true, align: 'right' }, { header: 'Out', get: (r) => r.quantity_out, qty: true, align: 'right' },
      { header: 'Balance', get: (r) => r.running_balance, qty: true, align: 'right' }, { header: 'Party', get: (r) => r.party_name }, { header: 'Reference', get: (r) => r.reference_number }] },
  { key: 'valuation', label: 'Inventory valuation', permission: 'reports.view', needsDates: false, fn: 'get_stock_valuation', args: () => ({ p_include_zero: false, p_include_inactive: false }),
    columns: () => [{ header: 'Product', get: (r) => r.product_name }, { header: 'Category', get: (r) => r.category_name }, { header: 'Quantity', get: (r) => r.current_quantity, qty: true, align: 'right' },
      { header: 'Avg cost', get: (r) => r.weighted_average_cost, money: true, align: 'right' }, { header: 'Stock value', get: (r) => r.stock_value, money: true, align: 'right' }] },
  { key: 'lowstock', label: 'Low stock', permission: 'reports.view', needsDates: false, fn: 'get_reorder_alerts', args: () => ({}),
    columns: () => [{ header: 'Product', get: (r) => r.product_name }, { header: 'In stock', get: (r) => r.current_quantity, qty: true, align: 'right' },
      { header: 'Reorder level', get: (r) => r.reorder_level, qty: true, align: 'right' }, { header: 'Short by', get: (r) => r.shortfall, qty: true, align: 'right' }, { header: 'Status', get: (r) => r.alert_level }] },
  { key: 'purchases', label: 'Purchases by supplier', permission: 'reports.view', needsDates: true, fn: 'get_purchase_summary_by_supplier', args: (f, t) => ({ p_from: f, p_to: t }),
    columns: () => [{ header: 'Supplier', get: (r) => r.supplier_name }, { header: 'Entries', get: (r) => r.entries, align: 'right' }, { header: 'Quantity', get: (r) => r.total_quantity, qty: true, align: 'right' },
      { header: 'Taxable', get: (r) => r.taxable_amount, money: true, align: 'right' }, { header: 'GST', get: (r) => r.gst_amount, money: true, align: 'right' }, { header: 'Total', get: (r) => r.total_amount, money: true, align: 'right' }] },
  { key: 'sales', label: 'Sales register', permission: 'reports.view', needsDates: true, fn: 'get_sales_register', args: (f, t) => ({ p_from: f, p_to: t, p_include_cancelled: false, p_limit: 1000, p_offset: 0 }),
    columns: () => [{ header: 'Invoice', get: (r) => r.invoice_number }, { header: 'Date', get: (r) => r.invoice_date, date: true }, { header: 'Customer', get: (r) => r.customer_name },
      { header: 'Taxable', get: (r) => r.subtotal, money: true, align: 'right' }, { header: 'GST', get: (r) => r.gst_amount, money: true, align: 'right' },
      { header: 'Total', get: (r) => r.grand_total, money: true, align: 'right' }, { header: 'Payment', get: (r) => r.payment_status }] },
  { key: 'gst', label: 'GST summary', permission: 'reports.view', needsDates: true, fn: 'get_gst_summary', args: (f, t) => ({ p_from: f, p_to: t }),
    columns: () => [{ header: 'GST rate', get: (r) => `${r.gst_rate}%` }, { header: 'Taxable', get: (r) => r.taxable_value, money: true, align: 'right' }, { header: 'CGST', get: (r) => r.cgst, money: true, align: 'right' },
      { header: 'SGST', get: (r) => r.sgst, money: true, align: 'right' }, { header: 'IGST', get: (r) => r.igst, money: true, align: 'right' }, { header: 'Total tax', get: (r) => r.total_tax, money: true, align: 'right' },
      { header: 'Total', get: (r) => r.total_amount, money: true, align: 'right' }] },
]

type Preset = 'today' | 'week' | 'month' | 'custom'

export default function ReportsPage() {
  const { can } = useAuth()
  const { company } = useCompany()
  const today = todayInTz(company.timezone)
  const [reportKey, setReportKey] = useState<ReportKey>('summary')
  const [preset, setPreset] = useState<Preset>('month')
  const [customFrom, setCustomFrom] = useState(addDays(today, -29))
  const [customTo, setCustomTo] = useState(today)
  const cur = company.currency_code

  const available = REPORTS.filter((r) => can(r.permission) && (r.key !== 'sales' && r.key !== 'gst' || can('invoices.view') || can('reports.view')))
  const def = REPORTS.find((r) => r.key === reportKey)!

  const { from, to } = useMemo(() => {
    if (preset === 'today') return { from: today, to: today }
    if (preset === 'week') { const d = new Date(today + 'T00:00:00Z'); const dow = (d.getUTCDay() + 6) % 7; return { from: addDays(today, -dow), to: today } }
    if (preset === 'month') return { from: today.slice(0, 8) + '01', to: today }
    return { from: customFrom, to: customTo }
  }, [preset, today, customFrom, customTo])

  const dateError = def.needsDates && (!from || !to ? 'Choose both dates.' : from > to ? 'From date cannot be after To date.' : null)

  const q = useQuery({
    queryKey: ['reports', reportKey, company.id, def.needsDates ? from : '', def.needsDates ? to : ''],
    enabled: !dateError,
    queryFn: async () => (await rpc<Row[]>(def.fn, def.args(from, to))) ?? [],
  })
  const cols = def.columns(cur)
  const columns: Column<Row>[] = cols.map((c, i) => ({
    key: String(i), header: c.header, align: c.align,
    render: (r) => { const v = c.get(r); return c.money ? formatMoney(v, cur) : c.qty ? formatQty(v) : c.date ? formatDate(String(v ?? '')) : String(v ?? '-') },
  }))

  function exportCsv() {
    const rows = (q.data ?? []).map((r) => cols.map((c) => c.get(r)))
    downloadCsv(`${def.key}-${def.needsDates ? `${from}_to_${to}` : today}.csv`, cols.map((c) => c.header), rows)
  }

  return (
    <div>
      <PageHeader title="Reports" subtitle="Daily, weekly and monthly views use the date presets below"
        actions={can('reports.export') ? <Button variant="secondary" onClick={exportCsv} disabled={!q.data || q.data.length === 0}>Export CSV</Button> : undefined} />
      <Card>
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField label="Report" value={reportKey} onChange={(e) => setReportKey(e.target.value as ReportKey)}>
            {available.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</SelectField>
          {def.needsDates && (
            <>
              <SelectField label="Period" value={preset} onChange={(e) => setPreset(e.target.value as Preset)}>
                <option value="today">Daily (today)</option><option value="week">Weekly (this week)</option><option value="month">Monthly (this month)</option><option value="custom">Custom range</option></SelectField>
              <TextField label="From" type="date" max={today} value={from} disabled={preset !== 'custom'} onChange={(e) => setCustomFrom(e.target.value)} />
              <TextField label="To" type="date" max={today} value={to} disabled={preset !== 'custom'} onChange={(e) => setCustomTo(e.target.value)} />
            </>
          )}
        </div>
        {dateError ? <p className="py-6 text-center text-sm text-red-600">{dateError}</p> : (
          <DataTable columns={columns} rows={q.data} rowKey={(r) => JSON.stringify(r)} loading={q.isLoading} error={q.isError ? friendlyError(q.error) : null}
            onRetry={() => void q.refetch()} searchText={(r) => cols.map((c) => String(c.get(r) ?? '')).join(' ')} pageSize={25} emptyTitle="No data for this period" />
        )}
        {(reportKey === 'movement' || reportKey === 'sales') && (q.data?.length ?? 0) >= 1000 && <p className="mt-2 text-xs text-amber-700">Showing the first 1000 rows. Narrow the date range to see the rest.</p>}
      </Card>
    </div>
  )
}
