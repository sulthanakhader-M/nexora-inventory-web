// Paths of modules that are built. The sidebar and links only show these.
export const BUILT_ROUTES = new Set<string>([
  '/', '/products', '/categories', '/suppliers', '/customers',
  '/stock-inward', '/stock-outward', '/stock-drafts', '/reconciliation', '/valuation', '/reorder-alerts', '/stock-history',
  '/invoices', '/reports', '/settings', '/staff', '/subscription',
])

export const isBuilt = (path: string) => BUILT_ROUTES.has(path)
