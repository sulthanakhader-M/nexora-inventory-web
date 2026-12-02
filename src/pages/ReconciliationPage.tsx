import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Plus, X } from 'lucide-react'
import { rpc, supabase } from '../lib/supabase'
import { fetchAll, nameMap, useProducts } from '../features/common/lookups'
import { useAuth, useCompany } from '../context/AuthContext'
import { useAction } from '../hooks/useAction'
import { Card, PageHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Feedback'
import { DataTable, type Column } from '../components/ui/DataTable'
import { ConfirmDialog, Modal } from '../components/ui/Modal'
import { SelectField, TextAreaField, TextField } from '../components/ui/Fields'
import { checkNumber } from '../lib/validation'
import { formatDate, formatQty, todayInTz } from '../lib/format'
import { friendlyError } from '../lib/errors'

interface Adj {
  id: string; product_id: string; system_quantity: number; physical_quantity: number; difference_quantity: number
  reason: string | null; adjustment_date: string; status: 'pending' | 'approved' | 'rejected'; created_at: string
}
const tone = { pending: 'amber', approved: 'green', rejected: 'red' } as const

export default function ReconciliationPage() {
  const { can } = useAuth()
  const { company } = useCompany()
  const { run, busy } = useAction()
  const products = useProducts()
  const pNames = useMemo(() => nameMap(products.data), [products.data])
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending')
  const [creating, setCreating] = useState(false)
  const [approving, setApproving] = useState<Adj | null>(null)
  const [rejecting, setRejecting] = useState<Adj | null>(null)
  const [note, setNote] = useState('')

  const q = useQuery({
    queryKey: ['adjustments', company.id],
    queryFn: () => fetchAll<Adj>('stock_adjustments', 'id, product_id, system_quantity, physical_quantity, difference_quantity, reason, adjustment_date, status, created_at', 'created_at'),
  })
  const rows = useMemo(() => [...(q.data ?? [])].reverse().filter((r) => filter === 'all' || r.status === filter), [q.data, filter])
  const canApprove = can('reconciliation.approve')

  async function approve() {
    if (!approving) return
    const ok = await run(async () => { await rpc('approve_stock_adjustment', { p_adjustment_id: approving.id }); return true },
      { success: 'Adjustment approved and posted to stock', invalidate: ['adjustments', 'stock', 'products', 'dashboard'] })
    if (ok) setApproving(null)
  }
  async function reject() {
    if (!rejecting) return
    const ok = await run(async () => { await rpc('reject_stock_adjustment', { p_adjustment_id: rejecting.id, p_note: note.trim() || null }); return true },
      { success: 'Adjustment rejected', invalidate: ['adjustments', 'dashboard'] })
    if (ok) { setRejecting(null); setNote('') }
  }

  const columns: Column<Adj>[] = [
    { key: 'd', header: 'Date', sortValue: (r) => r.adjustment_date, render: (r) => formatDate(r.adjustment_date) },
    { key: 'p', header: 'Product', render: (r) => <span className="font-medium text-slate-800">{pNames.get(r.product_id) ?? '-'}</span> },
    { key: 's', header: 'System', align: 'right', render: (r) => formatQty(r.system_quantity) },
    { key: 'ph', header: 'Physical', align: 'right', render: (r) => formatQty(r.physical_quantity) },
    { key: 'df', header: 'Difference', align: 'right', render: (r) => <span className={Number(r.difference_quantity) < 0 ? 'text-red-600' : 'text-emerald-600'}>{Number(r.difference_quantity) > 0 ? '+' : ''}{formatQty(r.difference_quantity)}</span> },
    { key: 'r', header: 'Reason', render: (r) => r.reason ?? '-' },
    { key: 'st', header: 'Status', render: (r) => <Badge tone={tone[r.status]}>{r.status[0].toUpperCase() + r.status.slice(1)}</Badge> },
    { key: 'a', header: '', align: 'right', render: (r) => (r.status === 'pending' && canApprove ? (
      <div className="flex justify-end gap-1">
        <button aria-label="Approve" title="Approve" onClick={() => setApproving(r)} className="rounded p-1.5 text-emerald-600 hover:bg-emerald-50"><Check className="h-4 w-4" /></button>
        <button aria-label="Reject" title="Reject" onClick={() => { setRejecting(r); setNote('') }} className="rounded p-1.5 text-red-500 hover:bg-red-50"><X className="h-4 w-4" /></button>
      </div>) : null) },
  ]

  return (
    <div>
      <PageHeader title="Stock Reconciliation" subtitle="Record a physical count. Stock changes only after it is approved."
        actions={can('reconciliation.create') ? <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New count</Button> : undefined} />
      <Card>
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} loading={q.isLoading} error={q.isError ? friendlyError(q.error) : null} onRetry={() => void q.refetch()}
          toolbar={<div className="w-44"><SelectField aria-label="Status filter" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
            <option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All</option></SelectField></div>}
          emptyTitle="No counts found" />
      </Card>
      {creating && <NewCount onClose={() => setCreating(false)} />}
      <ConfirmDialog open={!!approving} title="Approve adjustment" confirmLabel="Approve and post" loading={busy}
        message={approving && <>Set <strong>{pNames.get(approving.product_id)}</strong> from {formatQty(approving.system_quantity)} to {formatQty(approving.physical_quantity)}? If stock moved since the count was recorded, this will be refused and you must recount.</>}
        onConfirm={() => void approve()} onCancel={() => setApproving(null)} />
      <Modal open={!!rejecting} title="Reject adjustment" onClose={() => setRejecting(null)}
        footer={<><Button variant="secondary" onClick={() => setRejecting(null)} disabled={busy}>Cancel</Button><Button variant="danger" onClick={() => void reject()} loading={busy}>Reject</Button></>}>
        <TextAreaField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      </Modal>

    </div>
  )
}

function NewCount({ onClose }: { onClose: () => void }) {
  const { company } = useCompany()
  const { run, busy } = useAction()
  const products = useProducts()
  const today = todayInTz(company.timezone)
  const [product, setProduct] = useState('')
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState('')
  const [date, setDate] = useState(today)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const sys = useQuery({
    queryKey: ['stock', 'system-qty', product], enabled: !!product,
    queryFn: async () => {
      const { data, error } = await supabase.from('stock_balances').select('current_quantity').eq('product_id', product).maybeSingle()
      if (error) throw error
      return Number(data?.current_quantity ?? 0)
    },
  })
  async function save() {
    const e: Record<string, string> = {}
    if (!product) e.product = 'Choose a product.'
    const m = checkNumber(qty, 'Physical quantity', { decimals: 3, required: true }); if (m) e.qty = m
    if (!reason.trim()) e.reason = 'Reason is required.'
    if (date > today) e.date = 'Date cannot be in the future.'
    setErrors(e)
    if (Object.keys(e).length) return
    const ok = await run(async () => { await rpc('create_stock_adjustment', { p_product_id: product, p_physical_quantity: Number(qty), p_reason: reason.trim(), p_adjustment_date: date }); return true },
      { success: 'Count recorded. Waiting for approval.', invalidate: ['adjustments', 'dashboard'] })
    if (ok) onClose()
  }
  return (
    <Modal open title="Record physical count" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Save count</Button></>}>
      <div className="space-y-3">
        <SelectField label="Product" required value={product} onChange={(e) => setProduct(e.target.value)} error={errors.product}
          hint={product && sys.data !== undefined ? `System quantity now: ${formatQty(sys.data)}` : undefined}>
          <option value="">Select product...</option>{(products.data ?? []).filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </SelectField>
        <TextField label="Physical quantity counted" required inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} error={errors.qty} />
        <TextField label="Date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} />
        <TextAreaField label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} />
      </div>
    </Modal>
  )
}
