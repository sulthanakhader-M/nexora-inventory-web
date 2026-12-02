import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { FullPageSpinner, ErrorState } from '../components/ui/Feedback'
import { Button } from '../components/ui/Button'
import { AppShell } from '../components/layout/AppShell'
import { friendlyError } from '../lib/errors'

/** Wraps all signed-in pages. Redirects to /login when there is no session. */
export function ProtectedRoute() {
  const { session, loading, ctx, ctxLoading, ctxError, refetchContext, mustSetPassword, signOut, isPlatformAdmin, adminLoading } = useAuth()
  const location = useLocation()

  if (loading || (session && (ctxLoading || adminLoading))) return <FullPageSpinner />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (mustSetPassword()) return <Navigate to="/reset-password" replace />

  if (ctxError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <ErrorState message={friendlyError(ctxError)} onRetry={refetchContext} />
          <div className="mt-2 text-center"><Button variant="ghost" size="sm" onClick={() => void signOut()}>Sign out</Button></div>
        </div>
      </div>
    )
  }

  if (!ctx && isPlatformAdmin) return <Navigate to="/admin" replace />

  if (!ctx) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-slate-900">No company found</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your account is not linked to an active company. Ask your company Owner to invite you, or contact support.
          </p>
          <Button className="mt-4" variant="secondary" onClick={() => void signOut()}>Sign out</Button>
        </div>
      </div>
    )
  }

  return <AppShell />
}
