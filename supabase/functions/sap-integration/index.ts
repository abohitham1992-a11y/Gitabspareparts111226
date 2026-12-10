import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

type SyncTrigger = 'manual' | 'scheduled';
type SyncFrequency = 'hourly' | 'daily';
type SyncScope = {
  material_master: boolean;
  inventory_quantity: boolean;
  storage_locations: boolean;
  purchase_orders: boolean;
};

type SapConfig = {
  id: string;
  sap_url: string;
  client_id: string;
  secret_key: string;
  service_name: string;
  sync_material_master: boolean;
  sync_inventory_quantity: boolean;
  sync_storage_locations: boolean;
  sync_purchase_orders: boolean;
  auto_sync_enabled: boolean;
  sync_frequency: SyncFrequency;
  function_url: string | null;
  last_sync_at: string | null;
  last_sync_status: 'succeeded' | 'failed' | null;
};

type SyncLog = {
  id: string;
  trigger: SyncTrigger;
  status: 'running' | 'succeeded' | 'failed';
  scope: SyncScope;
  started_at: string;
  completed_at: string | null;
  records_received: number;
  records_created: number;
  records_updated: number;
  message: string | null;
  error_message: string | null;
};

type SapRecord = Record<string, unknown>;

const admin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
);

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function publicConfig(config: SapConfig | null) {
  if (!config) return null;
  return {
    sap_url: config.sap_url,
    client_id: config.client_id,
    service_name: config.service_name,
    sync_material_master: config.sync_material_master,
    sync_inventory_quantity: config.sync_inventory_quantity,
    sync_storage_locations: config.sync_storage_locations,
    sync_purchase_orders: config.sync_purchase_orders,
    auto_sync_enabled: config.auto_sync_enabled,
    sync_frequency: config.sync_frequency,
    has_secret: Boolean(config.secret_key),
    last_sync_at: config.last_sync_at,
    last_sync_status: config.last_sync_status,
  };
}

function validateSapUrl(value: string): string {
  const url = new URL(value.trim());
  const hostname = url.hostname.toLowerCase();
  if (url.protocol !== 'https:') throw new Error('invalid-sap-url');
  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname === '::1' || hostname === '127.0.0.1' || hostname === '0.0.0.0') throw new Error('invalid-sap-host');
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|169\.254\.)/.test(hostname)) throw new Error('invalid-sap-host');
  url.hash = '';
  return url.toString().replace(/\/$/, '');
}

function validateServiceName(value: string): string {
  const serviceName = value.trim().replace(/^\/+/, '').replace(/\/+$/, '');
  if (!serviceName || serviceName.length > 240 || !/^[A-Za-z0-9._~$/'-]+$/.test(serviceName) || serviceName.includes('://')) throw new Error('invalid-service-name');
  return serviceName;
}

function normalizeScope(value: unknown, config: SapConfig): SyncScope {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return {
    material_master: typeof source.material_master === 'boolean' ? source.material_master : config.sync_material_master,
    inventory_quantity: typeof source.inventory_quantity === 'boolean' ? source.inventory_quantity : config.sync_inventory_quantity,
    storage_locations: typeof source.storage_locations === 'boolean' ? source.storage_locations : config.sync_storage_locations,
    purchase_orders: typeof source.purchase_orders === 'boolean' ? source.purchase_orders : config.sync_purchase_orders,
  };
}

function isDue(config: SapConfig): boolean {
  if (!config.auto_sync_enabled) return false;
  if (!config.last_sync_at) return true;
  const elapsed = Date.now() - new Date(config.last_sync_at).getTime();
  return elapsed >= (config.sync_frequency === 'hourly' ? 60 : 24 * 60) * 60 * 1000;
}

function valueFor(row: SapRecord, names: string[]): string | null {
  for (const name of names) {
    const exact = row[name];
    if (exact !== null && exact !== undefined && String(exact).trim()) return String(exact).trim();
    const matchingKey = Object.keys(row).find((key) => key.toLowerCase() === name.toLowerCase());
    const matching = matchingKey ? row[matchingKey] : undefined;
    if (matching !== null && matching !== undefined && String(matching).trim()) return String(matching).trim();
  }
  return null;
}

function numberFor(row: SapRecord, names: string[], fallback = 0): number {
  const value = Number(valueFor(row, names));
  return Number.isFinite(value) ? value : fallback;
}

function dateFor(row: SapRecord, names: string[], fallback: string): string {
  const value = valueFor(row, names);
  if (!value) return fallback;
  const match = value.match(/(\d{4})[-/]?(\d{2})[-/]?(\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : fallback;
}

function statusFor(value: string | null): 'waiting_rfq' | 'quotation_received' | 'approved' | 'ordered' | 'shipped' | 'received' {
  const normalized = (value ?? '').toLowerCase();
  if (normalized.includes('received') || normalized.includes('complete')) return 'received';
  if (normalized.includes('ship')) return 'shipped';
  if (normalized.includes('order')) return 'ordered';
  if (normalized.includes('approv')) return 'approved';
  if (normalized.includes('quotation') || normalized.includes('quote')) return 'quotation_received';
  return 'waiting_rfq';
}

function recordsFrom(payload: unknown): SapRecord[] {
  if (Array.isArray(payload)) return payload.filter((item): item is SapRecord => Boolean(item && typeof item === 'object'));
  if (!payload || typeof payload !== 'object') return [];
  const source = payload as Record<string, unknown>;
  const data = source.value ?? (source.d && typeof source.d === 'object' ? (source.d as Record<string, unknown>).results : undefined);
  return Array.isArray(data) ? data.filter((item): item is SapRecord => Boolean(item && typeof item === 'object')) : [];
}

async function getConfig(): Promise<SapConfig | null> {
  const { data, error } = await admin.from('sap_integration_config').select('*').eq('id', 'default').maybeSingle();
  if (error) throw new Error('config-read-failed');
  return data as SapConfig | null;
}

async function saveLog(values: Partial<SyncLog> & { trigger: SyncTrigger; status: SyncLog['status'] }): Promise<SyncLog> {
  const { data, error } = await admin.from('sap_sync_logs').insert(values).select('*').maybeSingle();
  if (error || !data) throw new Error('log-write-failed');
  return data as SyncLog;
}

async function updateLog(id: string, values: Record<string, unknown>): Promise<void> {
  const { error } = await admin.from('sap_sync_logs').update(values).eq('id', id);
  if (error) throw new Error('log-update-failed');
}

async function getAccessToken(config: SapConfig): Promise<string> {
  const tokenUrl = new URL('oauth/token', `${config.sap_url}/`).toString();
  const basic = btoa(`${config.client_id}:${config.secret_key}`);
  const tokenResponse = await fetch(tokenUrl, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: 'grant_type=client_credentials',
  });
  if (!tokenResponse.ok) throw new Error('sap-token-failed');
  const body = await tokenResponse.json() as { access_token?: unknown };
  if (typeof body.access_token !== 'string' || !body.access_token) throw new Error('sap-token-invalid');
  return body.access_token;
}

async function fetchOData(config: SapConfig, token: string): Promise<SapRecord[]> {
  const serviceUrl = new URL(config.service_name, `${config.sap_url}/`);
  serviceUrl.searchParams.set('$format', 'json');
  if (!serviceUrl.searchParams.has('$top')) serviceUrl.searchParams.set('$top', '1000');
  const dataResponse = await fetch(serviceUrl, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  if (!dataResponse.ok) throw new Error('sap-data-failed');
  return recordsFrom(await dataResponse.json());
}

async function syncSpareParts(rows: SapRecord[], scope: SyncScope): Promise<{ created: number; updated: number }> {
  if (!scope.material_master && !scope.inventory_quantity && !scope.storage_locations) return { created: 0, updated: 0 };
  const identifiers = Array.from(new Set(rows.map((row) => valueFor(row, ['Material', 'MaterialNumber', 'MaterialCode', 'Product', 'sap_material_number'])).filter((value): value is string => Boolean(value))));
  if (!identifiers.length) return { created: 0, updated: 0 };
  const { data: existingRows, error: existingError } = await admin.from('spare_parts').select('id,sap_material_number,part_number,part_name_en,manufacturer,quantity,minimum_stock,criticality,warehouse,bin_location,unit_price_usd,unit_price_yer').in('sap_material_number', identifiers);
  if (existingError) throw new Error('inventory-read-failed');
  const existing = new Map((existingRows ?? []).map((row) => [row.sap_material_number, row]));
  const payloads: Record<string, unknown>[] = [];
  const createdIds = new Set<string>();
  for (const row of rows) {
    const identifier = valueFor(row, ['Material', 'MaterialNumber', 'MaterialCode', 'Product', 'sap_material_number']);
    if (!identifier || payloads.some((item) => item.sap_material_number === identifier)) continue;
    const current = existing.get(identifier);
    if (!current && !scope.material_master) continue;
    const payload: Record<string, unknown> = { sap_material_number: identifier };
    if (scope.material_master) {
      payload.part_number = valueFor(row, ['PartNumber', 'MaterialDescription', 'Product']) ?? current?.part_number ?? identifier;
      payload.part_name_en = valueFor(row, ['ProductDescription', 'MaterialName', 'Description', 'part_name_en']) ?? current?.part_name_en ?? identifier;
      payload.manufacturer = valueFor(row, ['Manufacturer', 'ManufacturerName']) ?? current?.manufacturer ?? null;
      payload.unit_price_usd = numberFor(row, ['UnitPriceUSD', 'UnitPrice', 'Price'], current?.unit_price_usd ?? 0);
      payload.unit_price_yer = numberFor(row, ['UnitPriceYER'], current?.unit_price_yer ?? 0);
      if (!current) {
        payload.minimum_stock = 0;
        payload.criticality = 'normal';
      }
    }
    if (scope.inventory_quantity) payload.quantity = numberFor(row, ['Quantity', 'InventoryQuantity', 'UnrestrictedStock', 'StockQuantity'], current?.quantity ?? 0);
    if (scope.storage_locations) {
      payload.warehouse = valueFor(row, ['Warehouse', 'StorageLocation', 'Plant']) ?? current?.warehouse ?? null;
      payload.bin_location = valueFor(row, ['BinLocation', 'StorageBin', 'Bin']) ?? current?.bin_location ?? 'UNASSIGNED';
    }
    if (!current) {
      payload.part_number ??= identifier;
      payload.part_name_en ??= identifier;
      payload.quantity ??= 0;
      payload.minimum_stock ??= 0;
      payload.criticality ??= 'normal';
      payload.bin_location ??= 'UNASSIGNED';
      payload.unit_price_usd ??= 0;
      payload.unit_price_yer ??= 0;
    }
    payloads.push(payload);
    if (!current) createdIds.add(identifier);
  }
  if (!payloads.length) return { created: 0, updated: 0 };
  const { error } = await admin.from('spare_parts').upsert(payloads, { onConflict: 'sap_material_number' });
  if (error) throw new Error('inventory-write-failed');
  return { created: createdIds.size, updated: payloads.length - createdIds.size };
}

async function syncPurchaseOrders(rows: SapRecord[], enabled: boolean): Promise<{ created: number; updated: number }> {
  if (!enabled) return { created: 0, updated: 0 };
  const identifiers = Array.from(new Set(rows.map((row) => valueFor(row, ['PurchaseOrder', 'PurchaseOrderNumber', 'PurchasingDocument', 'IndentNumber', 'indent_number'])).filter((value): value is string => Boolean(value))));
  if (!identifiers.length) return { created: 0, updated: 0 };
  const { data: existingRows, error: existingError } = await admin.from('purchase_orders').select('id,indent_number,sp_number,material_number,vendor,quantity,request_date,expected_arrival_date,status').in('indent_number', identifiers);
  if (existingError) throw new Error('purchase-read-failed');
  const existing = new Map((existingRows ?? []).map((row) => [row.indent_number, row]));
  const today = new Date().toISOString().slice(0, 10);
  const payloads: Record<string, unknown>[] = [];
  const createdIds = new Set<string>();
  for (const row of rows) {
    const identifier = valueFor(row, ['PurchaseOrder', 'PurchaseOrderNumber', 'PurchasingDocument', 'IndentNumber', 'indent_number']);
    if (!identifier || payloads.some((item) => item.indent_number === identifier)) continue;
    const current = existing.get(identifier);
    const payload = {
      indent_number: identifier,
      sp_number: valueFor(row, ['SPNumber', 'SparePartNumber', 'PartNumber', 'sp_number']) ?? current?.sp_number ?? identifier,
      material_number: valueFor(row, ['Material', 'MaterialNumber', 'Product', 'material_number']) ?? current?.material_number ?? identifier,
      vendor: valueFor(row, ['Vendor', 'Supplier', 'SupplierName']) ?? current?.vendor ?? 'SAP',
      quantity: numberFor(row, ['Quantity', 'OrderQuantity'], current?.quantity ?? 1),
      request_date: dateFor(row, ['RequestDate', 'DocumentDate', 'CreationDate'], current?.request_date ?? today),
      expected_arrival_date: dateFor(row, ['ExpectedArrivalDate', 'DeliveryDate'], current?.expected_arrival_date ?? today),
      status: statusFor(valueFor(row, ['Status', 'PurchaseOrderStatus'])),
    };
    payloads.push(payload);
    if (!current) createdIds.add(identifier);
  }
  if (!payloads.length) return { created: 0, updated: 0 };
  const { error } = await admin.from('purchase_orders').upsert(payloads, { onConflict: 'indent_number' });
  if (error) throw new Error('purchase-write-failed');
  return { created: createdIds.size, updated: payloads.length - createdIds.size };
}

async function runSync(config: SapConfig, trigger: SyncTrigger, scope: SyncScope): Promise<{ log: SyncLog; skipped?: boolean }> {
  if (trigger === 'scheduled' && !isDue(config)) return { log: {} as SyncLog, skipped: true };
  const running = await saveLog({ trigger, status: 'running', scope, message: 'Synchronization started' });
  try {
    const token = await getAccessToken(config);
    const rows = await fetchOData(config, token);
    const inventory = await syncSpareParts(rows, scope);
    const purchases = await syncPurchaseOrders(rows, scope.purchase_orders);
    const completedAt = new Date().toISOString();
    const message = `Received ${rows.length} records`;
    await updateLog(running.id, { status: 'succeeded', completed_at: completedAt, records_received: rows.length, records_created: inventory.created + purchases.created, records_updated: inventory.updated + purchases.updated, message, error_message: null });
    await admin.from('sap_integration_config').update({ last_sync_at: completedAt, last_sync_status: 'succeeded', updated_at: completedAt }).eq('id', 'default');
    return { log: { ...running, status: 'succeeded', completed_at: completedAt, records_received: rows.length, records_created: inventory.created + purchases.created, records_updated: inventory.updated + purchases.updated, message } };
  } catch {
    const completedAt = new Date().toISOString();
    await updateLog(running.id, { status: 'failed', completed_at: completedAt, message: 'Synchronization failed', error_message: 'The SAP request could not be completed.' });
    await admin.from('sap_integration_config').update({ last_sync_at: completedAt, last_sync_status: 'failed', updated_at: completedAt }).eq('id', 'default');
    throw new Error('sync-failed');
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const url = new URL(req.url);
    const route = url.pathname.split('/').pop() ?? '';
    if (req.method === 'GET' && route === 'config') return response({ config: publicConfig(await getConfig()) });
    if (req.method === 'GET' && route === 'logs') {
      const { data, error } = await admin.from('sap_sync_logs').select('*').order('started_at', { ascending: false }).limit(30);
      if (error) throw new Error('log-read-failed');
      return response({ logs: data ?? [] });
    }
    if (req.method === 'POST' && route === 'config') {
      const body = await req.json() as Record<string, unknown>;
      const current = await getConfig();
      const sapUrl = validateSapUrl(String(body.sap_url ?? ''));
      const serviceName = validateServiceName(String(body.service_name ?? ''));
      const clientId = String(body.client_id ?? '').trim();
      const secret = String(body.secret_key ?? '').trim() || current?.secret_key || '';
      const frequency = body.sync_frequency === 'hourly' ? 'hourly' : 'daily';
      if (!clientId || clientId.length > 200 || !secret || secret.length > 1000) return response({ error: 'invalid-config' }, 400);
      const payload = {
        id: 'default', sap_url: sapUrl, client_id: clientId, secret_key: secret, service_name: serviceName,
        sync_material_master: body.sync_material_master !== false,
        sync_inventory_quantity: body.sync_inventory_quantity !== false,
        sync_storage_locations: body.sync_storage_locations !== false,
        sync_purchase_orders: body.sync_purchase_orders !== false,
        auto_sync_enabled: body.auto_sync_enabled === true,
        sync_frequency: frequency,
        function_url: `${url.origin}/functions/v1/sap-integration`,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await admin.from('sap_integration_config').upsert(payload, { onConflict: 'id' }).select('*').maybeSingle();
      if (error || !data) throw new Error('config-save-failed');
      return response({ config: publicConfig(data as SapConfig) });
    }
    if (req.method === 'POST' && route === 'sync') {
      const config = await getConfig();
      if (!config) return response({ error: 'not-configured' }, 400);
      const body = await req.json().catch(() => ({})) as Record<string, unknown>;
      const trigger: SyncTrigger = url.searchParams.get('trigger') === 'scheduled' || req.headers.get('X-SAP-Scheduler') === 'true' ? 'scheduled' : 'manual';
      const result = await runSync(config, trigger, normalizeScope(body.scope, config));
      return response(result);
    }
    return response({ error: 'not-found' }, 404);
  } catch (error) {
    const code = error instanceof Error ? error.message : 'request-failed';
    const status = code === 'invalid-sap-url' || code === 'invalid-sap-host' || code === 'invalid-service-name' || code === 'invalid-config' ? 400 : code === 'not-configured' ? 400 : code === 'sync-failed' ? 502 : 500;
    return response({ error: code === 'sync-failed' ? 'sync-failed' : code }, status);
  }
});
