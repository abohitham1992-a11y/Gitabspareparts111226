import { supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';

type AppUser = Database['public']['Tables']['users']['Row'];
export type AppRole = AppUser['role'];

export const MANAGEABLE_ROLES = ['admin', 'supervisor', 'viewer'] as const;

export async function listUsers(): Promise<AppUser[]> {
  const { data, error } = await supabase.from('users').select('*').order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as AppUser[];
}

export async function updateUserRole(id: string, role: AppRole): Promise<void> {
  const { error } = await supabase.from('users').update({ role }).eq('id', id);
  if (error) throw error;
}

export async function updateUserActive(id: string, isActive: boolean): Promise<void> {
  const { error } = await supabase.from('users').update({ is_active: isActive }).eq('id', id);
  if (error) throw error;
}
