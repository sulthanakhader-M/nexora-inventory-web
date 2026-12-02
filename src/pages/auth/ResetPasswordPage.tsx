import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { friendlyError } from '../../lib/errors'
import { useAuth } from '../../context/AuthContext'
import { TextField } from '../../components/ui/Fields'
import { Button } from '../../components/ui/Button'
import { FullPageSpinner } from '../../components/ui/Feedback'
import { AuthLayout } from './AuthLayout'

/** Used for password recovery links AND for invited staff choosing their first password. */
export default function ResetPasswordPage() {
  const { session, loading, clearSetPassword } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (loading) return <FullPageSpinner />
  if (!session) {
    return (
      <AuthLayout title="Link expired" subtitle="This password link is invalid or has expired">
        <Link to="/forgot-password" className="text-sm font-medium text-indigo-600 hover:underline">Request a new link</Link>
      </AuthLayout>
    )
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 8) return setError('Use at least 8 characters.')
    if (password !== confirm) return setError('Passwords do not match.')
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (err) return setError(friendlyError(err))
    clearSetPassword()
    navigate('/', { replace: true })
  }

  return (
    <AuthLayout title="Choose a password" subtitle="You will use it to sign in from now on">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <TextField label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} hint="At least 8 characters." />
        <TextField label="Confirm password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Button type="submit" loading={busy} className="w-full">Save password</Button>
      </form>
    </AuthLayout>
  )
}
