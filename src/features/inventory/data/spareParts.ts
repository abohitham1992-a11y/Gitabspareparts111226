import { supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';

type SparePart = Database['public']['Tables']['spare_parts']['Row'];
export const SPARE_PARTS_PAGE_SIZE = 25;

export type SparePartFilters = {
  search?: string;
  manufacturer?: string;
  criticality?: SparePart['criticality'];
  warehouse?: string;
};

export type SparePartSort = 'part_name_en' | 'sap_material_number' | 'part_number' | 'quantity' | 'criticality' | 'warehouse';

export type SparePartOrder = { column: SparePartSort; ascending: boolean };

export type SparePartInsert = Database['public']['Tables']['spare_parts']['Insert'];
export type SparePartUpdate = Database['public']['Tables']['spare_parts']['Update'];

export async function listSpareParts(filters: SparePartFilters = {}, page = 0, pageSize = 50, order: SparePartOrder = { column: 'part_name_en', ascending: true }): Promise<{ data: SparePart[]; count: number }> {
  const from = page * pageSize;
  const to = from + pageSize - 1;
  let query = supabase.from('spare_parts').select('*', { count: 'exact' }).order(order.column, { ascending: order.ascending }).range(from, to);

  if (filters.search?.trim()) {
    const value = filters.search.trim();
    query = query.or(`sap_material_number.ilike.%${value}%,part_number.ilike.%${value}%,part_name_en.ilike.%${value}%,machine_code.ilike.%${value}%,equipment_number.ilike.%${value}%`);
  }
  if (filters.manufacturer) query = query.eq('manufacturer', filters.manufacturer);
  if (filters.criticality) query = query.eq('criticality', filters.criticality);
  if (filters.warehouse) query = query.eq('warehouse', filters.warehouse);

  const { data, error, count } = await query;
  if (error) throw error;
  return { data: (data ?? []) as SparePart[], count: count ?? 0 };
}

export async function createSparePart(values: SparePartInsert): Promise<SparePart> {
  const { data, error } = await supabase.from('spare_parts').insert(values).select('*').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Part was not created');
  return data as SparePart;
}

export async function updateSparePart(id: string, values: SparePartUpdate): Promise<SparePart> {
  const { data, error } = await supabase.from('spare_parts').update(values).eq('id', id).select('*').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Part was not updated');
  return data as SparePart;
}

export async function getSparePart(id: string): Promise<SparePart | null> {
  const { data, error } = await supabase.from('spare_parts').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return (data ?? null) as SparePart | null;
}

export async function deleteSparePart(id: string): Promise<void> {
  const { error } = await supabase.from('spare_parts').delete().eq('id', id);
  if (error) throw error;
}
