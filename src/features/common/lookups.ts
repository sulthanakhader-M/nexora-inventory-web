import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useCompany } from '../../context/AuthContext'

/** Reads every row of a table, paging through the 1000-row API limit. RLS still applies. */
export async function fetchAll<T>(table: string, columns: string, orderBy: string, filter?: (q: any) => any): Promise<T[]> {
  const size = 1000
  let from = 0
  const out: T[] = []
  for (;;) {
    let q: any = supabase.from(table).select(columns).order(orderBy, { ascending: true }).range(from, from + size - 1)
    if (filter) q = filter(q)
    const { data, error } = await q
    if (error) throw error
    const rows = (data ?? []) as T[]
    out.push(...rows)
    if (rows.length < size) break
    from += size
  }
  return out
}

export interface ProductLite {
  id: string; name: string; sku: string | null; unit_of_measurement: string | null
  hsn_code: string | null; gst_rate: number; purchase_price: number | null; selling_price: number | null
  reorder_level: number | null; is_active: boolean; category_id: string | null; description: string | null
}
export interface PartyLite { id: string; name: string; state_code?: string | null; gstin?: string | null }
export interface CategoryLite { id: string; name: string }

const COLS = 'id, name, sku, unit_of_measurement, hsn_code, gst_rate, purchase_price, selling_price, reorder_level, is_active, category_id, description'

export function useProducts() {
  const { company } = useCompany()
  return useQuery({ queryKey: ['products', 'list', company.id], queryFn: () => fetchAll<ProductLite>('products', COLS, 'name') })
}
export function useCategories() {
  const { company } = useCompany()
  return useQuery({ queryKey: ['categories', company.id], queryFn: () => fetchAll<CategoryLite>('product_categories', 'id, name', 'name') })
}
export function useSuppliers() {
  const { company } = useCompany()
  return useQuery({ queryKey: ['suppliers', company.id], queryFn: () => fetchAll<PartyLite>('suppliers', 'id, name, gstin', 'name') })
}
export function useCustomers() {
  const { company } = useCompany()
  return useQuery({ queryKey: ['customers', company.id], queryFn: () => fetchAll<PartyLite>('customers', 'id, name, state_code, gstin', 'name') })
}

export const nameMap = (rows: { id: string; name: string }[] | undefined) => new Map((rows ?? []).map((r) => [r.id, r.name]))
