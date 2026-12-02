import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './routes/ProtectedRoute'
import { RequirePermission } from './routes/RequirePermission'
import { AdminRoute } from './routes/AdminRoute'
import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import DashboardPage from './pages/DashboardPage'
import ProductsPage from './pages/ProductsPage'
import CategoriesPage from './pages/CategoriesPage'
import SuppliersPage from './pages/SuppliersPage'
import CustomersPage from './pages/CustomersPage'
import StockEntryPage from './pages/StockEntryPage'
import StockDraftsPage from './pages/StockDraftsPage'
import StockHistoryPage from './pages/StockHistoryPage'
import ReconciliationPage from './pages/ReconciliationPage'
import ValuationPage from './pages/ValuationPage'
import ReorderAlertsPage from './pages/ReorderAlertsPage'
import InvoicesPage from './pages/InvoicesPage'
import InvoiceFormPage from './pages/InvoiceFormPage'
import InvoiceDetailPage from './pages/InvoiceDetailPage'
import ReportsPage from './pages/ReportsPage'
import SettingsPage from './pages/SettingsPage'
import StaffPage from './pages/StaffPage'
import SubscriptionPage from './pages/SubscriptionPage'
import AdminPage from './pages/AdminPage'
import NotFoundPage from './pages/NotFoundPage'

const guard = (anyOf: string[], el: ReactNode) => <RequirePermission anyOf={anyOf}>{el}</RequirePermission>

// To add a module: create its page, add a <Route> below inside the ProtectedRoute block,
// wrap it with guard(), and add its path to src/config/builtRoutes.ts.
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/admin" element={<AdminRoute><AdminPage /></AdminRoute>} />

      <Route element={<ProtectedRoute />}>
        <Route path="/" element={guard(['dashboard.view'], <DashboardPage />)} />
        <Route path="/products" element={guard(['products.view'], <ProductsPage />)} />
        <Route path="/categories" element={guard(['product_categories.view'], <CategoriesPage />)} />
        <Route path="/suppliers" element={guard(['suppliers.view'], <SuppliersPage />)} />
        <Route path="/customers" element={guard(['customers.view'], <CustomersPage />)} />
        <Route path="/stock-inward" element={guard(['stock_inward.view'], <StockEntryPage kind="inward" />)} />
        <Route path="/stock-outward" element={guard(['stock_outward.view'], <StockEntryPage kind="outward" />)} />
        <Route path="/stock-drafts" element={guard(['stock_inward.view', 'stock_outward.view'], <StockDraftsPage />)} />
        <Route path="/stock-history" element={guard(['stock_inward.view', 'stock_outward.view', 'reports.view'], <StockHistoryPage />)} />
        <Route path="/reconciliation" element={guard(['reconciliation.view'], <ReconciliationPage />)} />
        <Route path="/valuation" element={guard(['reports.view'], <ValuationPage />)} />
        <Route path="/reorder-alerts" element={guard(['dashboard.view', 'reports.view'], <ReorderAlertsPage />)} />
        <Route path="/invoices" element={guard(['invoices.view'], <InvoicesPage />)} />
        <Route path="/invoices/new" element={guard(['invoices.create'], <InvoiceFormPage />)} />
        <Route path="/invoices/:id" element={guard(['invoices.view'], <InvoiceDetailPage />)} />
        <Route path="/invoices/:id/edit" element={guard(['invoices.edit'], <InvoiceFormPage />)} />
        <Route path="/reports" element={guard(['reports.view'], <ReportsPage />)} />
        <Route path="/settings" element={guard(['company_settings.view'], <SettingsPage />)} />
        <Route path="/staff" element={guard(['users.view'], <StaffPage />)} />
        <Route path="/subscription" element={guard(['subscription.view'], <SubscriptionPage />)} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
