import { supabase } from '@/lib/supabase';
import type { CatalogFilters, Part } from '@/features/catalog/types';

export const PAGE_SIZE = 8;

export async function fetchParts(filters: CatalogFilters, page: number): Promise<{ parts: Part[]; total: number }> {
  const from = page * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  let query = supabase.from('parts').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(from, to);

  if (filters.search.trim()) {
    const value = filters.search.trim();
    query = query.or(`part_number.ilike.%${value}%,name.ilike.%${value}%,category.ilike.%${value}%`);
  }
  if (filters.make) query = query.eq('make', filters.make);
  if (filters.model) query = query.eq('model', filters.model);
  if (filters.year) query = query.eq('year', Number(filters.year));
  if (filters.category) query = query.eq('category', filters.category);

  const { data, error, count } = await query;
  if (error) throw error;
  return { parts: (data ?? []) as Part[], total: count ?? 0 };
}

export async function fetchFilterOptions(): Promise<{ makes: string[]; models: string[]; years: string[]; categories: string[] }> {
  const { data, error } = await supabase.from('parts').select('make, model, year, category').order('name');
  if (error) throw error;

  const rows = data ?? [];
  return {
    makes: [...new Set(rows.map((row) => row.make))].sort(),
    models: [...new Set(rows.map((row) => row.model))].sort(),
    years: [...new Set(rows.map((row) => String(row.year)))].sort((a, b) => Number(b) - Number(a)),
    categories: [...new Set(rows.map((row) => row.category))].sort(),
  };
}
