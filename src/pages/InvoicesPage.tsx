import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { nameMap, useCustomers } from '../features/common/lookups'
import { useAuth, useCompany } from '../context/AuthContext'
import { Card, PageHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Feedback'
import { DataTable, type Column } from '../components/ui/DataTable'
import { SelectField, TextField } from '../components/ui/Fields'
import { formatDate, formatMoney } from '../lib/format'
import { friendlyError } from '../lib/errors'

interface InvRow {
  id: string; invoice_number: string | null; invoice_date: string; status: 'draft' | 'finalized' | 'cancelled'
  customer_id: string; customer_snapshot: { name?: string } | null; grand_total: number; payment_status: 'unpaid' | 'paid'
}
const PAGE = 25
const statusTone = { draft: 'slate', finalized: 'green', cancelled: 'red' } as const

export default function InvoicesPage() {
  const { can } = useAuth()
  const { company } = useCompany()
  const navigate = useNavigate()
  const customers = useCustomers()
  const cNames = useMemo(() => nameMap(customers.data), [customers.data])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [payment, setPayment] = useState('')
  const [customer, setCustomer] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(0)

  const q = useQuery({
    queryKey: ['invoices', 'list', company.id, search, status, payment, customer, from, to, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let b = supabase.from('invoices')
        .select('id, invoice_number, invoice_date, status, customer_id, customer_snapshot, grand_total, payment_status', { count: 'exact' })
        .order('invoice_date', { ascending: false }).order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1)
      if (search.trim()) b = b.ilike('invoice_number', `%${search.trim()}%`)
      if (status) b = b.eq('status', status)
      if (payment) b = b.eq('payment_status', payment)
      if (customer) b = b.eq('customer_id', customer)
      if (from) b = b.gte('invoice_date', from)
      if (to) b = b.lte('invoice_date', to)
      const { data, error, count } = await b
      if (error) throw error
      return { rows: (data ?? []) as InvRow[], count: count ?? 0 }
    },
  })
  const reset = () => setPage(0)
  const total = q.data?.count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE))

  const columns: Column<InvRow>[] = [
    { key: 'n', header: 'Invoice', render: (r) => <Link to={`/invoices/${r.id}`} className="font-medium text-indigo-600 hover:underline">{r.invoice_number ?? 'Draft'}</Link> },
    { key: 'd', header: 'Date', render: (r) => formatDate(r.invoice_date) },
    { key: 'c', header: 'Customer', render: (r) => r.customer_snapshot?.name ?? cNames.get(r.customer_id) ?? '-' },
    { key: 't', header: 'Total', align: 'right', render: (r) => <span className="font-medium">{formatMoney(r.grand_total, company.currency_code)}</span> },
    { key: 's', header: 'Status', render: (r) => <Badge tone={statusTone[r.status]}>{r.status[0].toUpperCase() + r.status.slice(1)}</Badge> },
    { key: 'p', header: 'Payment', render: (r) => (r.status !== 'finalized' ? '-' : r.payment_status === 'paid' ? <Badge tone="green">Paid</Badge> : <Badge tone="amber">Unpaid</Badge>) },
  ]

  return (
    <div>
      <PageHeader title="Invoices" subtitle="GST invoices. Amounts are calculated by the server."
        actions={can('invoices.create') ? <Button onClick={() => navigate('/invoices/new')}><Plus className="h-4 w-4" /> New invoice</Button> : undefined} />
      <Card>
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <TextField label="Invoice no." value={search} onChange={(e) => { setSearch(e.target.value); reset() }} placeholder="Search..." />
          <SelectField label="Customer" value={customer} onChange={(e) => { setCustomer(e.target.value); reset() }}>
            <option value="">All customers</option>{(customers.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</SelectField>
          <SelectField label="Status" value={status} onChange={(e) => { setStatus(e.target.value); reset() }}>
            <option value="">All</option><option value="draft">Draft</option><option value="finalized">Finalized</option><option value="cancelled">Cancelled</option></SelectField>
          <SelectField label="Payment" value={payment} onChange={(e) => { setPayment(e.target.value); reset() }}>
            <option value="">All</option><option value="unpaid">Unpaid</option><option value="paid">Paid</option></SelectField>
          <TextField label="From" type="date" value={from} onChange={(e) => { setFrom(e.target.value); reset() }} />
          <TextField label="To" type="date" value={to} onChange={(e) => { setTo(e.target.value); reset() }} />
        </div>
        <DataTable columns={columns} rows={q.data?.rows} rowKey={(r) => r.id} loading={q.isLoading} error={q.isError ? friendlyError(q.error) : null}
          onRetry={() => void q.refetch()} pageSize={PAGE} emptyTitle="No invoices found" emptyHint="Create an invoice or change the filters." />
        <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
          <span>{total} invoices</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
            <span>Page {page + 1} of {pages}</span>
            <Button size="sm" variant="secondary" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      </Card>
    </div>
  )
}
