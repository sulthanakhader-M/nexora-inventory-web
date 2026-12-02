import {
  LayoutDashboard, Package, Tags, Truck, Users, ArrowDownToLine, ArrowUpFromLine, FilePenLine,
  ClipboardCheck, Scale, BellRing, History, ReceiptText, BarChart3, Settings, UserCog, CreditCard,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
  /** Visible when the user has ANY of these permissions. */
  anyOf: string[]
}
export interface NavGroup { title: string; items: NavItem[] }

export const NAV: NavGroup[] = [
  { title: 'Overview', items: [
    { label: 'Dashboard', path: '/', icon: LayoutDashboard, anyOf: ['dashboard.view'] },
  ]},
  { title: 'Inventory', items: [
    { label: 'Products', path: '/products', icon: Package, anyOf: ['products.view'] },
    { label: 'Categories', path: '/categories', icon: Tags, anyOf: ['product_categories.view'] },
    { label: 'Suppliers', path: '/suppliers', icon: Truck, anyOf: ['suppliers.view'] },
    { label: 'Customers', path: '/customers', icon: Users, anyOf: ['customers.view'] },
  ]},
  { title: 'Stock', items: [
    { label: 'Stock Inward', path: '/stock-inward', icon: ArrowDownToLine, anyOf: ['stock_inward.view'] },
    { label: 'Stock Outward', path: '/stock-outward', icon: ArrowUpFromLine, anyOf: ['stock_outward.view'] },
    { label: 'Draft Entries', path: '/stock-drafts', icon: FilePenLine, anyOf: ['stock_inward.view', 'stock_outward.view'] },
    { label: 'Reconciliation', path: '/reconciliation', icon: ClipboardCheck, anyOf: ['reconciliation.view'] },
    { label: 'Valuation', path: '/valuation', icon: Scale, anyOf: ['reports.view'] },
    { label: 'Reorder Alerts', path: '/reorder-alerts', icon: BellRing, anyOf: ['dashboard.view', 'reports.view'] },
    { label: 'Transaction History', path: '/stock-history', icon: History, anyOf: ['stock_inward.view', 'stock_outward.view', 'reports.view'] },
  ]},
  { title: 'Billing', items: [
    { label: 'Invoices', path: '/invoices', icon: ReceiptText, anyOf: ['invoices.view'] },
  ]},
  { title: 'Insights', items: [
    { label: 'Reports', path: '/reports', icon: BarChart3, anyOf: ['reports.view'] },
  ]},
  { title: 'Administration', items: [
    { label: 'Company Settings', path: '/settings', icon: Settings, anyOf: ['company_settings.view'] },
    { label: 'Staff', path: '/staff', icon: UserCog, anyOf: ['users.view'] },
    { label: 'Subscription', path: '/subscription', icon: CreditCard, anyOf: ['subscription.view'] },
  ]},
]
