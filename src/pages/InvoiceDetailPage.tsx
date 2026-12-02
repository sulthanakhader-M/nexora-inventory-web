import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { rpc, supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useAction } from '../hooks/useAction'
import { Button } from '../components/ui/Button'
import { Badge, ErrorState, Spinner } from '../components/ui/Feedback'
import { ConfirmDialog, Modal } from '../components/ui/Modal'
import { TextAreaField } from '../components/ui/Fields'
import { formatDate, formatMoney, formatQty, toNumber } from '../lib/format'
import { friendlyError } from '../lib/errors'

interface PrintData {
  company: { name: string; gstin: string | null; state: string | null; state_code: string | null; address: string | null; phone: string | null; email: string | null; currency_code: string }
  settings: { logo_url: string | null; invoice_terms: string | null; bank_details: string | null }
  invoice: {
    id: string; invoice_number: string | null; invoice_date: string; status: 'draft' | 'finalized' | 'cancelled'; tax_mode: string
    subtotal: number; discount_amount: number; gst_amount: number; grand_total: number; payment_status: 'paid' | 'unpaid'
    tax_breakdown: { cgst?: number; sgst?: number; igst?: number }
    customer: { name?: string; address?: string; gstin?: string; state?: string; state_code?: string; phone?: string; email?: string } | null
  }
  items: { product_name: string; unit: string | null; hsn_code: string | null; gst_rate: number | null; quantity: number; unit_price: number; discount: number; taxable_value: number | null; tax_amount: number | null; line_total: number }[]
}

export default function InvoiceDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { can } = useAuth()
  const { run, busy } = useAction()
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [finalizing, setFinalizing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const q = useQuery({ queryKey: ['invoices', 'detail', id], queryFn: () => rpc<PrintData>('get_invoice_for_print', { p_invoice_id: id }) })

  if (q.isLoading) return <Spinner />
  if (q.isError || !q.data) return <ErrorState message={friendlyError(q.error)} onRetry={() => void q.refetch()} />

  const { company, settings, invoice: inv, items } = q.data
  const cur = company.currency_code
  const money = (v: unknown) => formatMoney(v, cur)
  const inter = inv.tax_breakdown && inv.tax_breakdown.igst !== undefined
  const refresh = { invalidate: ['invoices', 'stock', 'products', 'dashboard'] }

  async function finalize() {
    const ok = await run(async () => { await rpc('finalize_invoice', { p_invoice_id: id }); return true }, { success: 'Invoice finalized and stock updated', ...refresh })
    if (ok) setFinalizing(false)
  }
  async function cancel() {
    if (!reason.trim()) { setReasonError('Reason is required.'); return }
    const ok = await run(async () => { await rpc('cancel_invoice', { p_invoice_id: id, p_reason: reason.trim() }); return true }, { success: 'Invoice cancelled and stock restored', ...refresh })
    if (ok) { setCancelling(false); setReason('') }
  }
  async function setPayment(status: 'paid' | 'unpaid') {
    await run(() => rpc('set_invoice_payment_status', { p_invoice_id: id, p_status: status }), { success: `Marked ${status}`, invalidate: ['invoices', 'dashboard'] })
  }
  async function deleteDraft() {
    const ok = await run(async () => { const { error } = await supabase.from('invoices').delete().eq('id', id!); if (error) throw error; return true }, { success: 'Draft deleted', invalidate: ['invoices', 'dashboard'] })
    if (ok) navigate('/invoices', { replace: true })
  }

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/invoices" className="text-sm font-medium text-indigo-600 hover:underline">&larr; All invoices</Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print / Save as PDF</Button>
          {inv.status === 'draft' && can('invoices.edit') && <Button variant="secondary" onClick={() => navigate(`/invoices/${id}/edit`)}>Edit</Button>}
          {inv.status === 'draft' && can('invoices.create') && <Button onClick={() => setFinalizing(true)}>Finalize</Button>}
          {inv.status === 'draft' && can('invoices.edit') && <Button variant="danger" onClick={() => setDeleting(true)}>Delete draft</Button>}
          {inv.status === 'finalized' && can('invoices.edit') && (inv.payment_status === 'unpaid'
            ? <Button variant="secondary" onClick={() => void setPayment('paid')} disabled={busy}>Mark as paid</Button>
            : <Button variant="secondary" onClick={() => void setPayment('unpaid')} disabled={busy}>Mark as unpaid</Button>)}
          {inv.status === 'finalized' && can('invoices.cancel') && <Button variant="danger" onClick={() => { setCancelling(true); setReason(''); setReasonError('') }}>Cancel invoice</Button>}
        </div>
      </div>

      <article className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-3">
            {settings.logo_url && <img src={settings.logo_url} alt="Company logo" className="h-14 w-14 rounded object-contain" />}
            <div>
              <h1 className="text-lg font-bold text-slate-900">{company.name}</h1>
              {company.address && <p className="whitespace-pre-line text-sm text-slate-600">{company.address}</p>}
              <p className="text-sm text-slate-600">{[company.phone, company.email].filter(Boolean).join(' | ')}</p>
              {company.gstin && <p className="text-sm text-slate-700">GSTIN: {company.gstin}</p>}
              {company.state && <p className="text-sm text-slate-600">State: {company.state} ({company.state_code})</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="text-xl font-bold uppercase tracking-wide text-slate-800">Tax Invoice</p>
            <p className="mt-1 text-sm text-slate-700">No: <strong>{inv.invoice_number ?? 'DRAFT'}</strong></p>
            <p className="text-sm text-slate-700">Date: {formatDate(inv.invoice_date)}</p>
            <div className="no-print mt-1">
              {inv.status === 'draft' && <Badge>Draft</Badge>}
              {inv.status === 'cancelled' && <Badge tone="red">Cancelled</Badge>}
              {inv.status === 'finalized' && (inv.payment_status === 'paid' ? <Badge tone="green">Paid</Badge> : <Badge tone="amber">Unpaid</Badge>)}
            </div>
          </div>
        </header>

        <section className="grid grid-cols-1 gap-4 border-b border-slate-200 py-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bill to</p>
            <p className="font-medium text-slate-900">{inv.customer?.name ?? '-'}</p>
            {inv.customer?.address && <p className="whitespace-pre-line text-sm text-slate-600">{inv.customer.address}</p>}
            {inv.customer?.gstin && <p className="text-sm text-slate-700">GSTIN: {inv.customer.gstin}</p>}
            {inv.customer?.state && <p className="text-sm text-slate-600">State: {inv.customer.state} {inv.customer.state_code ? `(${inv.customer.state_code})` : ''}</p>}
          </div>
          <div className="text-sm text-slate-600 sm:text-right">
            <p>Prices are tax {inv.tax_mode}</p>
            <p>{inter ? 'Inter-state supply (IGST)' : 'Intra-state supply (CGST + SGST)'}</p>
          </div>
        </section>

        <div className="overflow-x-auto py-4">
          <table className="min-w-full text-sm">
            <thead className="border-b border-slate-300 text-xs uppercase text-slate-500">
              <tr><th className="py-2 pr-2 text-left">#</th><th className="px-2 text-left">Item</th><th className="px-2 text-left">HSN</th><th className="px-2 text-right">Qty</th>
                <th className="px-2 text-right">Rate</th><th className="px-2 text-right">Disc.</th><th className="px-2 text-right">Taxable</th><th className="px-2 text-right">GST</th><th className="pl-2 text-right">Amount</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((it, i) => (
                <tr key={i}>
                  <td className="py-2 pr-2">{i + 1}</td><td className="px-2 font-medium text-slate-800">{it.product_name}</td><td className="px-2">{it.hsn_code ?? '-'}</td>
                  <td className="px-2 text-right">{formatQty(it.quantity)} {it.unit ?? ''}</td><td className="px-2 text-right">{money(it.unit_price)}</td>
                  <td className="px-2 text-right">{toNumber(it.discount) ? money(it.discount) : '-'}</td><td className="px-2 text-right">{money(it.taxable_value)}</td>
                  <td className="px-2 text-right">{it.gst_rate != null ? `${it.gst_rate}%` : '-'}<br /><span className="text-xs text-slate-500">{money(it.tax_amount)}</span></td>
                  <td className="pl-2 text-right font-medium">{money(it.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="ml-auto w-full max-w-xs space-y-1 border-t border-slate-200 pt-3 text-sm">
          <div className="flex justify-between"><span className="text-slate-600">Taxable value</span><span>{money(inv.subtotal)}</span></div>
          {toNumber(inv.discount_amount) > 0 && <div className="flex justify-between"><span className="text-slate-600">Discount given</span><span>{money(inv.discount_amount)}</span></div>}
          {inv.tax_breakdown?.cgst !== undefined && <div className="flex justify-between"><span className="text-slate-600">CGST</span><span>{money(inv.tax_breakdown.cgst)}</span></div>}
          {inv.tax_breakdown?.sgst !== undefined && <div className="flex justify-between"><span className="text-slate-600">SGST</span><span>{money(inv.tax_breakdown.sgst)}</span></div>}
          {inv.tax_breakdown?.igst !== undefined && <div className="flex justify-between"><span className="text-slate-600">IGST</span><span>{money(inv.tax_breakdown.igst)}</span></div>}
          <div className="flex justify-between border-t border-slate-300 pt-2 text-base font-bold"><span>Grand total</span><span>{money(inv.grand_total)}</span></div>
        </section>

        {(settings.bank_details || settings.invoice_terms) && (
          <footer className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 text-xs text-slate-600 sm:grid-cols-2">
            {settings.bank_details && <div><p className="mb-1 font-semibold uppercase text-slate-500">Bank details</p><p className="whitespace-pre-line">{settings.bank_details}</p></div>}
            {settings.invoice_terms && <div><p className="mb-1 font-semibold uppercase text-slate-500">Terms</p><p className="whitespace-pre-line">{settings.invoice_terms}</p></div>}
          </footer>
        )}
        {inv.status === 'draft' && <p className="no-print mt-4 rounded bg-amber-50 px-3 py-2 text-xs text-amber-800">This is a draft. It has no invoice number and has not changed your stock.</p>}
      </article>

      <ConfirmDialog open={finalizing} title="Finalize invoice" confirmLabel="Finalize" loading={busy}
        message="This assigns the invoice number and reduces your stock. A finalized invoice cannot be edited - it can only be cancelled."
        onConfirm={() => void finalize()} onCancel={() => setFinalizing(false)} />
      <ConfirmDialog open={deleting} title="Delete draft" tone="danger" confirmLabel="Delete" loading={busy} message="This draft invoice will be deleted."
        onConfirm={() => void deleteDraft()} onCancel={() => setDeleting(false)} />
      <Modal open={cancelling} title="Cancel invoice" onClose={() => setCancelling(false)}
        footer={<><Button variant="secondary" onClick={() => setCancelling(false)} disabled={busy}>Keep invoice</Button><Button variant="danger" onClick={() => void cancel()} loading={busy}>Cancel invoice</Button></>}>
        <p className="mb-3 text-sm text-slate-600">The invoice stays on record as cancelled and the stock is returned to your inventory.</p>
        <TextAreaField label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={reasonError} />
      </Modal>
    </div>
  )
}
