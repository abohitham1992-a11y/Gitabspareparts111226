import { supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';

type PurchaseOrder = Database['public']['Tables']['purchase_orders']['Row'];

export const PURCHASE_STATUSES = ['waiting_rfq', 'quotation_received', 'approved', 'ordered', 'shipped', 'received'] as const;

export type PurchaseStatus = PurchaseOrder['status'];
export type PurchaseOrderInsert = Database['public']['Tables']['purchase_orders']['Insert'];
export type PurchaseOrderUpdate = Database['public']['Tables']['purchase_orders']['Update'];

export type PurchaseOrderFilters = {
  search?: string;
  status?: PurchaseStatus;
  vendor?: string;
};

export type PurchaseOrderOrder = { column: 'indent_number' | 'sp_number' | 'material_number' | 'vendor' | 'quantity' | 'request_date' | 'expected_arrival_date' | 'status'; ascending: boolean };

export async function listPurchaseOrders(filters: PurchaseOrderFilters = {}, page = 0, pageSize = 50, order: PurchaseOrderOrder = { column: 'request_date', ascending: false }): Promise<{ data: PurchaseOrder[]; count: number }> {
  const from = page * pageSize;
  const to = from + pageSize - 1;
  let query = supabase.from('purchase_orders').select('*', { count: 'exact' }).order(order.column, { ascending: order.ascending }).range(from, to);

  if (filters.search?.trim()) {
    const value = filters.search.trim();
    query = query.or(`indent_number.ilike.%${value}%,sp_number.ilike.%${value}%,material_number.ilike.%${value}%,vendor.ilike.%${value}%`);
  }
  if (filters.status) query = query.eq('status', filters.status);
  if (filters.vendor) query = query.eq('vendor', filters.vendor);

  const { data, error, count } = await query;
  if (error) throw error;
  return { data: (data ?? []) as PurchaseOrder[], count: count ?? 0 };
}

export async function listVendors(): Promise<string[]> {
  const { data, error } = await supabase.from('purchase_orders').select('vendor').order('vendor', { ascending: true });
  if (error) throw error;
  return Array.from(new Set((data ?? []).map((row) => row.vendor).filter((vendor): vendor is string => Boolean(vendor))));
}

export async function createPurchaseOrder(values: PurchaseOrderInsert): Promise<PurchaseOrder> {
  const { data, error } = await supabase.from('purchase_orders').insert(values).select('*').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Purchase order was not created');
  return data as PurchaseOrder;
}

export async function updatePurchaseOrder(id: string, values: PurchaseOrderUpdate): Promise<PurchaseOrder> {
  const { data, error } = await supabase.from('purchase_orders').update(values).eq('id', id).select('*').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Purchase order was not updated');
  return data as PurchaseOrder;
}

export async function updatePurchaseOrderStatus(id: string, status: PurchaseStatus): Promise<PurchaseOrder> {
  return updatePurchaseOrder(id, { status });
}

export async function deletePurchaseOrder(id: string): Promise<void> {
  const { error } = await supabase.from('purchase_orders').delete().eq('id', id);
  if (error) throw error;
}
