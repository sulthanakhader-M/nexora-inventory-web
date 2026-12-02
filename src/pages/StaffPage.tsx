import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { rpc, supabase } from '../lib/supabase'
import { useAuth, useCompany } from '../context/AuthContext'
import { useAction } from '../hooks/useAction'
import { useToast } from '../components/ui/Toast'
import { Card, PageHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Feedback'
import { DataTable, type Column } from '../components/ui/DataTable'
import { Modal } from '../components/ui/Modal'
import { SelectField, TextField } from '../components/ui/Fields'
import { isEmail } from '../lib/validation'
import { friendlyError } from '../lib/errors'
import { formatDate } from '../lib/format'

interface Member { user_id: string; email: string; role_id: string; role_name: string; is_active: boolean; joined_at: string; last_sign_in_at: string | null }
interface RoleRow { id: string; role_name: string; is_system_role: boolean; description: string | null }

// Standard roles created from existing permission keys (no new permissions are invented).
const TEMPLATES: Record<string, { description: string; keys: string[] }> = {
  Storekeeper: {
    description: 'Manages stock entries and counts',
    keys: ['dashboard.view', 'products.view', 'product_categories.view', 'suppliers.view', 'customers.view',
      'stock_inward.view', 'stock_inward.create', 'stock_inward.edit', 'stock_outward.view', 'stock_outward.create', 'stock_outward.edit',
      'reconciliation.view', 'reconciliation.create'],
  },
  Viewer: {
    description: 'Read-only access to stock, invoices and reports',
    keys: ['dashboard.view', 'products.view', 'product_categories.view', 'suppliers.view', 'customers.view', 'stock_inward.view',
      'stock_outward.view', 'reconciliation.view', 'invoices.view', 'reports.view'],
  },
}

async function functionError(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response } | null)?.context
  if (ctx && typeof ctx.json === 'function') {
    try { const body = await ctx.json(); if (body?.error) return String(body.error) } catch { /* fall through */ }
  }
  return friendlyError(error)
}

export default function StaffPage() {
  const { can, session } = useAuth()
  const { company } = useCompany()
  const toast = useToast()
  const { run, busy } = useAction()
  const [inviting, setInviting] = useState(false)

  const members = useQuery({ queryKey: ['staff', 'members', company.id], queryFn: () => rpc<Member[]>('list_company_users') })
  const roles = useQuery({
    queryKey: ['staff', 'roles', company.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('roles').select('id, role_name, is_system_role, description').order('role_name')
      if (error) throw error
      return (data ?? []) as RoleRow[]
    },
  })

  const canChangeRole = can('users.edit') && can('company_settings.edit')
  const canDeactivate = can('users.deactivate')
  const me = session?.user.id

  async function changeRole(m: Member, roleId: string) {
    await run(async () => {
      const { error } = await supabase.from('company_users').update({ role_id: roleId }).eq('user_id', m.user_id).eq('company_id', company.id)
      if (error) throw error
    }, { success: 'Role updated', invalidate: ['staff'] })
  }
  async function toggleActive(m: Member) {
    await run(async () => {
      const { error } = await supabase.from('company_users').update({ is_active: !m.is_active }).eq('user_id', m.user_id).eq('company_id', company.id)
      if (error) throw error
    }, { success: m.is_active ? 'User deactivated' : 'User activated', invalidate: ['staff'] })
  }

  async function createTemplate(name: string) {
    const tpl = TEMPLATES[name]
    await run(async () => {
      const { data: perms, error: pe } = await supabase.from('permissions').select('id, permission_key').in('permission_key', tpl.keys)
      if (pe) throw pe
      const { data: role, error: re } = await supabase.from('roles').insert({ role_name: name, description: tpl.description, is_system_role: false }).select('id').single()
      if (re) throw re
      const { error: rpErr } = await supabase.from('role_permissions').insert((perms ?? []).map((p) => ({ role_id: role.id, permission_id: p.id })))
      if (rpErr) throw rpErr
    }, { success: `${name} role created`, invalidate: ['staff'] })
  }

  const assignable = (roles.data ?? []).filter((r) => !(r.is_system_role && r.role_name === 'Owner'))

  const columns: Column<Member>[] = [
    { key: 'e', header: 'User', sortValue: (m) => m.email, render: (m) => <span className="font-medium text-slate-800">{m.email}{m.user_id === me && <span className="ml-2 text-xs text-slate-400">(you)</span>}</span> },
    { key: 'r', header: 'Role', render: (m) => (canChangeRole && m.user_id !== me && m.role_name !== 'Owner'
      ? <select aria-label={`Role for ${m.email}`} value={m.role_id} disabled={busy} onChange={(e) => void changeRole(m, e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm">
          {assignable.map((r) => <option key={r.id} value={r.id}>{r.role_name}</option>)}</select>
      : <Badge tone="blue">{m.role_name}</Badge>) },
    { key: 's', header: 'Status', render: (m) => (m.is_active ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>) },
    { key: 'j', header: 'Joined', render: (m) => formatDate(m.joined_at) },
    { key: 'l', header: 'Last sign-in', render: (m) => (m.last_sign_in_at ? formatDate(m.last_sign_in_at) : 'Not yet') },
    { key: 'a', header: '', align: 'right', render: (m) => (canDeactivate && m.user_id !== me
      ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => void toggleActive(m)}>{m.is_active ? 'Deactivate' : 'Activate'}</Button> : null) },
  ]

  const missing = Object.keys(TEMPLATES).filter((n) => !(roles.data ?? []).some((r) => r.role_name === n))

  return (
    <div className="space-y-6">
      <PageHeader title="Staff" subtitle="People who can sign in to your company"
        actions={can('users.invite') ? <Button onClick={() => setInviting(true)}><UserPlus className="h-4 w-4" /> Invite staff</Button> : undefined} />
      <Card>
        <DataTable columns={columns} rows={members.data} rowKey={(m) => m.user_id} loading={members.isLoading} error={members.isError ? friendlyError(members.error) : null}
          onRetry={() => void members.refetch()} searchText={(m) => `${m.email} ${m.role_name}`} emptyTitle="No staff yet" />
      </Card>

      <Card title="Roles">
        {roles.isLoading ? <p className="text-sm text-slate-500">Loading...</p> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {(roles.data ?? []).map((r) => (
              <li key={r.id} className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-800">{r.role_name}</span>
                <span className="text-xs text-slate-500">{r.is_system_role ? 'System role' : r.description ?? 'Custom role'}</span>
              </li>
            ))}
          </ul>
        )}
        {canChangeRole && missing.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <p className="mb-2 text-xs text-slate-500">Add a standard role built from your existing permissions:</p>
            <div className="flex flex-wrap gap-2">
              {missing.map((n) => <Button key={n} variant="secondary" size="sm" disabled={busy} onClick={() => void createTemplate(n)}>Create {n} role</Button>)}
            </div>
          </div>
        )}
      </Card>

      {inviting && (
        <InviteModal roles={assignable} onClose={() => setInviting(false)}
          onSent={() => { toast.success('Invitation sent'); setInviting(false); void members.refetch() }} />
      )}
    </div>
  )
}

function InviteModal({ roles, onClose, onSent }: { roles: RoleRow[]; onClose: () => void; onSent: () => void }) {
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [roleId, setRoleId] = useState(roles.find((r) => r.role_name === 'Manager')?.id ?? roles[0]?.id ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  async function send() {
    const e: Record<string, string> = {}
    if (!isEmail(email)) e.email = 'Enter a valid e-mail address.'
    if (!roleId) e.role = 'Choose a role.'
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true)
    const { error } = await supabase.functions.invoke('invite-staff', { body: { email: email.trim().toLowerCase(), role_id: roleId } })
    setBusy(false)
    if (error) { toast.error(await functionError(error)); return }
    onSent()
  }

  return (
    <Modal open title="Invite staff" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void send()} loading={busy}>Send invitation</Button></>}>
      <div className="space-y-3">
        <TextField label="E-mail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} hint="They will receive a link to choose a password." />
        <SelectField label="Role" required value={roleId} onChange={(e) => setRoleId(e.target.value)} error={errors.role}>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.role_name}</option>)}</SelectField>
      </div>
    </Modal>
  )
}
