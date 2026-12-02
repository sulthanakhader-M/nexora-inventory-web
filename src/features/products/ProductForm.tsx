import { useState } from 'react'
import { rpc, supabase } from '../../lib/supabase'
import { useAction } from '../../hooks/useAction'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { SelectField, TextAreaField, TextField } from '../../components/ui/Fields'
import { checkNumber, numOrNull, textOrNull } from '../../lib/validation'
import type { CategoryLite, ProductLite } from '../common/lookups'

const GST_RATES = [0, 5, 12, 18, 28]
const UNITS = ['Nos', 'Pcs', 'Kg', 'g', 'Tonne', 'Litre', 'ml', 'Mtr', 'Roll', 'Box', 'Bag', 'Set', 'Pair']

export function ProductForm({ product, categories, onClose }: { product: ProductLite | null; categories: CategoryLite[]; onClose: () => void }) {
  const { run, busy } = useAction()
  const [v, setV] = useState({
    name: product?.name ?? '', sku: product?.sku ?? '', category_id: product?.category_id ?? '',
    unit: product?.unit_of_measurement ?? '', hsn: product?.hsn_code ?? '', gst: String(product?.gst_rate ?? 18),
    purchase: product?.purchase_price != null ? String(product.purchase_price) : '',
    selling: product?.selling_price != null ? String(product.selling_price) : '',
    reorder: product?.reorder_level != null ? String(product.reorder_level) : '0',
    description: product?.description ?? '', opening: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = (k: keyof typeof v, val: string) => setV((p) => ({ ...p, [k]: val }))

  function validate() {
    const e: Record<string, string> = {}
    if (!v.name.trim()) e.name = 'Product name is required.'
    const checks: [string, string | null][] = [
      ['purchase', checkNumber(v.purchase, 'Purchase price', { decimals: 2 })],
      ['selling', checkNumber(v.selling, 'Selling price', { decimals: 2 })],
      ['reorder', checkNumber(v.reorder, 'Reorder level', { decimals: 3 })],
    ]
    if (!product) {
      checks.push(['opening', checkNumber(v.opening, 'Opening stock', { decimals: 3 })])
      if (Number(v.opening || 0) > 0 && v.purchase.trim() === '') e.purchase = 'Purchase price is required to value the opening stock.'
    }
    for (const [k, m] of checks) if (m) e[k] = m
    return e
  }

  async function save() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    const ok = await run(async () => {
      if (product) {
        const { error } = await supabase.from('products').update({
          name: v.name.trim(), sku: textOrNull(v.sku), category_id: v.category_id || null, description: textOrNull(v.description),
          unit_of_measurement: textOrNull(v.unit), hsn_code: textOrNull(v.hsn), gst_rate: Number(v.gst),
          purchase_price: numOrNull(v.purchase), selling_price: numOrNull(v.selling), reorder_level: numOrNull(v.reorder) ?? 0,
        }).eq('id', product.id)
        if (error) throw error
      } else {
        await rpc('create_product', {
          p_name: v.name.trim(), p_gst_rate: Number(v.gst), p_sku: textOrNull(v.sku), p_category_id: v.category_id || null,
          p_description: textOrNull(v.description), p_unit_of_measurement: textOrNull(v.unit), p_hsn_code: textOrNull(v.hsn),
          p_purchase_price: numOrNull(v.purchase), p_selling_price: numOrNull(v.selling), p_reorder_level: numOrNull(v.reorder) ?? 0,
          p_image_url: null, p_opening_stock: numOrNull(v.opening) ?? 0,
        })
      }
      return true
    }, { success: product ? 'Product updated' : 'Product created', invalidate: ['products', 'dashboard', 'stock'] })
    if (ok) onClose()
  }

  return (
    <Modal open title={product ? 'Edit product' : 'Add product'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Save</Button></>}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><TextField label="Product name" required value={v.name} onChange={(e) => set('name', e.target.value)} error={errors.name} /></div>
        <TextField label="SKU / code" value={v.sku} onChange={(e) => set('sku', e.target.value)} />
        <SelectField label="Category" value={v.category_id} onChange={(e) => set('category_id', e.target.value)}>
          <option value="">- None -</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
        <div>
          <TextField label="Unit of measurement" list="units" value={v.unit} onChange={(e) => set('unit', e.target.value)} />
          <datalist id="units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist>
        </div>
        <TextField label="HSN code" value={v.hsn} onChange={(e) => set('hsn', e.target.value)} />
        <SelectField label="GST rate" required value={v.gst} onChange={(e) => set('gst', e.target.value)}>
          {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
        </SelectField>
        <TextField label="Reorder level" inputMode="decimal" value={v.reorder} onChange={(e) => set('reorder', e.target.value)} error={errors.reorder} hint="0 = no low-stock alert" />
        <TextField label="Purchase price" inputMode="decimal" value={v.purchase} onChange={(e) => set('purchase', e.target.value)} error={errors.purchase} />
        <TextField label="Selling price" inputMode="decimal" value={v.selling} onChange={(e) => set('selling', e.target.value)} error={errors.selling} />
        {!product && (
          <div className="sm:col-span-2">
            <TextField label="Opening stock" inputMode="decimal" value={v.opening} onChange={(e) => set('opening', e.target.value)} error={errors.opening}
              hint="Posted as an opening-balance entry at the purchase price. Can only be set when the product is created." />
          </div>
        )}
        <div className="sm:col-span-2"><TextAreaField label="Description" value={v.description} onChange={(e) => set('description', e.target.value)} /></div>
      </div>
    </Modal>
  )
}
