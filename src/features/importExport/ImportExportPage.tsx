import { useCallback, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, FileUp, Images, PencilLine, PlusCircle, RefreshCw, TriangleAlert, Upload } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import { uploadPartImages, type ImageUploadSummary } from './data/partImageImport';
import {
  buildImportPreview,
  commitImport,
  downloadImportTemplate,
  exportSparePartsToExcel,
  fetchAllSparePartsForExport,
  parseImportFile,
  type ImportColumn,
  type ImportRow,
  type ImportSummary,
} from './data/importExport';

type Phase = 'idle' | 'previewing' | 'preview' | 'committing' | 'done';

type PreviewKey = 'status' | ImportColumn;

const PREVIEW_COLUMNS: { key: PreviewKey; labelKey: 'sapNumber' | 'partNumber' | 'partName' | 'descriptionArabic' | 'manufacturerCode' | 'quantity' | 'minimumStock' | 'criticality' | 'storageLocation' | 'unitPriceUsd' | 'unitPriceYer' | 'equipmentDetails' | 'imageUrl' | 'previewStatus' }[] = [
  { key: 'status', labelKey: 'previewStatus' },
  { key: 'sap_material_number', labelKey: 'sapNumber' },
  { key: 'part_number', labelKey: 'partNumber' },
  { key: 'part_name_en', labelKey: 'partName' },
  { key: 'description_ar', labelKey: 'descriptionArabic' },
  { key: 'manufacturer', labelKey: 'manufacturerCode' },
  { key: 'quantity', labelKey: 'quantity' },
  { key: 'minimum_stock', labelKey: 'minimumStock' },
  { key: 'criticality', labelKey: 'criticality' },
  { key: 'bin_location', labelKey: 'storageLocation' },
  { key: 'unit_price_usd', labelKey: 'unitPriceUsd' },
  { key: 'unit_price_yer', labelKey: 'unitPriceYer' },
  { key: 'machine_code', labelKey: 'equipmentDetails' },
  { key: 'image_url', labelKey: 'imageUrl' },
];

export default function ImportExportPage() {
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [imagePhase, setImagePhase] = useState<'idle' | 'uploading' | 'done'>('idle');
  const [imageSummary, setImageSummary] = useState<ImageUploadSummary | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const previewMessages = {
    required: t('importMissingRequired'),
    invalidNumber: t('importInvalidNumber'),
    invalidCriticality: t('importInvalidCriticality'),
    duplicateInFile: t('importDuplicateInFile'),
  };

  const handleFile = useCallback(async (file: File) => {
    setError('');
    setSummary(null);
    setFileName(file.name);
    setPhase('previewing');
    try {
      const { rows: rawRows } = await parseImportFile(file);
      if (rawRows.length === 0) throw new Error('empty');
      const preview = await buildImportPreview(rawRows, previewMessages);
      setRows(preview);
      setPhase('preview');
    } catch (cause) {
      setRows([]);
      setPhase('idle');
      const code = cause instanceof Error ? cause.message : '';
      setError(code === 'empty' ? t('importEmptyFile') : t('importParseFailed'));
    }
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const reset = () => {
    setPhase('idle');
    setRows([]);
    setSummary(null);
    setFileName('');
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCommit = async () => {
    setPhase('committing');
    setError('');
    try {
      const result = await commitImport(rows);
      setSummary(result);
      setPhase('done');
    } catch {
      setPhase('preview');
      setError(t('operationFailed'));
    }
  };

  const handleImageFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) {
      setError(t('imageBulkNoFiles'));
      return;
    }
    setError('');
    setImageSummary(null);
    setImagePhase('uploading');
    try {
      const result = await uploadPartImages(files);
      setImageSummary(result);
      setImagePhase('done');
    } catch {
      setImagePhase('idle');
      setError(t('operationFailed'));
    }
  };

  const resetImages = () => {
    setImagePhase('idle');
    setImageSummary(null);
  };

  const handleTemplate = () => {
    try {
      downloadImportTemplate();
    } catch (cause) {
      console.error('template download failed', cause);
      setError(t('operationFailed'));
    }
  };

  const handleExport = async () => {
    setExporting(true);
    setError('');
    try {
      const parts = await fetchAllSparePartsForExport();
      if (parts.length === 0) {
        setError(t('importExportNothingToExport'));
        return;
      }
      exportSparePartsToExcel(parts);
    } catch {
      setError(t('operationFailed'));
    } finally {
      setExporting(false);
    }
  };

  const newCount = rows.filter((row) => row.status === 'new').length;
  const updateCount = rows.filter((row) => row.status === 'update').length;
  const errorCount = rows.filter((row) => row.status === 'error').length;

  return <section className="import-export-page">
    <div className="import-export-heading">
      <div>
        <span className="section-eyebrow">{t('importExportEyebrow')}</span>
        <h1>{t('importExport')}</h1>
        <p>{t('importExportDescription')}</p>
      </div>
      <div className="import-export-actions">
        <button className="secondary-action" onClick={handleTemplate}><FileSpreadsheet size={16} /> {t('downloadTemplate')}</button>
        <button className="secondary-action" onClick={() => void handleExport()} disabled={exporting}><Download size={16} /> {exporting ? t('exporting') : t('exportExcel')}</button>
      </div>
    </div>

    {error && <div className="inline-error"><AlertCircle size={17} /> <span>{error}</span></div>}

    {phase === 'idle' || phase === 'previewing' ? <div
      className={`import-dropzone ${dragActive ? 'is-active' : ''} ${phase === 'previewing' ? 'is-busy' : ''}`}
      onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
      onDragLeave={() => setDragActive(false)}
      onDrop={onDrop}
      onClick={() => fileInputRef.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') fileInputRef.current?.click(); }}
      aria-label={t('importDropzoneLabel')}
    >
      {phase === 'previewing' ? <RefreshCw size={28} className="spin" /> : <FileUp size={28} />}
      <strong>{phase === 'previewing' ? t('importProcessing') : t('importDropzoneTitle')}</strong>
      <span>{t('importDropzoneHint')}</span>
      <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void handleFile(file); event.target.value = ''; }} />
    </div> : null}

    {phase === 'preview' || phase === 'committing' ? <div className="import-preview-card">
      <div className="import-preview-header">
        <div className="import-file-chip"><FileSpreadsheet size={15} /> {fileName}</div>
        <div className="import-preview-stats">
          <span className="stat-new"><PlusCircle size={14} /> {newCount} {t('importNewParts')}</span>
          <span className="stat-update"><PencilLine size={14} /> {updateCount} {t('importUpdateParts')}</span>
          {errorCount > 0 && <span className="stat-error"><TriangleAlert size={14} /> {errorCount} {t('importErrorParts')}</span>}
        </div>
      </div>
      <div className="import-preview-scroll">
        <table className="parts-table import-preview-table">
          <thead><tr>{PREVIEW_COLUMNS.map(({ key, labelKey }) => <th key={key}>{t(labelKey)}</th>)}</tr></thead>
          <tbody>
            {rows.map((row) => <tr key={row.rowNumber} className={row.status === 'error' ? 'row-error' : ''}>
              <td><span className={`import-status-pill import-${row.status}`}>{row.status === 'new' ? t('previewNew') : row.status === 'update' ? t('previewUpdate') : t('previewError')}</span></td>
              {PREVIEW_COLUMNS.slice(1).map(({ key }) => <td key={key} dir={key === 'description_ar' ? 'rtl' : undefined}>{row.values[key as ImportColumn] || '—'}</td>)}
            </tr>)}
          </tbody>
        </table>
        {rows.some((row) => row.issues.length > 0) && <div className="import-issues">
          {rows.filter((row) => row.issues.length > 0).slice(0, 20).map((row) => <div key={row.rowNumber} className="import-issue"><TriangleAlert size={13} /> {t('importRow')} {row.rowNumber}: {row.issues.join(' · ')}</div>)}
        </div>}
      </div>
      <div className="import-preview-actions">
        <button className="secondary-action" onClick={reset} disabled={phase === 'committing'}>{t('cancel')}</button>
        <button className="primary-action" onClick={() => void handleCommit()} disabled={phase === 'committing' || (newCount === 0 && updateCount === 0)}>
          <Upload size={15} /> {phase === 'committing' ? t('importCommitting') : t('importCommit')}
        </button>
      </div>
    </div> : null}

    <div className="image-bulk-card">
      <div className="image-bulk-header">
        <div className="image-bulk-icon"><Images size={20} /></div>
        <div>
          <strong>{t('imageBulkTitle')}</strong>
          <p>{t('imageBulkDescription')}</p>
        </div>
        <button className="primary-action" onClick={() => imageInputRef.current?.click()} disabled={imagePhase === 'uploading'}>
          {imagePhase === 'uploading' ? <RefreshCw size={15} className="spin" /> : <Images size={15} />}
          {imagePhase === 'uploading' ? t('imageBulkUploading') : t('imageBulkSelect')}
        </button>
      </div>
      <span className="image-bulk-hint"><TriangleAlert size={13} /> {t('imageBulkHint')}</span>
      <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(event) => void handleImageFiles(event)} />
      {imagePhase === 'done' && imageSummary ? <div className="image-bulk-results">
        <div className="image-bulk-result-stats">
          <strong><CheckCircle2 size={16} /> {t('imageBulkDoneTitle')}</strong>
          <span className="stat-new"><CheckCircle2 size={14} /> {imageSummary.matched} {t('imageBulkMatched')}</span>
          {imageSummary.unmatched > 0 && <span className="stat-warn"><TriangleAlert size={14} /> {imageSummary.unmatched} {t('imageBulkUnmatched')}</span>}
          {imageSummary.failed > 0 && <span className="stat-error"><AlertCircle size={14} /> {imageSummary.failed} {t('imageBulkFailed')}</span>}
        </div>
        <div className="image-bulk-details">
          {imageSummary.details.slice(0, 30).map((detail, index) => <div key={`${detail.fileName}-${index}`} className="image-bulk-detail">
            <TriangleAlert size={12} />
            <span className="image-bulk-file">{detail.fileName}</span>
            <span className={`import-status-pill import-${detail.status === 'matched' ? 'new' : detail.status === 'unmatched' ? 'update' : 'error'}`}>
              {detail.status === 'matched' ? `${t('imageBulkMatchedWith')} ${detail.partName}` : detail.status === 'unmatched' ? t('imageBulkNoMatch') : t('imageBulkFailed')}
            </span>
          </div>)}
          {imageSummary.details.length > 30 && <div className="image-bulk-detail"><span className="image-bulk-file">+{imageSummary.details.length - 30}</span></div>}
        </div>
        <button className="secondary-action" onClick={resetImages}>{t('imageBulkSelect')}</button>
      </div> : null}
    </div>

    {phase === 'done' && summary ? <div className="import-result-card">
      <CheckCircle2 size={30} />
      <strong>{t('importDoneTitle')}</strong>
      <div className="import-result-stats">
        <span><PlusCircle size={14} /> {summary.inserted} {t('importNewParts')}</span>
        <span><PencilLine size={14} /> {summary.updated} {t('importUpdateParts')}</span>
        {summary.failed > 0 && <span className="stat-error"><TriangleAlert size={14} /> {summary.failed} {t('importFailedParts')}</span>}
      </div>
      <button className="primary-action" onClick={reset}>{t('importAnotherFile')}</button>
    </div> : null}
  </section>;
}
