import { supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';

type SparePart = Database['public']['Tables']['spare_parts']['Row'];
type Criticality = SparePart['criticality'];

export const SMART_SEARCH_PAGE_SIZE = 20;

export type SmartSearchFilters = {
  search: string;
  criticality: Criticality | '';
  warehouse: string;
  manufacturer: string;
  lowStockOnly: boolean;
};

export type SmartSearchResult = Pick<
  SparePart,
  'id' | 'sap_material_number' | 'part_number' | 'part_name_en' | 'description_ar' | 'manufacturer' | 'machine_code' | 'equipment_number' | 'quantity' | 'minimum_stock' | 'criticality' | 'warehouse' | 'rack' | 'shelf' | 'bin_location' | 'unit_price_usd' | 'unit_price_yer'
>;

export const emptySmartSearchFilters: SmartSearchFilters = {
  search: '',
  criticality: '',
  warehouse: '',
  manufacturer: '',
  lowStockOnly: false,
};

export async function smartSearch(
  filters: SmartSearchFilters,
  page = 0,
  pageSize = SMART_SEARCH_PAGE_SIZE,
): Promise<{ data: SmartSearchResult[]; count: number }> {
  const from = page * pageSize;
  const to = from + pageSize - 1;
  let query = supabase
    .from('spare_parts')
    .select('id, sap_material_number, part_number, part_name_en, description_ar, manufacturer, machine_code, equipment_number, quantity, minimum_stock, criticality, warehouse, rack, shelf, bin_location, unit_price_usd, unit_price_yer', { count: 'exact' })
    .order('part_name_en', { ascending: true })
    .range(from, to);

  const value = filters.search.trim();
  if (value) {
    query = query.or(
      `part_name_en.ilike.%${value}%,description_ar.ilike.%${value}%,sap_material_number.ilike.%${value}%,part_number.ilike.%${value}%,machine_code.ilike.%${value}%,equipment_number.ilike.%${value}%`,
    );
  }
  if (filters.criticality) query = query.eq('criticality', filters.criticality);
  if (filters.warehouse.trim()) query = query.ilike('warehouse', `%${filters.warehouse.trim()}%`);
  if (filters.manufacturer.trim()) query = query.ilike('manufacturer', `%${filters.manufacturer.trim()}%`);
  if (filters.lowStockOnly) query = query.lte('quantity', 'minimum_stock');

  const { data, error, count } = await query;
  if (error) throw error;
  return { data: (data ?? []) as SmartSearchResult[], count: count ?? 0 };
}
