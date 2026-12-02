import type { ReactNode } from 'react'
import { AlertCircle } from 'lucide-react'

export function StatCard({ label, value, hint, icon, loading, error, tone = 'default' }: {
  label: string; value?: string; hint?: string; icon: ReactNode; loading?: boolean; error?: boolean; tone?: 'default' | 'warn'
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tone === 'warn' ? 'bg-amber-50 text-amber-600' : 'bg-indigo-50 text-indigo-600'}`}>{icon}</span>
      </div>
      {loading ? <div className="mt-3 h-7 w-24 animate-pulse rounded bg-slate-100" />
        : error ? <p className="mt-2 flex items-center gap-1 text-sm text-red-600"><AlertCircle className="h-4 w-4" /> Could not load</p>
        : <p className="mt-2 text-2xl font-semibold text-slate-900">{value ?? '-'}</p>}
      {hint && !loading && !error && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  )
}
