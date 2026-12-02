import { useMemo, useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { Undo2 } from 'lucide-react'
import { rpc, supabase } from '../lib/supabase'
import { nameMap, useProducts } from '../features/common/lookups'
import { useAuth, useCompany } from '../context/AuthContext'
import { useAction } from '../hooks/useAction'
import { Card, PageHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Feedback'
import { DataTable, type Column } from '../components/ui/DataTable'
import { Modal } from '../components/ui/Modal'
import { SelectField, TextAreaField, TextField } from '../components/ui/Fields'
import { formatDate, formatQty } from '../lib/format'
import { friendlyError } from '../lib/errors'

interface LedgerRow {
  id: string; transaction_date: string; transaction_type: string; product_id: string; quantity_in: number; quantity_out: number
  rate: number | null; reference_number: string | null; invoice_id: string | null; notes: string | null; running_balance: number
}
const PAGE = 50
const TYPES = ['opening_balance', 'inward', 'outward', 'adjustment', 'reversal']
const typeLabel: Record<string, string> = { opening_balance: 'Opening', inward: 'Inward', outward: 'Outward', adjustment: 'Adjustment', reversal: 'Reversal' }
const typeTone: Record<string, 'green' | 'blue' | 'amber' | 'red' | 'slate'> = { opening_balance: 'slate', inward: 'green', outward: 'blue', adjustment: 'amber', reversal: 'red' }

export default function StockHistoryPage() {
  const { can } = useAuth()
  const { company } = useCompany()
  const { run, busy } = useAction()
  const products = useProducts()
  const pNames = useMemo(() => nameMap(products.data), [products.data])
  const [product, setProduct] = useState('')
  const [type, setType] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(0)
  const [reversing, setReversing] = useState<LedgerRow | null>(null)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')

  const q = useQuery({
    queryKey: ['stock', 'history', company.id, product, type, from, to, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let b = supabase.from('stock_ledger')
        .select('id, transaction_date, transaction_type, product_id, quantity_in, quantity_out, rate, reference_number, invoice_id, notes, running_balance', { count: 'exact' })
        .order('transaction_date', { ascending: false }).order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1)
      if (product) b = b.eq('product_id', product)
      if (type) b = b.eq('transaction_type', type)
      if (from) b = b.gte('transaction_date', from)
      if (to) b = b.lte('transaction_date', to)
      const { data, error, count } = await b
      if (error) throw error
      return { rows: (data ?? []) as LedgerRow[], count: count ?? 0 }
    },
  })

  const reset = () => setPage(0)
  const total = q.data?.count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE))

  async function reverse() {
    if (!reversing) return
    if (!reason.trim()) { setReasonError('Reason is required.'); return }
    const ok = await run(async () => { await rpc('reverse_stock_transaction', { p_txn_id: reversing.id, p_reason: reason.trim() }); return true },
      { success: 'Entry reversed', invalidate: ['stock', 'products', 'dashboard'] })
    if (ok) { setReversing(null); setReason('') }
  }

  const canReverse = (r: LedgerRow) =>
    !r.invoice_id && ((r.transaction_type === 'inward' && can('stock_inward.edit')) || (r.transaction_type === 'outward' && can('stock_outward.edit')))

  const columns: Column<LedgerRow>[] = [
    { key: 'd', header: 'Date', render: (r) => formatDate(r.transaction_date) },
    { key: 'p', header: 'Product', render: (r) => <span className="font-medium text-slate-800">{pNames.get(r.product_id) ?? '-'}</span> },
    { key: 't', header: 'Type', render: (r) => <Badge tone={typeTone[r.transaction_type] ?? 'slate'}>{typeLabel[r.transaction_type] ?? r.transaction_type}</Badge> },
    { key: 'in', header: 'In', align: 'right', render: (r) => (Number(r.quantity_in) > 0 ? formatQty(r.quantity_in) : '-') },
    { key: 'out', header: 'Out', align: 'right', render: (r) => (Number(r.quantity_out) > 0 ? formatQty(r.quantity_out) : '-') },
    { key: 'bal', header: 'Balance', align: 'right', render: (r) => formatQty(r.running_balance) },
    { key: 'ref', header: 'Reference', render: (r) => r.reference_number ?? '-' },
    { key: 'n', header: 'Notes', render: (r) => <span className="text-xs text-slate-500">{r.notes ?? ''}</span> },
    { key: 'a', header: '', align: 'right', render: (r) => (canReverse(r)
      ? <button aria-label="Reverse entry" title="Reverse entry" onClick={() => { setReversing(r); setReason(''); setReasonError('') }} className="rounded p-1.5 text-slate-500 hover:bg-slate-100"><Undo2 className="h-4 w-4" /></button> : null) },
  ]

  return (
    <div>
      <PageHeader title="Transaction History" subtitle="Every posted stock movement with a running balance per product" />
      <Card>
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField label="Product" value={product} onChange={(e) => { setProduct(e.target.value); reset() }}>
            <option value="">All products</option>{(products.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </SelectField>
          <SelectField label="Type" value={type} onChange={(e) => { setType(e.target.value); reset() }}>
            <option value="">All types</option>{TYPES.map((t) => <option key={t} value={t}>{typeLabel[t]}</option>)}
          </SelectField>
          <TextField label="From" type="date" value={from} onChange={(e) => { setFrom(e.target.value); reset() }} />
          <TextField label="To" type="date" value={to} onChange={(e) => { setTo(e.target.value); reset() }} />
        </div>
        <DataTable columns={columns} rows={q.data?.rows} rowKey={(r) => r.id} loading={q.isLoading} error={q.isError ? friendlyError(q.error) : null}
          onRetry={() => void q.refetch()} pageSize={PAGE} emptyTitle="No movements found" emptyHint="Try a different filter." />
        <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
          <span>{total} movements</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
            <span>Page {page + 1} of {pages}</span>
            <Button size="sm" variant="secondary" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      </Card>
      <Modal open={!!reversing} title="Reverse stock entry" onClose={() => setReversing(null)}
        footer={<><Button variant="secondary" onClick={() => setReversing(null)} disabled={busy}>Cancel</Button><Button variant="danger" onClick={() => void reverse()} loading={busy}>Reverse entry</Button></>}>
        <p className="mb-3 text-sm text-slate-600">A reversal posts the opposite movement. The original entry stays in the history. Average cost is not recalculated.</p>
        <TextAreaField label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={reasonError} />
      </Modal>
    </div>
  )
}
