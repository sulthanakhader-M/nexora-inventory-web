import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Pencil, Send, Trash2 } from 'lucide-react'
import { rpc } from '../lib/supabase'
import { fetchAll, nameMap, useCustomers, useProducts, useSuppliers } from '../features/common/lookups'
import { StockEntryForm, type DraftValues } from '../features/stock/StockEntryForm'
import { useAuth, useCompany } from '../context/AuthContext'
import { useAction } from '../hooks/useAction'
import { useToast } from '../components/ui/Toast'
import { Card, PageHeader } from '../components/ui/Card'
import { Badge } from '../components/ui/Feedback'
import { DataTable, type Column } from '../components/ui/DataTable'
import { ConfirmDialog, Modal } from '../components/ui/Modal'
import { formatDate, formatMoney, formatQty } from '../lib/format'
import { friendlyError } from '../lib/errors'

interface DraftRow {
  id: string; transaction_type: 'inward' | 'outward'; transaction_date: string; product_id: string
  quantity_in: number; quantity_out: number; rate: number | null; total_amount: number | null
  supplier_id: string | null; customer_id: string | null; supplier_invoice_number: string | null
  reference_number: string | null; gst_rate: number | null; notes: string | null
}
const COLS = 'id, transaction_type, transaction_date, product_id, quantity_in, quantity_out, rate, total_amount, supplier_id, customer_id, supplier_invoice_number, reference_number, gst_rate, notes'

export default function StockDraftsPage() {
  const { can } = useAuth()
  const { company } = useCompany()
  const toast = useToast()
  const { run, busy } = useAction()
  const products = useProducts(), suppliers = useSuppliers(), customers = useCustomers()
  const [editing, setEditing] = useState<DraftRow | null>(null)
  const [discarding, setDiscarding] = useState<DraftRow | null>(null)

  const q = useQuery({
    queryKey: ['stock', 'drafts', company.id],
    queryFn: () => fetchAll<DraftRow>('stock_transactions', COLS, 'created_at', (b) => b.eq('status', 'draft').in('transaction_type', ['inward', 'outward'])),
  })

  const pNames = useMemo(() => nameMap(products.data), [products.data])
  const sNames = useMemo(() => nameMap(suppliers.data), [suppliers.data])
  const cNames = useMemo(() => nameMap(customers.data), [customers.data])
  const rows = (q.data ?? []).filter((r) => can(`stock_${r.transaction_type}.view`))

  async function post(r: DraftRow) {
    const res = await run(() => rpc<{ quantity_after: number }>('post_stock_draft', { p_draft_id: r.id }), { invalidate: ['stock', 'products', 'dashboard'] })
    if (res) toast.success(`Posted. Stock is now ${formatQty(res.quantity_after)}.`)
  }
  async function discard() {
    if (!discarding) return
    const ok = await run(async () => { await rpc('discard_stock_draft', { p_draft_id: discarding.id }); return true }, { success: 'Draft discarded', invalidate: ['stock'] })
    if (ok) setDiscarding(null)
  }

  const columns: Column<DraftRow>[] = [
    { key: 'd', header: 'Date', sortValue: (r) => r.transaction_date, render: (r) => formatDate(r.transaction_date) },
    { key: 't', header: 'Type', render: (r) => (r.transaction_type === 'inward' ? <Badge tone="green">Inward</Badge> : <Badge tone="blue">Outward</Badge>) },
    { key: 'p', header: 'Product', render: (r) => <span className="font-medium text-slate-800">{pNames.get(r.product_id) ?? '-'}</span> },
    { key: 'party', header: 'Party', render: (r) => (r.transaction_type === 'inward' ? sNames.get(r.supplier_id ?? '') : cNames.get(r.customer_id ?? '')) ?? '-' },
    { key: 'q', header: 'Qty', align: 'right', render: (r) => formatQty(r.transaction_type === 'inward' ? r.quantity_in : r.quantity_out) },
    { key: 'tot', header: 'Total', align: 'right', render: (r) => (r.total_amount != null ? formatMoney(r.total_amount, company.currency_code) : '-') },
    { key: 'ref', header: 'Reference', render: (r) => r.reference_number ?? '-' },
    { key: 'a', header: '', align: 'right', render: (r) => (
      <div className="flex justify-end gap-1">
        {can(`stock_${r.transaction_type}.edit`) && <button aria-label="Edit draft" onClick={() => setEditing(r)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>}
        {can(`stock_${r.transaction_type}.create`) && <button aria-label="Post draft" onClick={() => void post(r)} disabled={busy} className="rounded p-1.5 text-indigo-600 hover:bg-indigo-50"><Send className="h-4 w-4" /></button>}
        {can(`stock_${r.transaction_type}.edit`) && <button aria-label="Discard draft" onClick={() => setDiscarding(r)} className="rounded p-1.5 text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>}
      </div>
    ) },
  ]

  const draftValues: DraftValues | undefined = editing ? {
    id: editing.id, product_id: editing.product_id, quantity: editing.transaction_type === 'inward' ? editing.quantity_in : editing.quantity_out,
    rate: editing.rate, party_id: editing.transaction_type === 'inward' ? editing.supplier_id : editing.customer_id,
    supplier_invoice_number: editing.supplier_invoice_number, transaction_date: editing.transaction_date,
    reference_number: editing.reference_number, gst_rate: editing.gst_rate, notes: editing.notes,
  } : undefined

  return (
    <div>
      <PageHeader title="Draft Entries" subtitle="Saved entries that have not changed your stock yet. Stock is checked when you post." />
      <Card>
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} loading={q.isLoading} error={q.isError ? friendlyError(q.error) : null}
          onRetry={() => void q.refetch()} emptyTitle="No draft entries" emptyHint="Use 'Save as draft' on the Stock Inward or Outward screen." />
      </Card>
      <Modal open={!!editing} title="Edit draft entry" onClose={() => setEditing(null)}>
        {editing && <StockEntryForm kind={editing.transaction_type} draft={draftValues} canPost={can(`stock_${editing.transaction_type}.create`)} onDone={() => setEditing(null)} />}
      </Modal>
      <ConfirmDialog open={!!discarding} title="Discard draft" tone="danger" confirmLabel="Discard" loading={busy}
        message="This draft will be deleted. Your stock is not affected." onConfirm={() => void discard()} onCancel={() => setDiscarding(null)} />
    </div>
  )
}
