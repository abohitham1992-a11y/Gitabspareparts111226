import { supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';

type ActivityRow = Database['public']['Tables']['activity_log']['Row'];

export type ActivityEntry = ActivityRow;
export type ActivityAction = ActivityRow['action'];

export async function listActivity(page = 0, pageSize = 50): Promise<{ data: ActivityEntry[]; count: number }> {
  const from = page * pageSize;
  const to = from + pageSize - 1;
  const { data, error, count } = await supabase
    .from('activity_log')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);
  if (error) throw error;
  return { data: (data ?? []) as ActivityEntry[], count: count ?? 0 };
}

export async function countUnreadSince(lastSeenIso: string | null): Promise<number> {
  let query = supabase.from('activity_log').select('id', { count: 'exact', head: true });
  if (lastSeenIso) query = query.gt('created_at', lastSeenIso);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}
