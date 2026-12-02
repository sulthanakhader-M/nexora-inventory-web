import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '../components/ui/Toast'
import { friendlyError } from '../lib/errors'

interface Options {
  success?: string
  /** Query-key prefixes to refresh after success, e.g. ['stock'], ['dashboard']. */
  invalidate?: string[]
}

/** Runs an async action with a busy flag, error toast, success toast and cache refresh. Returns undefined on failure. */
export function useAction() {
  const toast = useToast()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)

  const run = useCallback(async <T,>(fn: () => Promise<T>, opts: Options = {}): Promise<T | undefined> => {
    setBusy(true)
    try {
      const result = await fn()
      if (opts.success) toast.success(opts.success)
      for (const key of opts.invalidate ?? []) await qc.invalidateQueries({ queryKey: [key] })
      return result
    } catch (e) {
      toast.error(friendlyError(e))
      return undefined
    } finally {
      setBusy(false)
    }
  }, [toast, qc])

  return { run, busy }
}
