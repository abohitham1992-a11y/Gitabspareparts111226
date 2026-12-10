import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Factory, PlugZap, PlayCircle, RefreshCw, TriangleAlert, XCircle } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import {
  fetchSapConfig,
  fetchSyncLogs,
  saveSapConfig,
  triggerManualSync,
  SapIntegrationError,
  type SapConfigView,
  type SapSyncLog,
} from './data/sapIntegration';

type SaveState = 'idle' | 'saving' | 'saved';
type SyncState = 'idle' | 'running' | 'done' | 'failed';

export default function SapIntegrationPage() {
  const { t, language } = useI18n();
  const [config, setConfig] = useState<SapConfigView | null>(null);
  const [logs, setLogs] = useState<SapSyncLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [sapUrl, setSapUrl] = useState('');
  const [clientId, setClientId] = useState('');
  const [secret, setSecret] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [materialMaster, setMaterialMaster] = useState(true);
  const [inventoryQuantity, setInventoryQuantity] = useState(true);
  const [storageLocations, setStorageLocations] = useState(true);
  const [purchaseOrders, setPurchaseOrders] = useState(true);
  const [autoSync, setAutoSync] = useState(false);
  const [frequency, setFrequency] = useState<'hourly' | 'daily'>('daily');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [formError, setFormError] = useState('');
  const [syncState, setSyncState] = useState<SyncState>('idle');

  const applyConfig = (view: SapConfigView | null) => {
    setConfig(view);
    if (!view) return;
    setSapUrl(view.sap_url ?? '');
    setClientId(view.client_id ?? '');
    setServiceName(view.service_name ?? '');
    setMaterialMaster(view.sync_material_master);
    setInventoryQuantity(view.sync_inventory_quantity);
    setStorageLocations(view.sync_storage_locations);
    setPurchaseOrders(view.sync_purchase_orders);
    setAutoSync(view.auto_sync_enabled);
    setFrequency(view.sync_frequency);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [view, logRows] = await Promise.all([fetchSapConfig(), fetchSyncLogs()]);
      applyConfig(view);
      setLogs(logRows);
    } catch (cause) {
      console.error('sap config load failed', cause);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const handleSave = async () => {
    setFormError('');
    setSaveState('saving');
    try {
      const view = await saveSapConfig({
        sap_url: sapUrl,
        client_id: clientId,
        secret_key: secret,
        service_name: serviceName,
        sync_material_master: materialMaster,
        sync_inventory_quantity: inventoryQuantity,
        sync_storage_locations: storageLocations,
        sync_purchase_orders: purchaseOrders,
        auto_sync_enabled: autoSync,
        sync_frequency: frequency,
      });
      applyConfig(view);
      setSecret('');
      setSaveState('saved');
    } catch (cause) {
      setSaveState('idle');
      const code = cause instanceof SapIntegrationError ? cause.code : '';
      setFormError(t(code === 'invalid-sap-url' || code === 'invalid-sap-host' ? 'sapInvalidUrl'
        : code === 'invalid-service-name' ? 'sapInvalidService'
        : code === 'invalid-config' ? 'sapInvalidConfig'
        : 'operationFailed'));
    }
  };

  const handleSync = async () => {
    setSyncState('running');
    try {
      await triggerManualSync();
      setSyncState('done');
      const logRows = await fetchSyncLogs();
      setLogs(logRows);
      const view = await fetchSapConfig();
      applyConfig(view);
    } catch (cause) {
      console.error('manual sync failed', cause);
      setSyncState('failed');
      const logRows = await fetchSyncLogs().catch(() => []);
      setLogs(logRows);
    }
  };

  const connected = Boolean(config?.sap_url && config?.client_id && config?.service_name);
  const lastSync = config?.last_sync_at ? new Date(config.last_sync_at).toLocaleString(language === 'ar' ? 'ar' : 'en') : null;

  if (loading) return <section className="sap-page"><div className="sap-loading"><RefreshCw size={26} className="spin" /> {t('sapLoading')}</div></section>;

  if (loadError) return <section className="sap-page">
    <div className="inline-error"><TriangleAlert size={17} /> <span>{t('unableToLoadSap')}</span></div>
    <button className="secondary-action" onClick={() => void load()}><RefreshCw size={15} /> {t('tryAgain')}</button>
  </section>;

  return <section className="sap-page">
    <div className="sap-heading">
      <div>
        <span className="section-eyebrow">{t('sapEyebrow')}</span>
        <h1>{t('sapIntegration')}</h1>
        <p>{t('sapDescription')}</p>
      </div>
      <div className={`sap-connection ${connected ? 'is-connected' : ''}`}>
        {connected ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
        <div>
          <strong>{connected ? t('sapConfigured') : t('sapNotConfigured')}</strong>
          <span>{lastSync ? `${t('sapLastSync')}: ${lastSync}` : t('sapNeverSynced')}</span>
        </div>
      </div>
    </div>

    <div className="sap-grid">
      <div className="sap-card">
        <div className="sap-card-head"><Factory size={17} /><strong>{t('sapEndpointTitle')}</strong></div>
        <label className="form-field"><span>{t('sapUrlLabel')} *</span><input value={sapUrl} placeholder="https://sap.example.com" onChange={(event) => setSapUrl(event.target.value)} /></label>
        <label className="form-field"><span>{t('sapServiceLabel')} *</span><input value={serviceName} placeholder="sap/opu/odata/sap/API_MATERIAL_STOCK_SRV/A_MaterialStock" onChange={(event) => setServiceName(event.target.value)} /></label>
        <div className="sap-field-row">
          <label className="form-field"><span>{t('sapClientLabel')} *</span><input value={clientId} onChange={(event) => setClientId(event.target.value)} /></label>
          <label className="form-field"><span>{t('sapSecretLabel')}{config?.has_secret ? ` (${t('sapSecretStored')})` : ' *'}</span><input type="password" value={secret} placeholder={config?.has_secret ? '••••••••' : ''} onChange={(event) => setSecret(event.target.value)} /></label>
        </div>
        {formError && <div className="inline-error"><TriangleAlert size={15} /> <span>{formError}</span></div>}
        <div className="sap-save-row">
          {saveState === 'saved' && <span className="sap-saved-note"><CheckCircle2 size={14} /> {t('sapConfigSaved')}</span>}
          <button className="primary-action" onClick={() => void handleSave()} disabled={saveState === 'saving'}>{saveState === 'saving' ? t('sapSaving') : t('sapSaveConfig')}</button>
        </div>
      </div>

      <div className="sap-card">
        <div className="sap-card-head"><PlugZap size={17} /><strong>{t('sapMappingTitle')}</strong></div>
        <p className="sap-card-hint">{t('sapMappingHint')}</p>
        <label className="sap-check"><input type="checkbox" checked={materialMaster} onChange={(event) => setMaterialMaster(event.target.checked)} /><span>{t('sapMappingMaterials')}</span></label>
        <label className="sap-check"><input type="checkbox" checked={inventoryQuantity} onChange={(event) => setInventoryQuantity(event.target.checked)} /><span>{t('sapMappingStock')}</span></label>
        <label className="sap-check"><input type="checkbox" checked={storageLocations} onChange={(event) => setStorageLocations(event.target.checked)} /><span>{t('sapMappingLocations')}</span></label>
        <label className="sap-check"><input type="checkbox" checked={purchaseOrders} onChange={(event) => setPurchaseOrders(event.target.checked)} /><span>{t('sapMappingPRs')}</span></label>
        <label className="sap-check"><input type="checkbox" checked={autoSync} onChange={(event) => setAutoSync(event.target.checked)} /><span>{t('sapAutoSync')}</span></label>
        {autoSync && <label className="form-field"><span>{t('sapFrequency')}</span>
          <select value={frequency} onChange={(event) => setFrequency(event.target.value === 'hourly' ? 'hourly' : 'daily')}>
            <option value="hourly">{t('sapFrequencyHourly')}</option>
            <option value="daily">{t('sapFrequencyDaily')}</option>
          </select>
        </label>}
        <div className="sap-sync-row">
          <button className="primary-action" onClick={() => void handleSync()} disabled={syncState === 'running' || !connected}>
            {syncState === 'running' ? <RefreshCw size={15} className="spin" /> : <PlayCircle size={15} />}
            {syncState === 'running' ? t('sapSyncing') : t('sapSyncNow')}
          </button>
          {syncState === 'done' && <span className="sap-sync-note is-ok"><CheckCircle2 size={14} /> {t('sapSyncDone')}</span>}
          {syncState === 'failed' && <span className="sap-sync-note is-fail"><TriangleAlert size={14} /> {t('sapSyncFailed')}</span>}
        </div>
        {config?.last_sync_status === 'failed' && syncState !== 'done' && <div className="inline-error"><TriangleAlert size={15} /> <span>{t('sapLastSyncFailed')}</span></div>}
      </div>
    </div>

    <div className="sap-card">
      <div className="sap-card-head"><RefreshCw size={17} /><strong>{t('sapLogsTitle')}</strong></div>
      {logs.length === 0 ? <p className="sap-card-hint">{t('sapNoLogs')}</p> : <div className="sap-logs-scroll">
        <table className="parts-table sap-logs-table">
          <thead><tr>
            <th>{t('sapLogStarted')}</th>
            <th>{t('sapLogTrigger')}</th>
            <th>{t('status')}</th>
            <th>{t('sapLogReceived')}</th>
            <th>{t('sapLogCreated')}</th>
            <th>{t('sapLogUpdated')}</th>
            <th>{t('sapLogMessage')}</th>
          </tr></thead>
          <tbody>
            {logs.map((log) => <tr key={log.id}>
              <td>{new Date(log.started_at).toLocaleString(language === 'ar' ? 'ar' : 'en')}</td>
              <td>{log.trigger === 'manual' ? t('sapTriggerManual') : t('sapTriggerScheduled')}</td>
              <td><span className={`import-status-pill ${log.status === 'succeeded' ? 'import-new' : log.status === 'running' ? 'import-update' : 'import-error'}`}>
                {log.status === 'succeeded' ? t('sapLogSucceeded') : log.status === 'running' ? t('sapLogRunning') : t('sapLogFailed')}
              </span></td>
              <td>{log.records_received}</td>
              <td>{log.records_created}</td>
              <td>{log.records_updated}</td>
              <td dir={undefined}>{log.error_message ?? log.message ?? '—'}</td>
            </tr>)}
          </tbody>
        </table>
      </div>}
    </div>
  </section>;
}
