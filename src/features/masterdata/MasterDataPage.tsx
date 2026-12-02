import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { fetchAll } from '../common/lookups'
import { useAuth, useCompany } from '../../context/AuthContext'
import { useAction } from '../../hooks/useAction'
import { Card, PageHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { DataTable, type Column } from '../../components/ui/DataTable'
import { ConfirmDialog, Modal } from '../../components/ui/Modal'
import { SelectField, TextAreaField, TextField } from '../../components/ui/Fields'
import { INDIA_STATES, GSTIN_REGEX } from '../../lib/indiaStates'
import { friendlyError } from '../../lib/errors'
import { isEmail } from '../../lib/validation'

export interface FieldDef {
  key: string
  label: string
  type?: 'text' | 'email' | 'textarea' | 'state' | 'gstin'
  required?: boolean
  /** For type 'state': also store the GST state code in `state_code`. */
  withCode?: boolean
}
type Row = Record<string, any> & { id: string }

interface Props {
  title: string
  subtitle: string
  noun: string
  table: 'product_categories' | 'suppliers' | 'customers'
  /** Permission prefix, e.g. 'suppliers' -> suppliers.create / .edit / .delete */
  perm: string
  fields: FieldDef[]
  columns: Column<Row>[]
  searchKeys: string[]
  cacheKey: string
}

export default function MasterDataPage({ title, subtitle, noun, table, perm, fields, columns, searchKeys, cacheKey }: Props) {
  const { can } = useAuth()
  const { company } = useCompany()
  const { run, busy } = useAction()
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Row | null>(null)

  const q = useQuery({ queryKey: [cacheKey, company.id], queryFn: () => fetchAll<Row>(table, '*', 'name') })

  const canCreate = can(`${perm}.create`), canEdit = can(`${perm}.edit`), canDelete = can(`${perm}.delete`)

  const cols: Column<Row>[] = useMemo(() => [
    ...columns,
    ...(canEdit || canDelete ? [{
      key: '_actions', header: '', align: 'right' as const,
      render: (r: Row) => (
        <div className="flex justify-end gap-1">
          {canEdit && <button aria-label={`Edit ${noun}`} onClick={() => setEditing(r)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>}
          {canDelete && <button aria-label={`Delete ${noun}`} onClick={() => setDeleting(r)} className="rounded p-1.5 text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>}
        </div>
      ),
    }] : []),
  ], [columns, canEdit, canDelete, noun])

  async function remove() {
    if (!deleting) return
    const ok = await run(async () => {
      const { error } = await supabase.from(table).delete().eq('id', deleting.id)
      if (error) throw error
      return true
    }, { success: `${noun} deleted`, invalidate: [cacheKey] })
    if (ok) setDeleting(null)
  }

  return (
    <div>
      <PageHeader title={title} subtitle={subtitle}
        actions={canCreate ? <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Add {noun}</Button> : undefined} />
      <Card>
        <DataTable columns={cols} rows={q.data} rowKey={(r) => r.id} loading={q.isLoading}
          error={q.isError ? friendlyError(q.error) : null} onRetry={() => void q.refetch()}
          searchText={(r) => searchKeys.map((k) => String(r[k] ?? '')).join(' ')} searchPlaceholder={`Search ${title.toLowerCase()}...`}
          emptyTitle={`No ${title.toLowerCase()} yet`} emptyHint={canCreate ? `Use "Add ${noun}" to create the first one.` : undefined} />
      </Card>

      {editing && (
        <MasterForm key={editing === 'new' ? 'new' : editing.id} noun={noun} table={table} fields={fields} row={editing === 'new' ? null : editing}
          cacheKey={cacheKey} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog open={!!deleting} title={`Delete ${noun}`} tone="danger" confirmLabel="Delete" loading={busy}
        message={<>Delete <strong>{deleting?.name}</strong>? This cannot be undone. Records that are already used elsewhere cannot be deleted.</>}
        onConfirm={() => void remove()} onCancel={() => setDeleting(null)} />
    </div>
  )
}

function MasterForm({ noun, table, fields, row, cacheKey, onClose }: {
  noun: string; table: string; fields: FieldDef[]; row: Row | null; cacheKey: string; onClose: () => void
}) {
  const { run, busy } = useAction()
  const [values, setValues] = useState<Record<string, string>>(() => {
    const v: Record<string, string> = {}
    for (const f of fields) v[f.key] = String(row?.[f.key] ?? '')
    if (fields.some((f) => f.type === 'state')) {
      v.state_code = row?.state_code ?? INDIA_STATES.find((s) => s.name === row?.state)?.code ?? '33'
    }
    return v
  })
  const [errors, setErrors] = useState<Record<string, string>>({})

  const set = (k: string, v: string) => setValues((p) => ({ ...p, [k]: v }))

  function validate() {
    const e: Record<string, string> = {}
    for (const f of fields) {
      const v = (values[f.key] ?? '').trim()
      if (f.required && !v) e[f.key] = `${f.label} is required.`
      else if (v && f.type === 'email' && !isEmail(v)) e[f.key] = 'Enter a valid e-mail address.'
      else if (v && f.type === 'gstin' && !GSTIN_REGEX.test(v.toUpperCase())) e[f.key] = 'Enter a valid 15-character GSTIN.'
    }
    return e
  }

  async function save() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    const payload: Record<string, string | null> = {}
    for (const f of fields) {
      if (f.type === 'state') {
        const st = INDIA_STATES.find((s) => s.code === values.state_code)
        payload.state = st?.name ?? null
        if (f.withCode) payload.state_code = st?.code ?? null
      } else {
        const v = (values[f.key] ?? '').trim()
        payload[f.key] = v === '' ? null : f.type === 'gstin' ? v.toUpperCase() : v
      }
    }
    const ok = await run(async () => {
      const { error } = row ? await supabase.from(table).update(payload).eq('id', row.id) : await supabase.from(table).insert(payload)
      if (error) throw error
      return true
    }, { success: row ? `${noun} updated` : `${noun} added`, invalidate: [cacheKey, 'lookup'] })
    if (ok) onClose()
  }

  return (
    <Modal open title={row ? `Edit ${noun}` : `Add ${noun}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Save</Button></>}>
      <div className="space-y-3">
        {fields.map((f) => {
          if (f.type === 'textarea') return <TextAreaField key={f.key} label={f.label} value={values[f.key]} onChange={(e) => set(f.key, e.target.value)} error={errors[f.key]} />
          if (f.type === 'state') return (
            <SelectField key={f.key} label={f.label} value={values.state_code} onChange={(e) => set('state_code', e.target.value)}
              hint={f.withCode ? 'Decides CGST/SGST or IGST on invoices.' : undefined}>
              {INDIA_STATES.map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}
            </SelectField>
          )
          return <TextField key={f.key} label={f.label} required={f.required} type={f.type === 'email' ? 'email' : 'text'}
            value={values[f.key]} onChange={(e) => set(f.key, e.target.value)} error={errors[f.key]} maxLength={f.type === 'gstin' ? 15 : undefined} />
        })}
      </div>
    </Modal>
  )
}
