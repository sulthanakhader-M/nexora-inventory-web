import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Pencil, Plus, Power, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { fetchAll, nameMap, useCategories, useProducts, type ProductLite } from '../features/common/lookups'
import { ProductForm } from '../features/products/ProductForm'
import { useAuth, useCompany } from '../context/AuthContext'
import { useAction } from '../hooks/useAction'
import { Card, PageHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Feedback'
import { DataTable, type Column } from '../components/ui/DataTable'
import { ConfirmDialog } from '../components/ui/Modal'
import { SelectField } from '../components/ui/Fields'
import { formatMoney, formatQty } from '../lib/format'
import { friendlyError } from '../lib/errors'
import { downloadCsv } from '../lib/csv'

interface Balance { product_id: string; current_quantity: number; weighted_average_cost: number }

export default function ProductsPage() {
  const { can } = useAuth()
  const { company } = useCompany()
  const { run, busy } = useAction()
  const products = useProducts()
  const categories = useCategories()
  const balances = useQuery({
    queryKey: ['products', 'balances', company.id],
    queryFn: () => fetchAll<Balance>('stock_balances', 'product_id, current_quantity, weighted_average_cost', 'product_id'),
  })
  const [status, setStatus] = useState<'active' | 'inactive' | 'all'>('active')
  const [editing, setEditing] = useState<ProductLite | 'new' | null>(null)
  const [deleting, setDeleting] = useState<ProductLite | null>(null)

  const catNames = useMemo(() => nameMap(categories.data), [categories.data])
  const balMap = useMemo(() => new Map((balances.data ?? []).map((b) => [b.product_id, b])), [balances.data])
  const rows = useMemo(() => (products.data ?? []).filter((p) => status === 'all' || (status === 'active') === p.is_active), [products.data, status])

  const canEdit = can('products.edit'), canDelete = can('products.delete')

  const columns: Column<ProductLite>[] = [
    { key: 'name', header: 'Product', sortValue: (r) => r.name, render: (r) => <div><p className="font-medium text-slate-800">{r.name}</p>{r.sku && <p className="text-xs text-slate-500">{r.sku}</p>}</div> },
    { key: 'cat', header: 'Category', render: (r) => (r.category_id ? catNames.get(r.category_id) ?? '-' : '-') },
    { key: 'hsn', header: 'HSN', render: (r) => r.hsn_code ?? '-' },
    { key: 'gst', header: 'GST', align: 'right', render: (r) => `${r.gst_rate}%`, sortValue: (r) => r.gst_rate },
    { key: 'sell', header: 'Selling price', align: 'right', sortValue: (r) => r.selling_price, render: (r) => (r.selling_price != null ? formatMoney(r.selling_price, company.currency_code) : '-') },
    { key: 'stock', header: 'In stock', align: 'right', sortValue: (r) => Number(balMap.get(r.id)?.current_quantity ?? 0),
      render: (r) => {
        const q = Number(balMap.get(r.id)?.current_quantity ?? 0)
        const low = (r.reorder_level ?? 0) > 0 && q <= Number(r.reorder_level)
        return <span className={low ? 'font-semibold text-amber-600' : ''}>{formatQty(q)} {r.unit_of_measurement ?? ''}</span>
      } },
    { key: 'status', header: 'Status', render: (r) => (r.is_active ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>) },
    ...(canEdit || canDelete ? [{
      key: '_a', header: '', align: 'right' as const,
      render: (r: ProductLite) => (
        <div className="flex justify-end gap-1">
          {canEdit && <button aria-label="Edit product" onClick={() => setEditing(r)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>}
          {canEdit && <button aria-label={r.is_active ? 'Deactivate product' : 'Activate product'} onClick={() => void toggleActive(r)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100"><Power className="h-4 w-4" /></button>}
          {canDelete && <button aria-label="Delete product" onClick={() => setDeleting(r)} className="rounded p-1.5 text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>}
        </div>
      ),
    }] : []),
  ]

  async function toggleActive(p: ProductLite) {
    await run(async () => {
      const { error } = await supabase.from('products').update({ is_active: !p.is_active }).eq('id', p.id)
      if (error) throw error
    }, { success: p.is_active ? 'Product deactivated' : 'Product activated', invalidate: ['products', 'dashboard'] })
  }

  async function remove() {
    if (!deleting) return
    const ok = await run(async () => {
      const { error } = await supabase.from('products').delete().eq('id', deleting.id)
      if (error) throw error
      return true
    }, { success: 'Product deleted', invalidate: ['products', 'dashboard'] })
    if (ok) setDeleting(null)
  }

  function exportCsv() {
    downloadCsv('products.csv', ['Name', 'SKU', 'Category', 'HSN', 'GST %', 'Purchase price', 'Selling price', 'Reorder level', 'Stock', 'Unit', 'Status'],
      rows.map((p) => [p.name, p.sku, p.category_id ? catNames.get(p.category_id) : '', p.hsn_code, p.gst_rate, p.purchase_price, p.selling_price, p.reorder_level,
        Number(balMap.get(p.id)?.current_quantity ?? 0), p.unit_of_measurement, p.is_active ? 'Active' : 'Inactive']))
  }

  return (
    <div>
      <PageHeader title="Products" subtitle="Your item master with current stock"
        actions={<>
          <Button variant="secondary" onClick={exportCsv} disabled={rows.length === 0}>Export CSV</Button>
          {can('products.create') && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Add product</Button>}
        </>} />
      <Card>
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} loading={products.isLoading}
          error={products.isError ? friendlyError(products.error) : null} onRetry={() => void products.refetch()}
          searchText={(r) => `${r.name} ${r.sku ?? ''} ${r.hsn_code ?? ''}`} searchPlaceholder="Search by name, SKU or HSN..."
          toolbar={<div className="w-40"><SelectField aria-label="Status filter" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All</option></SelectField></div>}
          emptyTitle="No products found" emptyHint="Add your first product to start tracking stock." />
      </Card>
      {editing && <ProductForm key={editing === 'new' ? 'new' : editing.id} product={editing === 'new' ? null : editing} categories={categories.data ?? []} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={!!deleting} title="Delete product" tone="danger" confirmLabel="Delete" loading={busy}
        message={<>Delete <strong>{deleting?.name}</strong>? Products with stock history cannot be deleted - deactivate them instead.</>}
        onConfirm={() => void remove()} onCancel={() => setDeleting(null)} />
    </div>
  )
}
