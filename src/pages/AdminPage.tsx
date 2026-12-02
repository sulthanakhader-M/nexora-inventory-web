import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { rpc, supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useAction } from '../hooks/useAction'
import { Card, PageHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Feedback'
import { DataTable, type Column } from '../components/ui/DataTable'
import { Modal } from '../components/ui/Modal'
import { SelectField, TextAreaField, TextField } from '../components/ui/Fields'
import { checkNumber } from '../lib/validation'
import { formatDate, formatMoney } from '../lib/format'
import { friendlyError } from '../lib/errors'

interface Pending { payment_id: string; company_id: string; company_name: string; plan_name: string | null; amount: number; payment_method: string | null; reference_number: string | null; payment_date: string | null; notes: string | null; created_at: string }
interface Comp { company_id: string; company_name: string; owner_email: string | null; created_at: string; status: string; effective_status: string; expiry_date: string | null; days_remaining: number | null; last_payment_date: string | null }
interface PlanRow { id: string; plan_name: string; billing_interval: 'monthly' | 'yearly'; price: number; duration_days: number; description: string | null; is_active: boolean }

type Tab = 'payments' | 'companies' | 'plans'
const statusTone: Record<string, 'green' | 'blue' | 'red' | 'slate'> = { active: 'green', trial: 'blue', expired: 'red', suspended: 'red', cancelled: 'red' }

export default function AdminPage() {
  const { ctx, signOut } = useAuth()
  const [tab, setTab] = useState<Tab>('payments')
  const tabs: [Tab, string][] = [['payments', 'Pending payments'], ['companies', 'Companies'], ['plans', 'Plans']]
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4">
        <p className="text-sm font-semibold text-slate-900">Nexora Inventory - Platform admin</p>
        <div className="flex items-center gap-3 text-sm">
          {ctx && <Link to="/" className="text-indigo-600 hover:underline">Back to my company</Link>}
          <button onClick={() => void signOut()} className="text-slate-600 hover:text-slate-900">Sign out</button>
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-4 sm:p-6">
        <PageHeader title="Platform administration" subtitle="Billing data only. Tenant stock, invoices and customers are not accessible here." />
        <div className="mb-4 flex gap-2">
          {tabs.map(([k, label]) => <button key={k} onClick={() => setTab(k)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === k ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>{label}</button>)}
        </div>
        {tab === 'payments' && <PaymentsTab />}
        {tab === 'companies' && <CompaniesTab />}
        {tab === 'plans' && <PlansTab />}
      </main>
    </div>
  )
}

function PaymentsTab() {
  const { run, busy } = useAction()
  const q = useQuery({ queryKey: ['admin', 'pending'], queryFn: () => rpc<Pending[]>('admin_list_pending_payments') })
  const [target, setTarget] = useState<{ p: Pending; approve: boolean } | null>(null)
  const [note, setNote] = useState('')

  async function confirm() {
    if (!target) return
    const ok = await run(async () => { await rpc('admin_verify_payment', { p_payment_id: target.p.payment_id, p_approve: target.approve, p_note: note.trim() || null }); return true },
      { success: target.approve ? 'Payment approved and subscription extended' : 'Payment rejected', invalidate: ['admin'] })
    if (ok) { setTarget(null); setNote('') }
  }
  const columns: Column<Pending>[] = [
    { key: 'd', header: 'Requested', render: (p) => formatDate(p.created_at) },
    { key: 'c', header: 'Company', render: (p) => <span className="font-medium text-slate-800">{p.company_name}</span> },
    { key: 'p', header: 'Plan', render: (p) => p.plan_name ?? '-' },
    { key: 'a', header: 'Amount', align: 'right', render: (p) => formatMoney(p.amount) },
    { key: 'm', header: 'Method', render: (p) => p.payment_method ?? '-' },
    { key: 'r', header: 'Reference', render: (p) => p.reference_number ?? '-' },
    { key: 'pd', header: 'Paid on', render: (p) => formatDate(p.payment_date) },
    { key: 'x', header: '', align: 'right', render: (p) => (
      <div className="flex justify-end gap-2">
        <Button size="sm" onClick={() => { setTarget({ p, approve: true }); setNote('') }}>Approve</Button>
        <Button size="sm" variant="danger" onClick={() => { setTarget({ p, approve: false }); setNote('') }}>Reject</Button>
      </div>) },
  ]
  return (
    <Card>
      <p className="mb-3 text-xs text-slate-500">Check each payment in your bank or UPI account before approving. Approving extends the subscription immediately.</p>
      <DataTable columns={columns} rows={q.data} rowKey={(p) => p.payment_id} loading={q.isLoading} error={q.isError ? friendlyError(q.error) : null} onRetry={() => void q.refetch()} emptyTitle="No pending payments" />
      <Modal open={!!target} title={target?.approve ? 'Approve payment' : 'Reject payment'} onClose={() => setTarget(null)}
        footer={<><Button variant="secondary" onClick={() => setTarget(null)} disabled={busy}>Cancel</Button><Button variant={target?.approve ? 'primary' : 'danger'} onClick={() => void confirm()} loading={busy}>{target?.approve ? 'Approve' : 'Reject'}</Button></>}>
        <p className="mb-3 text-sm text-slate-600">{target?.p.company_name} - {formatMoney(target?.p.amount)} - ref {target?.p.reference_number}</p>
        <TextAreaField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      </Modal>
    </Card>
  )
}

function CompaniesTab() {
  const { run, busy } = useAction()
  const [search, setSearch] = useState('')
  const q = useQuery({ queryKey: ['admin', 'companies', search], queryFn: () => rpc<Comp[]>('admin_list_companies', { p_search: search.trim() || null, p_limit: 200, p_offset: 0 }) })
  const [extend, setExtend] = useState<Comp | null>(null)
  const [days, setDays] = useState('30')
  const [note, setNote] = useState('')
  const [err, setErr] = useState<string | null>(null)

  async function setStatus(c: Comp, action: 'suspend' | 'cancel' | 'restore') {
    if (action !== 'restore' && !window.confirm(`${action === 'suspend' ? 'Suspend' : 'Cancel'} ${c.company_name}? They will be read-only.`)) return
    await run(() => rpc('admin_set_subscription_status', { p_company_id: c.company_id, p_action: action, p_note: null }), { success: 'Status updated', invalidate: ['admin'] })
  }
  async function doExtend() {
    if (!extend) return
    const m = checkNumber(days, 'Days', { decimals: 0, positive: true, required: true })
    if (m) return setErr(m)
    setErr(null)
    const ok = await run(async () => { await rpc('admin_extend_subscription', { p_company_id: extend.company_id, p_days: Number(days), p_note: note.trim() || null }); return true }, { success: 'Subscription extended', invalidate: ['admin'] })
    if (ok) { setExtend(null); setNote('') }
  }

  const columns: Column<Comp>[] = [
    { key: 'n', header: 'Company', sortValue: (c) => c.company_name, render: (c) => <div><p className="font-medium text-slate-800">{c.company_name}</p><p className="text-xs text-slate-500">{c.owner_email ?? '-'}</p></div> },
    { key: 's', header: 'Status', render: (c) => <Badge tone={statusTone[c.effective_status] ?? 'slate'}>{c.effective_status}</Badge> },
    { key: 'e', header: 'Expires', sortValue: (c) => c.expiry_date, render: (c) => formatDate(c.expiry_date) },
    { key: 'd', header: 'Days left', align: 'right', render: (c) => (c.days_remaining ?? '-') },
    { key: 'l', header: 'Last payment', render: (c) => formatDate(c.last_payment_date) },
    { key: 'a', header: '', align: 'right', render: (c) => (
      <div className="flex justify-end gap-1">
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => { setExtend(c); setDays('30'); setNote(''); setErr(null) }}>Extend</Button>
        {c.status === 'suspended' || c.status === 'cancelled'
          ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => void setStatus(c, 'restore')}>Restore</Button>
          : <Button size="sm" variant="danger" disabled={busy} onClick={() => void setStatus(c, 'suspend')}>Suspend</Button>}
      </div>) },
  ]
  return (
    <Card>
      <div className="mb-3 max-w-xs"><TextField aria-label="Search companies" placeholder="Search company name..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <DataTable columns={columns} rows={q.data} rowKey={(c) => c.company_id} loading={q.isLoading} error={q.isError ? friendlyError(q.error) : null} onRetry={() => void q.refetch()} pageSize={15} emptyTitle="No companies found" />
      <Modal open={!!extend} title={`Extend ${extend?.company_name ?? ''}`} onClose={() => setExtend(null)}
        footer={<><Button variant="secondary" onClick={() => setExtend(null)} disabled={busy}>Cancel</Button><Button onClick={() => void doExtend()} loading={busy}>Extend</Button></>}>
        <div className="space-y-3">
          <TextField label="Free days to add" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} error={err ?? undefined} />
          <TextAreaField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </Modal>
    </Card>
  )
}

function PlansTab() {
  const { run, busy } = useAction()
  const q = useQuery({
    queryKey: ['admin', 'plans'],
    queryFn: async () => { const { data, error } = await supabase.from('subscription_plans').select('*').order('price'); if (error) throw error; return (data ?? []) as PlanRow[] },
  })
  const [editing, setEditing] = useState<PlanRow | 'new' | null>(null)
  const [v, setV] = useState({ name: '', interval: 'monthly', price: '', days: '30', description: '', active: true })
  const [errors, setErrors] = useState<Record<string, string>>({})

  function open(p: PlanRow | 'new') {
    setEditing(p); setErrors({})
    setV(p === 'new' ? { name: '', interval: 'monthly', price: '', days: '30', description: '', active: true }
      : { name: p.plan_name, interval: p.billing_interval, price: String(p.price), days: String(p.duration_days), description: p.description ?? '', active: p.is_active })
  }
  async function save() {
    const e: Record<string, string> = {}
    if (!v.name.trim()) e.name = 'Plan name is required.'
    const pr = checkNumber(v.price, 'Price', { decimals: 2, required: true }); if (pr) e.price = pr
    const d = checkNumber(v.days, 'Duration', { decimals: 0, positive: true, required: true }); if (d) e.days = d
    setErrors(e)
    if (Object.keys(e).length) return
    const payload = { plan_name: v.name.trim(), billing_interval: v.interval, price: Number(v.price), duration_days: Number(v.days), description: v.description.trim() || null, is_active: v.active, updated_at: new Date().toISOString() }
    const ok = await run(async () => {
      const { error } = editing === 'new' ? await supabase.from('subscription_plans').insert(payload) : await supabase.from('subscription_plans').update(payload).eq('id', (editing as PlanRow).id)
      if (error) throw error
      return true
    }, { success: 'Plan saved', invalidate: ['admin', 'subscription'] })
    if (ok) setEditing(null)
  }

  const columns: Column<PlanRow>[] = [
    { key: 'n', header: 'Plan', render: (p) => <span className="font-medium text-slate-800">{p.plan_name}</span> },
    { key: 'i', header: 'Interval', render: (p) => p.billing_interval },
    { key: 'p', header: 'Price', align: 'right', render: (p) => formatMoney(p.price) },
    { key: 'd', header: 'Days', align: 'right', render: (p) => p.duration_days },
    { key: 's', header: 'Status', render: (p) => (p.is_active ? <Badge tone="green">Active</Badge> : <Badge>Hidden</Badge>) },
    { key: 'a', header: '', align: 'right', render: (p) => <Button size="sm" variant="secondary" onClick={() => open(p)}>Edit</Button> },
  ]
  return (
    <Card title="Subscription plans" action={<Button size="sm" onClick={() => open('new')}>Add plan</Button>}>
      <DataTable columns={columns} rows={q.data} rowKey={(p) => p.id} loading={q.isLoading} error={q.isError ? friendlyError(q.error) : null} onRetry={() => void q.refetch()} emptyTitle="No plans yet" emptyHint="Add a monthly and a yearly plan so companies can renew." />
      <Modal open={!!editing} title={editing === 'new' ? 'Add plan' : 'Edit plan'} onClose={() => setEditing(null)}
        footer={<><Button variant="secondary" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Save</Button></>}>
        <div className="space-y-3">
          <TextField label="Plan name" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} error={errors.name} />
          <SelectField label="Billing interval" value={v.interval} onChange={(e) => setV({ ...v, interval: e.target.value })}><option value="monthly">Monthly</option><option value="yearly">Yearly</option></SelectField>
          <TextField label="Price" required inputMode="decimal" value={v.price} onChange={(e) => setV({ ...v, price: e.target.value })} error={errors.price} />
          <TextField label="Duration (days)" required inputMode="numeric" value={v.days} onChange={(e) => setV({ ...v, days: e.target.value })} error={errors.days} />
          <TextAreaField label="Description" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
          <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} /> Available to companies</label>
        </div>
      </Modal>
    </Card>
  )
}
