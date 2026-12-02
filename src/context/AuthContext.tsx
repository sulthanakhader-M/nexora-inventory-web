import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { rpc, supabase } from '../lib/supabase'
import type { MyContext } from '../types/domain'

const SET_PASSWORD_FLAG = 'nexora_set_password'

interface AuthState {
  session: Session | null
  /** True until the first session check finishes. */
  loading: boolean
  /** Company, role, permissions and subscription from rpc get_my_context(). null = user has no company. */
  ctx: MyContext | null | undefined
  ctxLoading: boolean
  ctxError: unknown
  refetchContext: () => void
  isPlatformAdmin: boolean
  adminLoading: boolean
  can: (permission: string) => boolean
  canAny: (permissions: string[]) => boolean
  mustSetPassword: () => boolean
  clearSetPassword: () => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    // Keep this callback synchronous: awaiting Supabase calls in here can deadlock the client.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id

  const ctxQuery = useQuery({
    queryKey: ['my-context', userId],
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: () => rpc<MyContext | null>('get_my_context'),
  })

  const adminQuery = useQuery({
    queryKey: ['is-platform-admin', userId],
    enabled: !!userId,
    staleTime: 5 * 60_000,
    queryFn: () => rpc<boolean>('is_platform_admin'),
  })

  const permissionSet = useMemo(() => new Set(ctxQuery.data?.permissions ?? []), [ctxQuery.data])
  const can = useCallback((p: string) => permissionSet.has(p), [permissionSet])
  const canAny = useCallback((ps: string[]) => ps.some((p) => permissionSet.has(p)), [permissionSet])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    sessionStorage.removeItem(SET_PASSWORD_FLAG)
    queryClient.clear()
  }, [queryClient])

  const value: AuthState = {
    session,
    loading,
    ctx: ctxQuery.data,
    ctxLoading: !!userId && ctxQuery.isLoading,
    ctxError: ctxQuery.error,
    refetchContext: () => { void ctxQuery.refetch() },
    isPlatformAdmin: adminQuery.data === true,
    adminLoading: !!userId && adminQuery.isLoading,
    can,
    canAny,
    mustSetPassword: () => sessionStorage.getItem(SET_PASSWORD_FLAG) === '1',
    clearSetPassword: () => sessionStorage.removeItem(SET_PASSWORD_FLAG),
    signOut,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const v = useContext(AuthContext)
  if (!v) throw new Error('useAuth must be used inside AuthProvider')
  return v
}

/** The signed-in user's company context. Only call inside protected routes. */
export function useCompany() {
  const { ctx } = useAuth()
  if (!ctx) throw new Error('useCompany used without a company context')
  return ctx
}
