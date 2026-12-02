import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { rpc } from '../lib/supabase'
import { useAuth, useCompany } from '../context/AuthContext'
import { useAction } from '../hooks/useAction'
import { Card, PageHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge, Spinner, ErrorState } from '../components/ui/Feedback'
import { DataTable, type Column } from '../components/ui/DataTable'
import { SelectField, TextAreaField, TextField } from '../components/ui/Fields'
import { formatDate, formatMoney, todayInTz } from '../lib/format'
import { friendlyError } from '../lib/errors'

interface Sub {
  status: string; effective_status: 'trial' | 'active' | 'expired' | 'suspended' | 'cancelled'; plan_name: string | null
  start_date: string | null; expiry_date: string | null; trial_end_date: string | null; last_payment_date: string | null; days_remaining: number | null
}
interface Plan { id: string; plan_name: string; billing_interval: string; price: number; duration_days: number; description: string | null }
interface Payment { id: string; amount: number; status: 'pending' | 'paid' | 'failed' | 'refunded'; payment_date: string | null; payment_method: string | null; reference_number: string | null; plan_name: string | null; created_at: string }
interface Data { subscription: Sub | null; plans: Plan[]; payments: Payment[] }

const tone = { trial: 'blue', active: 'green', expired: 'red', suspended: 'red', cancelled: 'red' } as const
const payTone = { pending: 'amber', paid: 'green', failed: 'red', refunded: 'slate' } as const

export default function SubscriptionPage() {
  const { can } = useAuth()
  const { company } = useCompany()
  const { run, busy } = useAction()
  const today = todayInTz(company.timezone)
  const cur = company.currency_code

  const q = useQuery({ queryKey: ['subscription', company.id], queryFn: () => rpc<Data>('get_my_subscription') })
  const [planId, setPlanId] = useState('')
  const [method, setMethod] = useState('UPI')
  const [reference, setReference] = useState('')
  const [date, setDate] = useState(today)
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  if (q.isLoading) return <Spinner />
  if (q.isError || !q.data) return <ErrorState message={friendlyError(q.error)} onRetry={() => void q.refetch()} />
  const { subscription: sub, plans, payments } = q.data
  const hasPending = payments.some((p) => p.status === 'pending')

  async function submit() {
    const e: Record<string, string> = {}
    if (!planId) e.plan = 'Choose a plan.'
    if (!reference.trim()) e.reference = 'Enter the payment reference (UTR / transaction id).'
    if (date > today) e.date = 'Date cannot be in the future.'
    setErrors(e)
    if (Object.keys(e).length) return
    const ok = await run(async () => { await rpc('request_renewal', { p_plan_id: planId, p_payment_method: method, p_reference_number: reference.trim(), p_payment_date: date, p_notes: notes.trim() || null }); return true },
      { success: 'Renewal request sent. Access is extended after your payment is verified.', invalidate: ['subscription'] })
    if (ok) { setReference(''); setNotes(''); setPlanId('') }
  }

  const columns: Column<Payment>[] = [
    { key: 'd', header: 'Requested', render: (p) => formatDate(p.created_at) },
    { key: 'p', header: 'Plan', render: (p) => p.plan_name ?? '-' },
    { key: 'a', header: 'Amount', align: 'right', render: (p) => formatMoney(p.amount, cur) },
    { key: 'm', header: 'Method', render: (p) => p.payment_method ?? '-' },
    { key: 'r', header: 'Reference', render: (p) => p.reference_number ?? '-' },
    { key: 's', header: 'Status', render: (p) => <Badge tone={payTone[p.status]}>{p.status === 'failed' ? 'Rejected' : p.status[0].toUpperCase() + p.status.slice(1)}</Badge> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Subscription" subtitle="Your plan, renewal and payment history" />
      <Card title="Account status">
        {sub ? (
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div><dt className="text-xs uppercase text-slate-500">Status</dt><dd className="mt-1"><Badge tone={tone[sub.effective_status]}>{sub.effective_status[0].toUpperCase() + sub.effective_status.slice(1)}</Badge></dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Plan</dt><dd className="mt-1 font-medium">{sub.plan_name ?? (sub.status === 'trial' ? 'Free trial' : '-')}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">{sub.expiry_date ? 'Expires on' : 'Trial ends on'}</dt><dd className="mt-1 font-medium">{formatDate(sub.expiry_date ?? sub.trial_end_date)}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Days left</dt><dd className="mt-1 font-medium">{sub.days_remaining !== null && sub.days_remaining >= 0 ? sub.days_remaining : 0}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Last payment</dt><dd className="mt-1">{formatDate(sub.last_payment_date)}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Started</dt><dd className="mt-1">{formatDate(sub.start_date)}</dd></div>
          </dl>
        ) : <p className="text-sm text-slate-500">No subscription record found.</p>}
        {sub && sub.effective_status === 'expired' && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Your subscription has expired. Your business data is safe. Renew to restore full access.</p>}
      </Card>

      {can('subscription.manage') && (
        <Card title="Request renewal">
          {hasPending ? <p className="text-sm text-amber-700">A renewal request is already waiting for verification. You can send another once it is processed.</p> : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SelectField label="Plan" required value={planId} onChange={(e) => setPlanId(e.target.value)} error={errors.plan}>
                <option value="">Select plan...</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.plan_name} - {formatMoney(p.price, cur)} / {p.duration_days} days</option>)}</SelectField>
              <SelectField label="Payment method" value={method} onChange={(e) => setMethod(e.target.value)}>
                <option>UPI</option><option>Bank transfer</option><option>Cheque</option><option>Cash</option></SelectField>
              <TextField label="Payment reference" required value={reference} onChange={(e) => setReference(e.target.value)} error={errors.reference} hint="UTR / transaction id / cheque number" />
              <TextField label="Payment date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} />
              <div className="sm:col-span-2"><TextAreaField label="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
              <div className="flex justify-end sm:col-span-2"><Button onClick={() => void submit()} loading={busy} disabled={plans.length === 0}>Submit renewal request</Button></div>
              {plans.length === 0 && <p className="text-xs text-slate-500 sm:col-span-2">No plans are available yet. Please contact support.</p>}
            </div>
          )}
          <p className="mt-3 text-xs text-slate-500">After you pay, our team verifies the payment and extends your subscription.</p>
        </Card>
      )}

      <Card title="Payment history">
        <DataTable columns={columns} rows={payments} rowKey={(p) => p.id} emptyTitle="No payments yet" pageSize={10} />
      </Card>
    </div>
  )
}
