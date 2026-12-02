import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuth, useCompany } from '../context/AuthContext'
import { useAction } from '../hooks/useAction'
import { Card, PageHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Spinner } from '../components/ui/Feedback'
import { SelectField, TextAreaField, TextField } from '../components/ui/Fields'
import { INDIA_STATES, GSTIN_REGEX } from '../lib/indiaStates'
import { isEmail, textOrNull } from '../lib/validation'
import { friendlyError } from '../lib/errors'

interface Settings {
  allow_negative_stock: boolean; invoice_prefix: string | null; next_invoice_number: number
  reminder_days_before: number[]; invoice_terms: string | null; bank_details: string | null; logo_url: string | null
}

export default function SettingsPage() {
  const { can } = useAuth()
  const { company } = useCompany()
  const qc = useQueryClient()
  const { run, busy } = useAction()
  const canEdit = can('company_settings.edit')

  const [p, setP] = useState({ name: company.name, gstin: company.gstin ?? '', state_code: company.state_code ?? '33', address: company.address ?? '', phone: company.phone ?? '', email: company.email ?? '' })
  const [pErr, setPErr] = useState<Record<string, string>>({})

  const settings = useQuery({
    queryKey: ['settings', company.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('company_settings').select('allow_negative_stock, invoice_prefix, next_invoice_number, reminder_days_before, invoice_terms, bank_details, logo_url').eq('company_id', company.id).single()
      if (error) throw error
      return data as Settings
    },
  })
  const [s, setS] = useState({ prefix: '', terms: '', bank: '', negative: false, reminders: '' })
  useEffect(() => {
    if (settings.data) setS({ prefix: settings.data.invoice_prefix ?? '', terms: settings.data.invoice_terms ?? '', bank: settings.data.bank_details ?? '', negative: settings.data.allow_negative_stock, reminders: (settings.data.reminder_days_before ?? []).join(', ') })
  }, [settings.data])

  async function saveProfile() {
    const e: Record<string, string> = {}
    if (!p.name.trim()) e.name = 'Company name is required.'
    const g = p.gstin.trim().toUpperCase()
    if (g && !GSTIN_REGEX.test(g)) e.gstin = 'Enter a valid 15-character GSTIN.'
    else if (g && g.slice(0, 2) !== p.state_code) e.gstin = 'The first two digits must match the state code.'
    if (p.email.trim() && !isEmail(p.email)) e.email = 'Enter a valid e-mail address.'
    setPErr(e)
    if (Object.keys(e).length) return
    const st = INDIA_STATES.find((x) => x.code === p.state_code)
    await run(async () => {
      const { error } = await supabase.from('companies').update({
        name: p.name.trim(), gstin: textOrNull(g), state: st?.name ?? null, state_code: st?.code ?? null,
        address: textOrNull(p.address), phone: textOrNull(p.phone), email: textOrNull(p.email),
      }).eq('id', company.id)
      if (error) throw error
      await qc.invalidateQueries({ queryKey: ['my-context'] })
    }, { success: 'Company profile saved' })
  }

  const [sErr, setSErr] = useState<Record<string, string>>({})
  async function saveSettings() {
    const e: Record<string, string> = {}
    const days = s.reminders.split(',').map((x) => x.trim()).filter(Boolean)
    if (days.some((d) => !/^\d+$/.test(d) || Number(d) < 1 || Number(d) > 365)) e.reminders = 'Use whole numbers between 1 and 365, separated by commas.'
    if (s.prefix.length > 10) e.prefix = 'Use at most 10 characters.'
    setSErr(e)
    if (Object.keys(e).length) return
    await run(async () => {
      const { error } = await supabase.from('company_settings').update({
        invoice_prefix: textOrNull(s.prefix), invoice_terms: textOrNull(s.terms), bank_details: textOrNull(s.bank),
        allow_negative_stock: s.negative, reminder_days_before: days.map(Number).sort((a, b) => b - a),
      }).eq('company_id', company.id)
      if (error) throw error
      await qc.invalidateQueries({ queryKey: ['settings'] })
      await qc.invalidateQueries({ queryKey: ['my-context'] })
    }, { success: 'Invoice and stock settings saved' })
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Company Settings" subtitle={canEdit ? 'Details printed on your invoices' : 'View only - your role cannot change settings'} />
      <Card title="Company profile">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField label="Company name" required disabled={!canEdit} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} error={pErr.name} />
          <TextField label="GSTIN" disabled={!canEdit} maxLength={15} value={p.gstin} onChange={(e) => setP({ ...p, gstin: e.target.value.toUpperCase() })} error={pErr.gstin} />
          <SelectField label="State" disabled={!canEdit} value={p.state_code} onChange={(e) => setP({ ...p, state_code: e.target.value })} hint="Decides CGST/SGST or IGST on invoices.">
            {INDIA_STATES.map((x) => <option key={x.code} value={x.code}>{x.name} ({x.code})</option>)}</SelectField>
          <TextField label="Time zone" disabled value={company.timezone} hint="Changing the time zone is not available yet. Contact support." />
          <TextField label="Phone" disabled={!canEdit} value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} />
          <TextField label="E-mail" type="email" disabled={!canEdit} value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} error={pErr.email} />
          <div className="sm:col-span-2"><TextAreaField label="Address" disabled={!canEdit} value={p.address} onChange={(e) => setP({ ...p, address: e.target.value })} /></div>
        </div>
        {canEdit && <div className="mt-4 flex justify-end"><Button onClick={() => void saveProfile()} loading={busy}>Save profile</Button></div>}
      </Card>

      <Card title="Invoice and stock settings">
        {settings.isLoading ? <Spinner /> : settings.isError ? <p className="text-sm text-red-600">{friendlyError(settings.error)}</p> : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField label="Invoice number prefix" disabled={!canEdit} value={s.prefix} onChange={(e) => setS({ ...s, prefix: e.target.value })} error={sErr.prefix}
                hint={`Example: ${s.prefix || ''}${String(settings.data?.next_invoice_number ?? 1).padStart(5, '0')}`} />
              <TextField label="Next invoice number" disabled value={String(settings.data?.next_invoice_number ?? '')} hint="Assigned automatically when an invoice is finalized." />
              <TextField label="Renewal reminder days" disabled={!canEdit} value={s.reminders} onChange={(e) => setS({ ...s, reminders: e.target.value })} error={sErr.reminders} hint="Show a banner this many days before expiry, e.g. 15, 7, 3, 1." />
              <label className="flex items-start gap-2 pt-6 text-sm text-slate-700">
                <input type="checkbox" className="mt-1" disabled={!canEdit} checked={s.negative} onChange={(e) => setS({ ...s, negative: e.target.checked })} />
                <span>Allow negative stock<br /><span className="text-xs text-slate-500">Lets you issue more than you have in stock. Not recommended.</span></span>
              </label>
              <div className="sm:col-span-2"><TextAreaField label="Bank details (printed on invoices)" disabled={!canEdit} value={s.bank} onChange={(e) => setS({ ...s, bank: e.target.value })} /></div>
              <div className="sm:col-span-2"><TextAreaField label="Terms and conditions (printed on invoices)" disabled={!canEdit} value={s.terms} onChange={(e) => setS({ ...s, terms: e.target.value })} /></div>
            </div>
            <p className="mt-3 text-xs text-slate-500">Company logo upload is not available yet - it needs storage setup on the backend.</p>
            {canEdit && <div className="mt-4 flex justify-end"><Button onClick={() => void saveSettings()} loading={busy}>Save settings</Button></div>}
          </>
        )}
      </Card>
    </div>
  )
}
