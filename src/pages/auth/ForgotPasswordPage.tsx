import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { friendlyError } from '../../lib/errors'
import { TextField } from '../../components/ui/Fields'
import { Button } from '../../components/ui/Button'
import { AuthLayout } from './AuthLayout'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid e-mail address.')
    setBusy(true)
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
    setBusy(false)
    if (err) return setError(friendlyError(err))
    setSent(true)
  }

  return (
    <AuthLayout title="Reset your password" subtitle="We will e-mail you a link to choose a new password"
      footer={<Link to="/login" className="font-medium text-indigo-600 hover:underline">Back to sign in</Link>}>
      {sent ? (
        <p className="text-sm text-slate-600">If an account exists for <strong>{email.trim()}</strong>, a reset link is on its way. Check your inbox.</p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <TextField label="E-mail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <Button type="submit" loading={busy} className="w-full">Send reset link</Button>
        </form>
      )}
    </AuthLayout>
  )
}
