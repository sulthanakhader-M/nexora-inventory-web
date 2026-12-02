# Nexora Inventory - Web App

React + Vite + TypeScript + Tailwind + Supabase. Installable PWA. Deploy target: Cloudflare Pages.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
   (anon key only - never the service-role key).
3. `npm run dev`  -> http://localhost:5173
4. `npm run typecheck` and `npm run build` must finish with no errors before deploying.

## Supabase Auth settings (Authentication > URL Configuration)
- Site URL: your app address (http://localhost:5173 while developing).
- Redirect URLs: add `<app address>/reset-password` and `<app address>`.

## Cloudflare Pages
Build command `npm run build`, output directory `dist`, env vars `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
`public/_redirects` already makes page refreshes work.

## Adding a module
1. Create the page under `src/pages/` and API calls under `src/features/<module>/`.
2. Add a `<Route>` in `src/App.tsx` inside the `ProtectedRoute` block, wrapped in `<RequirePermission>`.
3. Add its path to `src/config/builtRoutes.ts` so the sidebar shows it.

## Rules
- One Supabase client: `src/lib/supabase.ts`. Never bypass RLS.
- Money, GST and stock maths stay in the database functions.

## Modules included
Dashboard, Products, Categories, Suppliers, Customers, Stock Inward/Outward, Draft Entries, Stock Reconciliation,
Valuation, Reorder Alerts, Transaction History (with reversal), Invoices (draft, finalize, cancel, print/PDF, payment status),
Reports (CSV export), Company Settings, Staff (invite, roles, deactivate), Subscription (renewal request, history),
Platform Admin at /admin (approve payments, companies, plans).

## Needs backend work first (not built)
- Company logo and product image upload: no storage bucket/policies exist in the migrations.
- Time zone editing: the database does not allow companies to change their own time zone.
- Staff invites need the `invite-staff` Edge Function deployed (see supabase/functions/invite-staff).

## Before going live
Run `npm run typecheck` and `npm run build`, then test every screen with an Owner, a Manager and a Viewer account.
