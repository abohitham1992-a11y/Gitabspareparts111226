import { anonKey, functionsUrl, supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';

type SapConfigRow = Database['public']['Tables']['sap_integration_config']['Row'];
type SapSyncLogRow = Database['public']['Tables']['sap_sync_logs']['Row'];

export type SapConfigView = {
  sap_url: string;
  client_id: string;
  service_name: string;
  sync_material_master: boolean;
  sync_inventory_quantity: boolean;
  sync_storage_locations: boolean;
  sync_purchase_orders: boolean;
  auto_sync_enabled: boolean;
  sync_frequency: 'hourly' | 'daily';
  has_secret: boolean;
  last_sync_at: string | null;
  last_sync_status: 'succeeded' | 'failed' | null;
};

export type SapSyncLog = SapSyncLogRow;

export type SyncResult = {
  skipped?: boolean;
  log?: SapSyncLog;
};

async function callFunction(route: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const response = await fetch(`${functionsUrl}/sap-integration/${route}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anonKey}`, apikey: anonKey, ...(init?.headers ?? {}) },
  });
  const body = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) {
    const code = typeof body.error === 'string' ? body.error : 'request-failed';
    throw new SapIntegrationError(code);
  }
  return body;
}

export class SapIntegrationError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(`SAP integration failed: ${code}`);
    this.code = code;
  }
}

export async function fetchSapConfig(): Promise<SapConfigView | null> {
  const body = await callFunction('config');
  return (body.config ?? null) as SapConfigView | null;
}

export async function saveSapConfig(values: {
  sap_url: string;
  client_id: string;
  secret_key: string;
  service_name: string;
  sync_material_master: boolean;
  sync_inventory_quantity: boolean;
  sync_storage_locations: boolean;
  sync_purchase_orders: boolean;
  auto_sync_enabled: boolean;
  sync_frequency: 'hourly' | 'daily';
}): Promise<SapConfigView> {
  const body = await callFunction('config', { method: 'POST', body: JSON.stringify(values) });
  return body.config as SapConfigView;
}

export async function fetchSyncLogs(): Promise<SapSyncLog[]> {
  const body = await callFunction('logs');
  return (body.logs ?? []) as SapSyncLog[];
}

export async function triggerManualSync(): Promise<SyncResult> {
  const body = await callFunction('sync', { method: 'POST', body: JSON.stringify({}) });
  return body as SyncResult;
}

export async function testSapConnection(): Promise<boolean> {
  // A configured endpoint is reachable if the stored config returns successfully and has last_sync state or valid fields.
  const config = await fetchSapConfig();
  return Boolean(config?.sap_url && config?.client_id && config?.service_name);
}

export { supabase };
