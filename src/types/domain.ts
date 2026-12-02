// Hand-written from the SQL migrations (001-011). To switch to generated types later run:
//   supabase gen types typescript --project-id <ref> > src/types/database.ts
// These interfaces only describe what the app actually reads.

export interface CompanyInfo {
  id: string
  name: string
  gstin: string | null
  state: string | null
  state_code: string | null
  country: string
  currency_code: string
  timezone: string
  address: string | null
  phone: string | null
  email: string | null
}

export interface SubscriptionInfo {
  status: 'trial' | 'active' | 'expired' | 'suspended' | 'cancelled'
  effective_status: 'trial' | 'active' | 'expired' | 'suspended' | 'cancelled'
  expiry_date: string | null
  trial_end_date: string | null
  is_active: boolean
  days_remaining: number | null
}

/** Returned by rpc get_my_context(); null when the user has no company. */
export interface MyContext {
  company: CompanyInfo
  role: string | null
  permissions: string[]
  subscription: SubscriptionInfo | null
  reminder_days: number[]
}

/** rpc get_dashboard_summary() */
export interface DashboardSummary {
  product_count: number
  stock_value: number
  low_stock_count: number
  today_sales: number
  month_sales: number
  unpaid_count: number
  unpaid_amount: number
  draft_invoices: number
  pending_adjustments: number
}

/** rpc get_reorder_alerts() row */
export interface ReorderAlert {
  product_id: string
  product_name: string
  sku: string | null
  category_name: string | null
  unit_of_measurement: string | null
  current_quantity: number
  reorder_level: number
  shortfall: number
  alert_level: 'out_of_stock' | 'low_stock'
}

/** rpc get_stock_summary_report() row */
export interface StockSummaryRow {
  product_id: string
  product_name: string
  sku: string | null
  unit_of_measurement: string | null
  opening_qty: number
  received_qty: number
  issued_qty: number
  adjusted_qty: number
  closing_qty: number
}

/** stock_transactions row (columns the dashboard reads) */
export interface RecentMovement {
  id: string
  transaction_date: string
  product_id: string
  product_name: string
  quantity_in: number
  quantity_out: number
  rate: number | null
  reference_number: string | null
}
