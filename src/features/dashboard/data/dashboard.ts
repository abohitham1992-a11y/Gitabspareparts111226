import { supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';

type InventorySummary = Database['public']['Views']['v_inventory_summary']['Row'];
type StockByCriticality = Database['public']['Views']['v_stock_by_criticality']['Row'];
type ValueByManufacturer = Database['public']['Views']['v_inventory_value_by_manufacturer']['Row'];
type MonthlyConsumption = Database['public']['Views']['v_monthly_consumption']['Row'];
type SparePart = Database['public']['Tables']['spare_parts']['Row'];

export type DashboardSummary = InventorySummary;
export type DashboardCriticalitySlice = StockByCriticality;
export type DashboardValueSlice = ValueByManufacturer;
export type DashboardConsumptionPoint = MonthlyConsumption;
export type TopConsumedPart = Pick<SparePart, 'id' | 'part_name_en' | 'manufacturer' | 'three_year_average_consumption' | 'quantity' | 'criticality'>;

export const TOP_CONSUMED_LIMIT = 5;

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const { data, error } = await supabase.from('v_inventory_summary').select('*').maybeSingle();
  if (error) throw error;
  return (data ?? { total_parts: 0, low_stock_parts: 0, critical_parts: 0, inventory_value_usd: 0, new_parts_30d: 0 }) as DashboardSummary;
}

export async function fetchStockByCriticality(): Promise<DashboardCriticalitySlice[]> {
  const { data, error } = await supabase.from('v_stock_by_criticality').select('*');
  if (error) throw error;
  return (data ?? []) as DashboardCriticalitySlice[];
}

export async function fetchValueByManufacturer(limit = 6): Promise<DashboardValueSlice[]> {
  const { data, error } = await supabase
    .from('v_inventory_value_by_manufacturer')
    .select('*')
    .order('inventory_value_usd', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as DashboardValueSlice[];
}

export async function fetchMonthlyConsumption(months = 12): Promise<DashboardConsumptionPoint[]> {
  const { data, error } = await supabase
    .from('v_monthly_consumption')
    .select('*')
    .order('month', { ascending: true })
    .limit(months);
  if (error) throw error;
  return (data ?? []) as DashboardConsumptionPoint[];
}

export async function fetchTopConsumedParts(limit = TOP_CONSUMED_LIMIT): Promise<TopConsumedPart[]> {
  const { data, error } = await supabase
    .from('spare_parts')
    .select('id, part_name_en, manufacturer, three_year_average_consumption, quantity, criticality')
    .order('three_year_average_consumption', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as TopConsumedPart[];
}
