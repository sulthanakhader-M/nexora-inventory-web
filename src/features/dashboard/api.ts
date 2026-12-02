import { rpc, supabase } from '../../lib/supabase'
import { toNumber } from '../../lib/format'
import type { DashboardSummary, RecentMovement, ReorderAlert, StockSummaryRow } from '../../types/domain'

/** rpc get_dashboard_summary() - needs dashboard.view */
export async function getDashboardSummary(): Promise<DashboardSummary> {
  const r = await rpc<Record<string, unknown>>('get_dashboard_summary')
  return {
    product_count: toNumber(r.product_count),
    stock_value: toNumber(r.stock_value),
    low_stock_count: toNumber(r.low_stock_count),
    today_sales: toNumber(r.today_sales),
    month_sales: toNumber(r.month_sales),
    unpaid_count: toNumber(r.unpaid_count),
    unpaid_amount: toNumber(r.unpaid_amount),
    draft_invoices: toNumber(r.draft_invoices),
    pending_adjustments: toNumber(r.pending_adjustments),
  }
}

/** Sum of stock_balances.current_quantity (all products). RLS: needs products.view. Pages through 1000-row limit. */
export async function getTotalStockQuantity(): Promise<number> {
  const size = 1000
  let from = 0
  let total = 0
  for (;;) {
    const { data, error } = await supabase.from('stock_balances').select('current_quantity').range(from, from + size - 1)
    if (error) throw error
    const rows = data ?? []
    total += rows.reduce((s, r) => s + toNumber(r.current_quantity), 0)
    if (rows.length < size) break
    from += size
  }
  return total
}

/** Latest POSTED inward or outward rows. RLS on stock_transactions applies. */
export async function getRecentMovements(type: 'inward' | 'outward', limit = 6): Promise<RecentMovement[]> {
  const { data, error } = await supabase
    .from('stock_transactions')
    .select('id, transaction_date, product_id, quantity_in, quantity_out, rate, reference_number')
    .eq('status', 'posted')
    .eq('transaction_type', type)
    .order('transaction_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  const rows = data ?? []
  if (rows.length === 0) return []

  const ids = [...new Set(rows.map((r) => r.product_id as string))]
  const { data: products, error: pErr } = await supabase.from('products').select('id, name').in('id', ids)
  if (pErr) throw pErr
  const names = new Map((products ?? []).map((p) => [p.id as string, p.name as string]))

  return rows.map((r) => ({
    id: r.id as string,
    transaction_date: r.transaction_date as string,
    product_id: r.product_id as string,
    product_name: names.get(r.product_id as string) ?? 'Unknown product',
    quantity_in: toNumber(r.quantity_in),
    quantity_out: toNumber(r.quantity_out),
    rate: r.rate === null ? null : toNumber(r.rate),
    reference_number: (r.reference_number as string | null) ?? null,
  }))
}

/** rpc get_stock_summary_report(p_from, p_to) - needs reports.view */
export async function getStockSummary(from: string, to: string): Promise<StockSummaryRow[]> {
  const rows = await rpc<Record<string, unknown>[]>('get_stock_summary_report', { p_from: from, p_to: to })
  return (rows ?? []).map((r) => ({
    product_id: r.product_id as string,
    product_name: r.product_name as string,
    sku: (r.sku as string | null) ?? null,
    unit_of_measurement: (r.unit_of_measurement as string | null) ?? null,
    opening_qty: toNumber(r.opening_qty),
    received_qty: toNumber(r.received_qty),
    issued_qty: toNumber(r.issued_qty),
    adjusted_qty: toNumber(r.adjusted_qty),
    closing_qty: toNumber(r.closing_qty),
  }))
}

/** rpc get_reorder_alerts() - needs dashboard.view or reports.view */
export async function getReorderAlerts(): Promise<ReorderAlert[]> {
  const rows = await rpc<Record<string, unknown>[]>('get_reorder_alerts')
  return (rows ?? []).map((r) => ({
    product_id: r.product_id as string,
    product_name: r.product_name as string,
    sku: (r.sku as string | null) ?? null,
    category_name: (r.category_name as string | null) ?? null,
    unit_of_measurement: (r.unit_of_measurement as string | null) ?? null,
    current_quantity: toNumber(r.current_quantity),
    reorder_level: toNumber(r.reorder_level),
    shortfall: toNumber(r.shortfall),
    alert_level: r.alert_level as ReorderAlert['alert_level'],
  }))
}
