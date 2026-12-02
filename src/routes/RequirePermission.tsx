import type { ReactNode } from 'react'
import { ShieldAlert } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

/** Renders children only when the user has ANY of the listed permissions. The database still enforces this too. */
export function RequirePermission({ anyOf, children }: { anyOf: string[]; children: ReactNode }) {
  const { canAny } = useAuth()
  if (!canAny(anyOf)) {
    return (
      <div className="flex flex-col items-center gap-2 py-20 text-center">
        <ShieldAlert className="h-10 w-10 text-slate-300" />
        <h1 className="text-lg font-semibold text-slate-800">Access denied</h1>
        <p className="max-w-sm text-sm text-slate-500">Your role does not include permission to open this page. Ask your company Owner if you need access.</p>
      </div>
    )
  }
  return <>{children}</>
}
