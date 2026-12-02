import { Link } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { useCompany } from '../../context/AuthContext'
import { isBuilt } from '../../config/builtRoutes'

export function SubscriptionBanner() {
  const { subscription, reminder_days, role } = useCompany()
  if (!subscription) return null

  const s = subscription.effective_status
  let tone: 'red' | 'amber' | null = null
  let text = ''

  if (s === 'expired') {
    tone = 'red'
    text = 'Your Nexora Inventory subscription has expired. Your business data is safe. Renew to restore full access.'
  } else if (s === 'suspended') {
    tone = 'red'
    text = 'Your account is suspended. You can view your data but cannot make changes. Please contact support.'
  } else if (s === 'cancelled') {
    tone = 'red'
    text = 'Your subscription is cancelled. You can view your data but cannot make changes.'
  } else if (subscription.days_remaining !== null && reminder_days.includes(subscription.days_remaining)) {
    tone = 'amber'
    const d = subscription.days_remaining
    const what = s === 'trial' ? 'free trial' : 'subscription'
    text = `Your ${what} ends in ${d} day${d === 1 ? '' : 's'}.`
  }
  if (!tone) return null

  const canRenew = (s === 'expired' || tone === 'amber') && isBuilt('/subscription')
  return (
    <div className={`no-print flex flex-wrap items-center gap-3 px-4 py-2 text-sm ${tone === 'red' ? 'bg-red-600 text-white' : 'bg-amber-100 text-amber-900'}`}>
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <span className="flex-1">{text}{role !== 'Owner' && s !== 'suspended' && tone === 'red' ? ' Ask your Owner to renew.' : ''}</span>
      {canRenew && <Link to="/subscription" className="rounded bg-white/90 px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-white">Renew</Link>}
    </div>
  )
}
