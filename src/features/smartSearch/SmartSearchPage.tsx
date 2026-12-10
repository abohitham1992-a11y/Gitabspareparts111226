import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { AlertCircle, BadgeDollarSign, Boxes, Camera, Check, ChevronLeft, ChevronRight, ImagePlus, LoaderCircle, MapPin, PackageSearch, RotateCcw, ScanBarcode, Search, SlidersHorizontal, Wrench, X } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import type { TranslationKey } from '@/i18n/translations';
import type { Database } from '@/lib/database.types';
import {
  SMART_SEARCH_PAGE_SIZE,
  emptySmartSearchFilters,
  smartSearch,
  type SmartSearchFilters,
  type SmartSearchResult,
} from './data/smartSearch';
import { useDebouncedValue } from './useDebouncedValue';
import { findSimilarParts, type ImageMatch } from './imageSearch';

type SparePart = Database['public']['Tables']['spare_parts']['Row'];
type Criticality = SparePart['criticality'];
type Translate = ReturnType<typeof useI18n>['t'];
type ImageQuery = { fileName: string; previewUrl: string };

const criticalityValues: Criticality[] = ['low', 'normal', 'high', 'critical'];

const searchFieldKeys: Array<{ key: TranslationKey; hintKey: TranslationKey }> = [
  { key: 'partName', hintKey: 'fieldPartName' },
  { key: 'descriptionArabic', hintKey: 'fieldArabicDescription' },
  { key: 'sapNumber', hintKey: 'fieldSapNumber' },
  { key: 'partNumber', hintKey: 'fieldPartNumber' },
  { key: 'machineCode', hintKey: 'fieldMachineCode' },
  { key: 'equipmentNumber', hintKey: 'fieldEquipmentNumber' },
];

function criticalityLabel(value: Criticality, t: Translate): string {
  const keys: Record<Criticality, 'criticalityLow' | 'criticalityNormal' | 'criticalityHigh' | 'criticalityCritical'> = { low: 'criticalityLow', normal: 'criticalityNormal', high: 'criticalityHigh', critical: 'criticalityCritical' };
  return t(keys[value]);
}

export default function SmartSearchPage() {
  const { t, language } = useI18n();
  const [filters, setFilters] = useState<SmartSearchFilters>(emptySmartSearchFilters);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [results, setResults] = useState<SmartSearchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [imageQuery, setImageQuery] = useState<ImageQuery | null>(null);
  const [imageResults, setImageResults] = useState<ImageMatch[]>([]);
  const [imageLoading, setImageLoading] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const imageRequestId = useRef(0);

  const debouncedSearch = useDebouncedValue(filters.search, 350);
  const debouncedWarehouse = useDebouncedValue(filters.warehouse, 350);
  const debouncedManufacturer = useDebouncedValue(filters.manufacturer, 350);

  const effectiveFilters = useMemo<SmartSearchFilters>(
    () => ({ ...filters, search: debouncedSearch, warehouse: debouncedWarehouse, manufacturer: debouncedManufacturer }),
    [filters, debouncedSearch, debouncedWarehouse, debouncedManufacturer],
  );
  const hasTextFilters = Boolean(
    effectiveFilters.search.trim() || effectiveFilters.criticality || effectiveFilters.warehouse.trim() || effectiveFilters.manufacturer.trim() || effectiveFilters.lowStockOnly,
  );
  const hasFilters = hasTextFilters || Boolean(imageQuery);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    smartSearch(effectiveFilters, page, SMART_SEARCH_PAGE_SIZE)
      .then((result) => {
        if (!active) return;
        setResults(result.data);
        setTotal(result.count);
      })
      .catch(() => {
        if (active) setError(t('unableToLoadParts'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [effectiveFilters, page, t]);

  const updateFilter = <K extends keyof SmartSearchFilters>(key: K, value: SmartSearchFilters[K]) => {
    setPage(0);
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const clearImageSearch = () => {
    imageRequestId.current += 1;
    setImageQuery(null);
    setImageResults([]);
    setImageLoading(false);
  };

  const clearFilters = () => {
    setPage(0);
    setFilters(emptySmartSearchFilters);
    clearImageSearch();
  };

  const handleImageFile = async (file: File | undefined) => {
    if (!file) return;
    const requestId = imageRequestId.current + 1;
    imageRequestId.current = requestId;
    setError('');
    setImageQuery({ fileName: file.name, previewUrl: URL.createObjectURL(file) });
    setImageResults([]);
    setImageLoading(true);
    try {
      const matches = await findSimilarParts(file);
      if (imageRequestId.current === requestId) setImageResults(matches);
    } catch {
      if (imageRequestId.current === requestId) setError(t('imageSearchFailed'));
    } finally {
      if (imageRequestId.current === requestId) setImageLoading(false);
    }
  };

  const handleImageInput = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    void handleImageFile(file);
  };

  useEffect(() => () => {
    if (imageQuery?.previewUrl) URL.revokeObjectURL(imageQuery.previewUrl);
  }, [imageQuery]);

  const activeFilterCount = Number(Boolean(filters.criticality)) + Number(Boolean(filters.warehouse.trim())) + Number(Boolean(filters.manufacturer.trim())) + Number(filters.lowStockOnly);
  const totalPages = Math.max(1, Math.ceil(total / SMART_SEARCH_PAGE_SIZE));
  const start = total === 0 ? 0 : page * SMART_SEARCH_PAGE_SIZE + 1;
  const end = Math.min((page + 1) * SMART_SEARCH_PAGE_SIZE, total);
  const locale = language === 'ar' ? 'ar' : 'en';

  return <section className="smart-search-page">
    <div className="smart-search-heading">
      <div>
        <span className="section-eyebrow">{t('smartSearchEyebrow')}</span>
        <h1>{t('smartSearch')}</h1>
        <p>{t('smartSearchDescription')}</p>
      </div>
    </div>

    <div className="smart-search-panel">
      <label className="smart-search-input">
        <Search size={19} />
        <input
          value={filters.search}
          onChange={(event) => updateFilter('search', event.target.value)}
          placeholder={t('smartSearchPlaceholder')}
          aria-label={t('smartSearchPlaceholder')}
        />
        {filters.search && <button type="button" onClick={() => updateFilter('search', '')} aria-label={t('clearFilters')}><X size={15} /></button>}
        {loading && <span className="smart-search-spinner" aria-hidden="true" />}
      </label>
      <div className="smart-search-panel-actions">
        <button type="button" className={`secondary-action ${advancedOpen ? 'is-open' : ''}`} onClick={() => setAdvancedOpen((open) => !open)} aria-expanded={advancedOpen}>
          <SlidersHorizontal size={15} /> {t('advancedFilters')}
          {activeFilterCount > 0 && <b>{activeFilterCount}</b>}
        </button>
        {hasFilters && <button type="button" className="clear-filters" onClick={clearFilters}><RotateCcw size={14} /> {t('clearFilters')}</button>}
      </div>
      <div className="smart-image-search">
        <div className="smart-image-search-copy"><span>{t('visualSearchTitle')}</span><small>{t('visualSearchDescription')}</small></div>
        <div className="smart-image-search-actions">
          <button type="button" className="secondary-action" onClick={() => imageInputRef.current?.click()} disabled={imageLoading}><ImagePlus size={15} /> {t('uploadSearchImage')}</button>
          <button type="button" className="secondary-action" onClick={() => cameraInputRef.current?.click()} disabled={imageLoading}><Camera size={15} /> {t('scanWithCamera')}</button>
          <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={handleImageInput} />
          <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" hidden onChange={handleImageInput} />
        </div>
        {imageQuery && <div className="smart-image-query"><img src={imageQuery.previewUrl} alt="" /><span>{imageQuery.fileName}</span><button type="button" onClick={clearImageSearch} aria-label={t('removeImageSearch')}><X size={14} /></button></div>}
      </div>
      {advancedOpen && <div className="smart-search-advanced">
        <label className="form-field">
          <span>{t('criticality')}</span>
          <select value={filters.criticality} onChange={(event) => updateFilter('criticality', event.target.value as Criticality | '')}>
            <option value="">{t('criticalityAll')}</option>
            {criticalityValues.map((value) => <option key={value} value={value}>{criticalityLabel(value, t)}</option>)}
          </select>
        </label>
        <label className="form-field">
          <span>{t('warehouse')}</span>
          <input value={filters.warehouse} onChange={(event) => updateFilter('warehouse', event.target.value)} placeholder={t('warehouseFilter')} />
        </label>
        <label className="form-field">
          <span>{t('manufacturerCode')}</span>
          <input value={filters.manufacturer} onChange={(event) => updateFilter('manufacturer', event.target.value)} placeholder={t('manufacturerCode')} />
        </label>
        <label className="smart-search-check">
          <input type="checkbox" checked={filters.lowStockOnly} onChange={(event) => updateFilter('lowStockOnly', event.target.checked)} />
          <span>{t('lowStockOnly')}</span>
        </label>
      </div>}
    </div>

    <div className="smart-search-fields">
      {searchFieldKeys.map(({ key, hintKey }) => <span key={key} className="smart-search-field"><Check size={12} /> {t(hintKey)}</span>)}
    </div>

    {error && <div className="inline-error"><AlertCircle size={17} /> <span>{error}</span><button onClick={() => updateFilter('search', filters.search)}>{t('tryAgain')}</button></div>}

    {imageQuery ? imageLoading ? (
      <div className="smart-search-results-card">
        <div className="smart-search-empty"><LoaderCircle className="smart-search-spinner-icon" size={30} /><strong>{t('imageSearchProcessing')}</strong><span>{t('visualSearchDescription')}</span></div>
      </div>
    ) : imageResults.length === 0 ? (
      <div className="smart-search-results-card">
        <div className="smart-search-empty"><ImagePlus size={30} /><strong>{t('noVisualMatches')}</strong><span>{t('noVisualMatchesDescription')}</span></div>
      </div>
    ) : <div className="smart-search-results-card">
      <div className="parts-table-summary"><span>{imageResults.length.toLocaleString(locale)} {t('visualSearchMatches')}</span></div>
      <div className="smart-search-results-list">
        {imageResults.map((match) => <ResultRow key={match.part.id} part={match.part} t={t} locale={locale} imageUrl={match.imageUrl} score={match.score} />)}
      </div>
    </div> : loading ? (
      <div className="smart-search-results-card">
        <div className="smart-search-results-list">{Array.from({ length: 5 }, (_, index) => <div className="smart-search-skeleton" key={index} />)}</div>
      </div>
    ) : !hasTextFilters ? (
      <div className="smart-search-results-card">
        <div className="smart-search-empty"><PackageSearch size={30} /><strong>{t('smartSearchStartTitle')}</strong><span>{t('smartSearchStartDescription')}</span></div>
      </div>
    ) : results.length === 0 ? (
      <div className="smart-search-results-card">
        <div className="smart-search-empty"><Search size={30} /><strong>{t('noSpareParts')}</strong><span>{t('noSparePartsDescription')}</span></div>
      </div>
    ) : <div className="smart-search-results-card">
      <div className="parts-table-summary"><span>{start}–{end} {t('of')} {total.toLocaleString(locale)} {t('smartSearchMatches')}</span></div>
      <div className="smart-search-results-list">
        {results.map((part) => <ResultRow key={part.id} part={part} t={t} locale={locale} />)}
      </div>
      <div className="parts-pagination">
        <span>{t('showing')} {start}–{end} {t('of')} {total}</span>
        <div>
          <button disabled={page === 0 || loading} onClick={() => setPage((current) => current - 1)} aria-label={t('previousPage')}><ChevronLeft size={17} /></button>
          <strong>{page + 1} <small>/ {totalPages}</small></strong>
          <button disabled={page >= totalPages - 1 || loading} onClick={() => setPage((current) => current + 1)} aria-label={t('nextPage')}><ChevronRight size={17} /></button>
        </div>
      </div>
    </div>}
  </section>;
}

type ResultRowProps = { part: SmartSearchResult; t: Translate; locale: string; imageUrl?: string; score?: number };

function ResultRow({ part, t, locale, imageUrl, score }: ResultRowProps) {
  const isLow = part.quantity <= part.minimum_stock;
  return <article className={`smart-result ${imageUrl ? 'smart-result-with-image' : ''}`}>
    {imageUrl && <div className="smart-result-image"><img src={imageUrl} alt={part.part_name_en} /></div>}
    <div className="smart-result-main">
      <div className="smart-result-title">
        <strong>{part.part_name_en}</strong>
        <span className={`criticality-pill criticality-${part.criticality}`}>{criticalityLabel(part.criticality, t)}</span>
        {score !== undefined && <span className="smart-image-score">{t('visualMatch')} {score}%</span>}
      </div>
      {part.description_ar && <p className="smart-result-arabic" dir="rtl">{part.description_ar}</p>}
      <div className="smart-result-codes">
        <span className="code-cell"><ScanBarcode size={12} /> {t('sapNumber')}: {part.sap_material_number}</span>
        <span className="code-cell"><ScanBarcode size={12} /> {t('partNumber')}: {part.part_number}</span>
        {part.machine_code && <span className="code-cell"><Wrench size={12} /> {t('equipmentDetails')}: {part.machine_code}</span>}
      </div>
    </div>
    <div className="smart-result-side">
      <div className="smart-result-stock">
        <Boxes size={14} />
        <strong className={isLow ? 'quantity-cell is-low' : 'quantity-cell'}>{part.quantity}</strong>
        <span>{t('quantity')}</span>
      </div>
      <div className="smart-result-location"><MapPin size={14} /> {part.bin_location}</div>
      <div className="smart-result-prices">
        <span><BadgeDollarSign size={13} /> {t('unitPriceUsd')}: {Number(part.unit_price_usd).toLocaleString(locale, { maximumFractionDigits: 2 })}</span>
        <span>{t('unitPriceYer')}: {Number(part.unit_price_yer).toLocaleString(locale, { maximumFractionDigits: 0 })}</span>
      </div>
    </div>
  </article>;
}
