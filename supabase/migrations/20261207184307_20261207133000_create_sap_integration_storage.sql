/*
# Create SAP integration configuration and synchronization logs

1. New tables
- `sap_integration_config`: stores the single SAP S/4HANA connection profile, selected synchronization scopes, and automatic-sync preferences. The `secret_key` column contains the SAP client secret and is never granted to browser roles.
- `sap_sync_logs`: stores the trigger, selected scopes, timing, result, record counts, and a safe error summary for each synchronization attempt.

2. Configuration fields
- `sap_integration_config.id`: fixed single-profile key.
- `sap_integration_config.sap_url`: SAP base URL.
- `sap_integration_config.client_id`: SAP OAuth client identifier.
- `sap_integration_config.secret_key`: SAP OAuth client secret, server-side only.
- `sap_integration_config.service_name`: SAP OData service path.
- `sap_integration_config.sync_*`: selected synchronization scopes.
- `sap_integration_config.auto_sync_enabled`: whether automatic synchronization is enabled.
- `sap_integration_config.sync_frequency`: hourly or daily automatic interval.
- `sap_integration_config.last_sync_*`: latest result summary.

3. Synchronization log fields
- `sap_sync_logs.trigger`: manual or scheduled.
- `sap_sync_logs.status`: running, succeeded, or failed.
- `sap_sync_logs.scope`: selected sync scopes as JSON.
- `sap_sync_logs.started_at` and `completed_at`: execution timing.
- `sap_sync_logs.records_*`: received, created, and updated counts.
- `sap_sync_logs.message` and `error_message`: user-safe outcome details.

4. Security
- Enable RLS on both tables.
- Revoke all browser and public privileges.
- Grant only the service role access because the Edge Function is the only component allowed to read the SAP secret or write synchronization logs.
- No secret value is exposed through the client data API.

5. Important notes
- This migration creates storage only; it does not alter inventory or purchase records.
- The application validates the SAP URL and OData service path before any outbound request.
*/

CREATE TABLE IF NOT EXISTS public.sap_integration_config (
  id text PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  sap_url text NOT NULL,
  client_id text NOT NULL,
  secret_key text NOT NULL,
  service_name text NOT NULL,
  sync_material_master boolean NOT NULL DEFAULT true,
  sync_inventory_quantity boolean NOT NULL DEFAULT true,
  sync_storage_locations boolean NOT NULL DEFAULT true,
  sync_purchase_orders boolean NOT NULL DEFAULT true,
  auto_sync_enabled boolean NOT NULL DEFAULT false,
  sync_frequency text NOT NULL DEFAULT 'daily' CHECK (sync_frequency IN ('hourly', 'daily')),
  function_url text,
  last_sync_at timestamptz,
  last_sync_status text CHECK (last_sync_status IN ('succeeded', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sap_sync_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trigger text NOT NULL CHECK (trigger IN ('manual', 'scheduled')),
  status text NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
  scope jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  records_received integer NOT NULL DEFAULT 0 CHECK (records_received >= 0),
  records_created integer NOT NULL DEFAULT 0 CHECK (records_created >= 0),
  records_updated integer NOT NULL DEFAULT 0 CHECK (records_updated >= 0),
  message text,
  error_message text
);

ALTER TABLE public.sap_integration_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sap_sync_logs ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS sap_sync_logs_started_at_idx ON public.sap_sync_logs (started_at DESC);
CREATE INDEX IF NOT EXISTS sap_sync_logs_status_idx ON public.sap_sync_logs (status);

REVOKE ALL ON TABLE public.sap_integration_config FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.sap_sync_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.sap_integration_config TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.sap_sync_logs TO service_role;
