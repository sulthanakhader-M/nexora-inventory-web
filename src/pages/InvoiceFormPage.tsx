import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { rpc, supabase } from '../lib/supabase'
import { useCustomers, useProducts } from '../features/common/lookups'
import { useAuth, useCompany } from '../context/AuthContext'
import { useAction } from '../hooks/useAction'
import { Card, PageHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Spinner } from '../components/ui/Feedback'
import { ConfirmDialog } from '../components/ui/Modal'
import { SelectField, TextField } from '../components/ui/Fields'
import { checkNumber } from '../lib/validation'
import { formatMoney, todayInTz } from '../lib/format'

interface Line { key: number; product_id: string; quantity: string; unit_price: string; discount: string }
let lineKey = 1
const blank = (): Line => ({ key: lineKey++, product_id: '', quantity: '1', unit_price: '', discount: '' })

export default function InvoiceFormPage() {
  const { id } = useParams()
  const editing = !!id
  const navigate = useNavigate()
  const { can } = useAuth()
  const { company } = useCompany()
  const { run, busy } = useAction()
  const products = useProducts()
  const customers = useCustomers()
  const today = todayInTz(company.timezone)

  const [customerId, setCustomerId] = useState('')
  const [date, setDate] = useState(today)
  const [taxMode, setTaxMode] = useState<'exclusive' | 'inclusive'>('exclusive')
  const [lines, setLines] = useState<Line[]>([blank()])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [confirmFinalize, setConfirmFinalize] = useState(false)
  const [loaded, setLoaded] = useState(!editing)

  const draft = useQuery({
    queryKey: ['invoices', 'draft', id], enabled: editing,
    queryFn: async () => {
      const [inv, items] = await Promise.all([
        supabase.from('invoices').select('id, customer_id, invoice_date, tax_mode, status').eq('id', id!).single(),
        supabase.from('invoice_items').select('id, product_id, quantity, unit_price_snapshot, discount').eq('invoice_id', id!),
      ])
      if (inv.error) throw inv.error
      if (items.error) throw items.error
      return { inv: inv.data, items: items.data ?? [] }
    },
  })

  useEffect(() => {
    if (!draft.data || loaded) return
    const { inv, items } = draft.data
    setCustomerId(inv.customer_id); setDate(inv.invoice_date); setTaxMode(inv.tax_mode)
    setLines(items.map((i) => ({ key: lineKey++, product_id: i.product_id, quantity: String(i.quantity), unit_price: String(i.unit_price_snapshot), discount: Number(i.discount) ? String(i.discount) : '' })))
    setLoaded(true)
  }, [draft.data, loaded])

  if (editing && draft.data && draft.data.inv.status !== 'draft') return <Navigate to={`/invoices/${id}`} replace />
  if (!can(editing ? 'invoices.edit' : 'invoices.create')) return <p className="py-10 text-center text-sm text-slate-500">Your role cannot {editing ? 'edit' : 'create'} invoices.</p>
  if (editing && (draft.isLoading || !loaded)) return draft.isError ? <p className="py-10 text-center text-sm text-red-600">Could not load this invoice.</p> : <Spinner />

  const activeProducts = (products.data ?? []).filter((p) => p.is_active)
  const pMap = new Map((products.data ?? []).map((p) => [p.id, p]))
  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const pickProduct = (key: number, pid: string) => {
    const p = pMap.get(pid)
    setLine(key, { product_id: pid, unit_price: p?.selling_price != null ? String(p.selling_price) : '' })
  }

  function validate(): boolean {
    const e: Record<string, string> = {}
    if (!customerId) e.customer = 'Choose a customer.'
    if (!date) e.date = 'Date is required.'
    else if (date > today) e.date = 'Date cannot be in the future.'
    lines.forEach((l) => {
      if (!l.product_id) e[`p${l.key}`] = 'Choose a product.'
      const q = checkNumber(l.quantity, 'Quantity', { decimals: 3, positive: true, required: true }); if (q) e[`q${l.key}`] = q
      const pr = checkNumber(l.unit_price, 'Price', { decimals: 2, required: true }); if (pr) e[`u${l.key}`] = pr
      const d = checkNumber(l.discount, 'Discount', { decimals: 2 }); if (d) e[`d${l.key}`] = d
      else if (!q && !pr && Number(l.discount || 0) > Number(l.quantity) * Number(l.unit_price)) e[`d${l.key}`] = 'Discount is more than the line amount.'
    })
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function save(finalize: boolean) {
    if (!validate()) return
    const res = await run(async () => {
      const saved = await rpc<{ invoice_id: string }>('save_invoice_draft', {
        p_customer_id: customerId, p_invoice_date: date, p_tax_mode: taxMode, p_invoice_id: id ?? null,
        p_items: lines.map((l) => ({ product_id: l.product_id, quantity: Number(l.quantity), unit_price: Number(l.unit_price), discount: Number(l.discount || 0) })),
      })
      if (finalize) await rpc('finalize_invoice', { p_invoice_id: saved.invoice_id })
      return saved.invoice_id
    }, { success: finalize ? 'Invoice finalized and stock updated' : 'Draft saved', invalidate: ['invoices', 'stock', 'products', 'dashboard'] })
    if (res) navigate(`/invoices/${res}`)
    setConfirmFinalize(false)
  }

  return (
    <div>
      <PageHeader title={editing ? 'Edit draft invoice' : 'New invoice'} subtitle="Tax is calculated by the server when you save. A draft does not change stock." />
      <Card className="mb-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SelectField label="Customer" required value={customerId} onChange={(e) => setCustomerId(e.target.value)} error={errors.customer}>
            <option value="">Select customer...</option>{(customers.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</SelectField>
          <TextField label="Invoice date" type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} />
          <SelectField label="Prices are" value={taxMode} onChange={(e) => setTaxMode(e.target.value as typeof taxMode)} hint="Exclusive: GST is added. Inclusive: GST is inside the price.">
            <option value="exclusive">Tax exclusive</option><option value="inclusive">Tax inclusive</option></SelectField>
        </div>
      </Card>

      <Card title="Items" action={<Button variant="secondary" size="sm" onClick={() => setLines((l) => [...l, blank()])} disabled={lines.length >= 100}><Plus className="h-4 w-4" /> Add line</Button>}>
        <div className="space-y-4">
          {lines.map((l, i) => {
            const p = pMap.get(l.product_id)
            const amount = Number(l.quantity || 0) * Number(l.unit_price || 0) - Number(l.discount || 0)
            return (
              <div key={l.key} className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3 lg:grid-cols-12">
                <div className="col-span-2 lg:col-span-4">
                  <SelectField label={`Item ${i + 1}`} value={l.product_id} onChange={(e) => pickProduct(l.key, e.target.value)} error={errors[`p${l.key}`]}
                    hint={p ? `HSN ${p.hsn_code ?? '-'} | GST ${p.gst_rate}%` : undefined}>
                    <option value="">Select product...</option>{activeProducts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</SelectField>
                </div>
                <div className="lg:col-span-2"><TextField label="Qty" inputMode="decimal" value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} error={errors[`q${l.key}`]} /></div>
                <div className="lg:col-span-2"><TextField label="Unit price" inputMode="decimal" value={l.unit_price} onChange={(e) => setLine(l.key, { unit_price: e.target.value })} error={errors[`u${l.key}`]} /></div>
                <div className="lg:col-span-2"><TextField label="Discount" inputMode="decimal" value={l.discount} onChange={(e) => setLine(l.key, { discount: e.target.value })} error={errors[`d${l.key}`]} /></div>
                <div className="flex items-end justify-between gap-2 lg:col-span-2">
                  <div><p className="text-xs text-slate-500">Line amount</p><p className="text-sm font-medium text-slate-800">{Number.isFinite(amount) ? formatMoney(amount, company.currency_code) : '-'}</p></div>
                  {lines.length > 1 && <button aria-label="Remove line" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="rounded p-2 text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>}
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => navigate(editing ? `/invoices/${id}` : '/invoices')} disabled={busy}>Cancel</Button>
        <Button variant="secondary" onClick={() => void save(false)} loading={busy}>Save draft</Button>
        {can('invoices.create') && <Button onClick={() => { if (validate()) setConfirmFinalize(true) }} disabled={busy}>Save &amp; finalize</Button>}
      </div>

      <ConfirmDialog open={confirmFinalize} title="Finalize invoice" confirmLabel="Finalize invoice" loading={busy}
        message="This assigns the invoice number and reduces your stock. A finalized invoice cannot be edited - it can only be cancelled."
        onConfirm={() => void save(true)} onCancel={() => setConfirmFinalize(false)} />
    </div>
  )
}
