import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { FullPageSpinner } from '../components/ui/Feedback'

/** Platform-admin pages. The database checks is_platform_admin() on every admin function as well. */
export function AdminRoute({ children }: { children: ReactNode }) {
  const { session, loading, isPlatformAdmin, adminLoading } = useAuth()
  if (loading || adminLoading) return <FullPageSpinner />
  if (!session) return <Navigate to="/login" replace />
  if (!isPlatformAdmin) return <Navigate to="/" replace />
  return <>{children}</>
}
