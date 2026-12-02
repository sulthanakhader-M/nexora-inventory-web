import { useState } from 'react'
import { rpc } from '../../lib/supabase'
import { useAction } from '../../hooks/useAction'
import { useToast } from '../../components/ui/Toast'
import { useCompany } from '../../context/AuthContext'
import { Button } from '../../components/ui/Button'
import { SelectField, TextAreaField, TextField } from '../../components/ui/Fields'
import { useCustomers, useProducts, useSuppliers } from '../common/lookups'
import { checkNumber, numOrNull, textOrNull } from '../../lib/validation'
import { formatQty, todayInTz } from '../../lib/format'

export interface DraftValues {
  id: string; product_id: string; quantity: number; rate: number | null; party_id: string | null
  supplier_invoice_number: string | null; transaction_date: string; reference_number: string | null
  gst_rate: number | null; notes: string | null
}
interface Props {
  kind: 'inward' | 'outward'
  draft?: DraftValues
  canPost?: boolean
  onDone: () => void
}

const GST = [0, 5, 12, 18, 28]

export function StockEntryForm({ kind, draft, canPost = true, onDone }: Props) {
  const { company } = useCompany()
  const toast = useToast()
  const { run, busy } = useAction()
  const products = useProducts()
  const suppliers = useSuppliers()
  const customers = useCustomers()
  const inward = kind === 'inward'
  const today = todayInTz(company.timezone)

  const [v, setV] = useState({
    product_id: draft?.product_id ?? '', quantity: draft ? String(draft.quantity) : '', rate: draft?.rate != null ? String(draft.rate) : '',
    party_id: draft?.party_id ?? '', date: draft?.transaction_date ?? today, reference: draft?.reference_number ?? '',
    supplier_invoice: draft?.supplier_invoice_number ?? '', gst: draft?.gst_rate != null ? String(draft.gst_rate) : '', notes: draft?.notes ?? '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = (k: keyof typeof v, val: string) => setV((p) => ({ ...p, [k]: val }))

  const activeProducts = (products.data ?? []).filter((p) => p.is_active || p.id === draft?.product_id)
  const parties = inward ? suppliers.data ?? [] : customers.data ?? []

  function pickProduct(id: string) {
    set('product_id', id)
    const p = (products.data ?? []).find((x) => x.id === id)
    if (p && v.rate === '') set('rate', String((inward ? p.purchase_price : p.selling_price) ?? ''))
  }

  function validate() {
    const e: Record<string, string> = {}
    if (!v.product_id) e.product_id = 'Choose a product.'
    const q = checkNumber(v.quantity, 'Quantity', { decimals: 3, positive: true, required: true }); if (q) e.quantity = q
    const r = checkNumber(v.rate, inward ? 'Purchase rate' : 'Selling rate', { decimals: 2, required: inward }); if (r) e.rate = r
    if (!v.date) e.date = 'Date is required.'
    else if (v.date > today) e.date = 'Date cannot be in the future.'
    return e
  }

  const common = () => ({
    p_product_id: v.product_id, p_quantity: Number(v.quantity), p_transaction_date: v.date,
    p_reference_number: textOrNull(v.reference), p_notes: textOrNull(v.notes),
  })

  function newArgs() {
    return inward
      ? { ...common(), p_rate: numOrNull(v.rate), p_supplier_id: v.party_id || null, p_supplier_invoice_number: textOrNull(v.supplier_invoice), p_gst_rate: numOrNull(v.gst) }
      : { ...common(), p_selling_rate: numOrNull(v.rate), p_customer_id: v.party_id || null }
  }

  async function submit(mode: 'post' | 'draft' | 'update' | 'update_post') {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    const res = await run(async () => {
      if (mode === 'post') return rpc<{ quantity_after?: number }>(inward ? 'create_stock_inward' : 'create_stock_outward', newArgs())
      if (mode === 'draft') return rpc<{ draft_id: string }>(inward ? 'save_stock_inward_draft' : 'save_stock_outward_draft', newArgs())
      await rpc('update_stock_draft', {
        p_draft_id: draft!.id, p_product_id: v.product_id, p_quantity: Number(v.quantity), p_rate: numOrNull(v.rate),
        p_party_id: v.party_id || null, p_supplier_invoice_number: inward ? textOrNull(v.supplier_invoice) : null,
        p_transaction_date: v.date, p_reference_number: textOrNull(v.reference), p_gst_rate: inward ? numOrNull(v.gst) : null, p_notes: textOrNull(v.notes),
      })
      if (mode === 'update_post') return rpc<{ quantity_after?: number }>('post_stock_draft', { p_draft_id: draft!.id })
      return {}
    }, { invalidate: ['stock', 'products', 'dashboard'] })
    if (!res) return
    const after = (res as { quantity_after?: number }).quantity_after
    if (mode === 'post' || mode === 'update_post') toast.success(`Posted. Stock is now ${formatQty(after)}.`)
    else toast.success(mode === 'draft' ? 'Draft saved. Stock is unchanged until you post it.' : 'Draft updated.')
    onDone()
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SelectField label="Product" required value={v.product_id} onChange={(e) => pickProduct(e.target.value)} error={errors.product_id}>
        <option value="">Select product...</option>
        {activeProducts.map((p) => <option key={p.id} value={p.id}>{p.name}{p.sku ? ` (${p.sku})` : ''}</option>)}
      </SelectField>
      <SelectField label={inward ? 'Supplier' : 'Customer'} value={v.party_id} onChange={(e) => set('party_id', e.target.value)}>
        <option value="">- None -</option>
        {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </SelectField>
      <TextField label="Quantity" required inputMode="decimal" value={v.quantity} onChange={(e) => set('quantity', e.target.value)} error={errors.quantity} />
      <TextField label={inward ? 'Purchase rate' : 'Selling rate'} required={inward} inputMode="decimal" value={v.rate} onChange={(e) => set('rate', e.target.value)} error={errors.rate}
        hint={inward ? undefined : 'Leave empty to use the product selling price.'} />
      {inward && (
        <SelectField label="GST rate" value={v.gst} onChange={(e) => set('gst', e.target.value)} hint="Leave on default to use the product's GST rate.">
          <option value="">Product default</option>
          {GST.map((g) => <option key={g} value={g}>{g}%</option>)}
        </SelectField>
      )}
      {inward && <TextField label="Supplier invoice no." value={v.supplier_invoice} onChange={(e) => set('supplier_invoice', e.target.value)} />}
      <TextField label="Date" type="date" required max={today} value={v.date} onChange={(e) => set('date', e.target.value)} error={errors.date} />
      <TextField label="Reference number" value={v.reference} onChange={(e) => set('reference', e.target.value)} hint="Must be unique for this product." />
      <div className="sm:col-span-2"><TextAreaField label="Notes" value={v.notes} onChange={(e) => set('notes', e.target.value)} /></div>
      <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
        {draft ? (
          <>
            <Button variant="secondary" onClick={() => void submit('update')} disabled={busy}>Save draft</Button>
            {canPost && <Button onClick={() => void submit('update_post')} loading={busy}>Save &amp; post</Button>}
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => void submit('draft')} disabled={busy}>Save as draft</Button>
            {canPost && <Button onClick={() => void submit('post')} loading={busy}>Post entry</Button>}
          </>
        )}
      </div>
    </div>
  )
}
