/** Turn any thrown value (Supabase error, Error, string) into a message safe to show. */
export function friendlyError(e: unknown): string {
  const msg =
    typeof e === 'string' ? e : ((e as { message?: string } | null)?.message ?? 'Something went wrong. Please try again.')
  if (/permission denied for (table|function|view)/i.test(msg)) return 'You do not have access to this data.'
  if (/jwt expired/i.test(msg)) return 'Your session expired. Please sign in again.'
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return 'Network problem. Check your connection and try again.'
  if (/invalid login credentials/i.test(msg)) return 'Incorrect e-mail or password.'
  if (/user already registered/i.test(msg)) return 'An account with this e-mail already exists.'
  if (/violates foreign key constraint/i.test(msg)) return 'This record is in use elsewhere and cannot be deleted. Deactivate it instead if possible.'
  if (/duplicate key value violates unique constraint/i.test(msg)) return 'A record with the same value already exists.'
  if (/row-level security/i.test(msg)) return 'You do not have permission to do this, or your subscription is in read-only mode.'
  return msg
}
