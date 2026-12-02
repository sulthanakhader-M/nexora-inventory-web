import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { friendlyError } from '../../lib/errors'
import { useAuth } from '../../context/AuthContext'
import { TextField, SelectField } from '../../components/ui/Fields'
import { Button } from '../../components/ui/Button'
import { INDIA_STATES, GSTIN_REGEX } from '../../lib/indiaStates'
import { AuthLayout } from './AuthLayout'

export default function RegisterPage() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()

  const [companyName, setCompanyName] = useState('')
  const [gstin, setGstin] = useState('')
  const [stateCode, setStateCode] = useState('33')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)

  if (!loading && session) return <Navigate to="/" replace />

  function validate(): Record<string, string> {
    const e: Record<string, string> = {}
    if (!companyName.trim()) e.companyName = 'Company name is required.'
    const g = gstin.trim().toUpperCase()
    if (g) {
      if (!GSTIN_REGEX.test(g)) e.gstin = 'Enter a valid 15-character GSTIN.'
      else if (g.slice(0, 2) !== stateCode) e.gstin = 'The first two digits of the GSTIN must match the selected state code.'
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) e.email = 'Enter a valid e-mail address.'
    if (password.length < 8) e.password = 'Use at least 8 characters.'
    if (confirm !== password) e.confirm = 'Passwords do not match.'
    return e
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault()
    setFormError(null)
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    const state = INDIA_STATES.find((s) => s.code === stateCode)
    setBusy(true)
    // The database trigger creates the company, Owner role, settings and trial in the same transaction.
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: { company_name: companyName.trim(), gstin: gstin.trim().toUpperCase(), state: state?.name ?? '', state_code: stateCode },
      },
    })
    setBusy(false)
    if (error) return setFormError(friendlyError(error))
    if (data.session) navigate('/', { replace: true })
    else setCheckEmail(true)
  }

  if (checkEmail) {
    return (
      <AuthLayout title="Check your e-mail">
        <p className="text-sm text-slate-600">We sent a confirmation link to <strong>{email.trim()}</strong>. Open it to activate your account, then sign in.</p>
        <Link to="/login" className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:underline">Back to sign in</Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Create your company account" subtitle="You will be the Owner of this company"
      footer={<>Already registered? <Link to="/login" className="font-medium text-indigo-600 hover:underline">Sign in</Link></>}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <TextField label="Company name" required value={companyName} onChange={(e) => setCompanyName(e.target.value)} error={errors.companyName} />
        <SelectField label="State" required value={stateCode} onChange={(e) => setStateCode(e.target.value)} hint="Decides CGST/SGST or IGST on your invoices.">
          {INDIA_STATES.map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}
        </SelectField>
        <TextField label="GSTIN (optional)" value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} maxLength={15} error={errors.gstin} />
        <TextField label="E-mail" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <TextField label="Password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint="At least 8 characters." />
        <TextField label="Confirm password" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} />
        {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
        <Button type="submit" loading={busy} className="w-full">Create account</Button>
      </form>
    </AuthLayout>
  )
}
