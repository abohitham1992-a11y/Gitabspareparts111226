import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AlertCircle, ArrowDownAZ, ArrowUpAZ, ChevronLeft, ChevronRight, ChevronsUpDown, Eye, ImageOff, LayoutGrid, List as ListIcon, Package, Pencil, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import type { Database } from '@/lib/database.types';
import PartFormPage from './PartFormPage';
import { criticalityValues } from './partForm';
import { deleteSparePart, listSpareParts, SPARE_PARTS_PAGE_SIZE, type SparePartOrder } from './data/spareParts';
import { useAuth } from '@/auth/AuthContext';

type SparePart = Database['public']['Tables']['spare_parts']['Row'];
type Criticality = SparePart['criticality'];
type ModalMode = 'details' | 'delete' | null;
type PageMode = { kind: 'list' } | { kind: 'create' } | { kind: 'edit'; partId: string };
type PartViewMode = 'cards' | 'list';

type PartActionProps = {
  t: ReturnType<typeof useI18n>['t'];
  onView: (part: SparePart) => void;
  onEdit: (part: SparePart) => void;
  onDelete: (part: SparePart) => void;
  canEdit: boolean;
  canDelete: boolean;
};

export default function SparePartsPage() {
  const { t } = useI18n();
  const { permissions } = useAuth();
  const [parts, setParts] = useState<SparePart[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState({ search: '', criticality: '' as Criticality | '', warehouse: '' });
  const [order, setOrder] = useState<SparePartOrder>({ column: 'part_name_en', ascending: true });
  const [viewMode, setViewMode] = useState<PartViewMode>('list');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [modal, setModal] = useState<ModalMode>(null);
  const [pageMode, setPageMode] = useState<PageMode>({ kind: 'list' });
  const [selectedPart, setSelectedPart] = useState<SparePart | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadParts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await listSpareParts({ ...filters, criticality: filters.criticality || undefined }, page, SPARE_PARTS_PAGE_SIZE, order);
      setParts(result.data);
      setTotal(result.count);
    } catch {
      setError(t('unableToLoadParts'));
    } finally {
      setLoading(false);
    }
  }, [filters, order, page, t]);

  useEffect(() => { void loadParts(); }, [loadParts]);

  const totalPages = Math.max(1, Math.ceil(total / SPARE_PARTS_PAGE_SIZE));
  const hasFilters = Boolean(filters.search || filters.criticality || filters.warehouse);
  const start = total === 0 ? 0 : page * SPARE_PARTS_PAGE_SIZE + 1;
  const end = Math.min((page + 1) * SPARE_PARTS_PAGE_SIZE, total);

  const updateFilter = (key: keyof typeof filters, value: string) => {
    setPage(0);
    setStatusMessage('');
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const clearFilters = () => { setPage(0); setFilters({ search: '', criticality: '', warehouse: '' }); };
  const sortBy = (column: SparePartOrder['column']) => { setPage(0); setOrder((current) => current.column === column ? { column, ascending: !current.ascending } : { column, ascending: true }); };

  const openCreate = () => { if (!permissions.canAdd) { setError(t('permissionDenied')); return; } setStatusMessage(''); setPageMode({ kind: 'create' }); };
  const openEdit = (part: SparePart) => { if (!permissions.canEdit) { setError(t('permissionDenied')); return; } setStatusMessage(''); setPageMode({ kind: 'edit', partId: part.id }); };
  const openDetails = (part: SparePart) => { setSelectedPart(part); setModal('details'); };
  const openDelete = (part: SparePart) => { if (!permissions.canDelete) { setError(t('permissionDenied')); return; } setSelectedPart(part); setError(''); setModal('delete'); };
  const closeModal = () => { if (!deleting) setModal(null); };

  const handleDelete = async () => {
    if (!selectedPart) return;
    setDeleting(true);
    setError('');
    try {
      await deleteSparePart(selectedPart.id);
      setModal(null);
      setStatusMessage(t('partDeleted'));
      if (parts.length === 1 && page > 0) setPage((current) => current - 1);
      else await loadParts();
    } catch {
      setError(t('operationFailed'));
    } finally {
      setDeleting(false);
    }
  };

  if (pageMode.kind !== 'list') {
    return <PartFormPage
      partId={pageMode.kind === 'edit' ? pageMode.partId : null}
      onDone={() => { setPageMode({ kind: 'list' }); setStatusMessage(t('partSaved')); void loadParts(); }}
      onCancel={() => setPageMode({ kind: 'list' })}
    />;
  }

  const actionProps: PartActionProps = { t, onView: openDetails, onEdit: openEdit, onDelete: openDelete, canEdit: permissions.canEdit, canDelete: permissions.canDelete };

  return <section className="spare-parts-page">
    <div className="spare-parts-heading"><div><span className="section-eyebrow">{t('partsCatalog')}</span><h1>{t('partsCatalog')}</h1><p>{t('partsCatalogDescription')}</p></div>{permissions.canAdd && <button className="primary-action" onClick={openCreate}><Plus size={17} /> {t('addNewPart')}</button>}</div>
    <div className="parts-toolbar"><label className="parts-search"><Search size={17} /><input value={filters.search} onChange={(event) => updateFilter('search', event.target.value)} placeholder={t('searchParts')} aria-label={t('searchParts')} /></label><div className="filter-control"><SlidersHorizontal size={16} /><span>{t('filter')}</span></div><select className="parts-select" value={filters.criticality} onChange={(event) => updateFilter('criticality', event.target.value)} aria-label={t('criticality')}><option value="">{t('criticalityAll')}</option>{criticalityValues.map((value) => <option key={value} value={value}>{criticalityLabel(value, t)}</option>)}</select><input className="warehouse-input" value={filters.warehouse} onChange={(event) => updateFilter('warehouse', event.target.value)} placeholder={t('warehouseFilter')} aria-label={t('warehouseFilter')} />{hasFilters && <button className="clear-filters" onClick={clearFilters}><X size={15} /> {t('clearFilters')}</button>}</div>
    {statusMessage && <div className="inline-status">{statusMessage}</div>}
    {error && <div className="inline-error"><AlertCircle size={17} /> <span>{error}</span><button onClick={() => void loadParts()}>{t('tryAgain')}</button></div>}
    <div className="parts-table-card">
      <div className="parts-table-summary"><div className="parts-summary-copy"><span>{total.toLocaleString()} {t('totalParts')}</span><span>{hasFilters ? t('filter') : ''}</span></div><ViewToggle mode={viewMode} onChange={setViewMode} t={t} /></div>
      {loading ? viewMode === 'cards' ? <CardLoadingGrid /> : <div className="parts-table-scroll"><table className="parts-table"><thead><tr><th>{t('tableImage')}</th><th>{t('partName')}</th><th>{t('sapNumber')}</th><th>{t('partNumber')}</th><th>{t('quantity')}</th><th>{t('criticality')}</th><th>{t('location')}</th><th>{t('actions')}</th></tr></thead><tbody><LoadingRows /></tbody></table></div> : parts.length ? viewMode === 'cards' ? <PartCardGrid parts={parts} {...actionProps} /> : <div className="parts-table-scroll"><table className="parts-table"><thead><tr><th>{t('tableImage')}</th><SortHeader label={t('partName')} column="part_name_en" order={order} onSort={sortBy} /><SortHeader label={t('sapNumber')} column="sap_material_number" order={order} onSort={sortBy} /><SortHeader label={t('partNumber')} column="part_number" order={order} onSort={sortBy} /><SortHeader label={t('quantity')} column="quantity" order={order} onSort={sortBy} /><SortHeader label={t('criticality')} column="criticality" order={order} onSort={sortBy} /><SortHeader label={t('location')} column="warehouse" order={order} onSort={sortBy} /><th>{t('actions')}</th></tr></thead><tbody>{parts.map((part) => <PartRow key={part.id} part={part} {...actionProps} />)}</tbody></table></div> : <EmptyPartsState hasFilters={hasFilters} clearFilters={clearFilters} t={t} />}
      <div className="parts-pagination"><span>{t('showing')} {start}–{end} {t('of')} {total}</span><div><button disabled={page === 0 || loading} onClick={() => setPage((current) => current - 1)} aria-label={t('previousPage')}><ChevronLeft size={17} /></button><strong>{page + 1} <small>/ {totalPages}</small></strong><button disabled={page >= totalPages - 1 || loading} onClick={() => setPage((current) => current + 1)} aria-label={t('nextPage')}><ChevronRight size={17} /></button></div></div>
    </div>
    {modal === 'details' && selectedPart ? <DetailsModal part={selectedPart} t={t} onClose={closeModal} /> : null}
    {modal === 'delete' && selectedPart ? <DeleteModal part={selectedPart} deleting={deleting} error={error} t={t} onConfirm={() => void handleDelete()} onClose={closeModal} /> : null}
  </section>;
}

type ViewToggleProps = { mode: PartViewMode; onChange: (mode: PartViewMode) => void; t: ReturnType<typeof useI18n>['t'] };
function ViewToggle({ mode, onChange, t }: ViewToggleProps) {
  return <div className="view-toggle" role="group" aria-label={t('viewMode')}>
    <button type="button" className={mode === 'cards' ? 'is-active' : ''} onClick={() => onChange('cards')} aria-pressed={mode === 'cards'} title={t('cardView')}><LayoutGrid size={15} /><span>{t('cardView')}</span></button>
    <button type="button" className={mode === 'list' ? 'is-active' : ''} onClick={() => onChange('list')} aria-pressed={mode === 'list'} title={t('listView')}><ListIcon size={15} /><span>{t('listView')}</span></button>
  </div>;
}

function EmptyPartsState({ hasFilters, clearFilters, t }: { hasFilters: boolean; clearFilters: () => void; t: ReturnType<typeof useI18n>['t'] }) {
  return <div className="table-empty"><Package size={31} /><strong>{t('noSpareParts')}</strong><span>{t('noSparePartsDescription')}</span>{hasFilters && <button onClick={clearFilters}>{t('clearFilters')}</button>}</div>;
}

function CardLoadingGrid() {
  return <div className="inventory-card-grid">{Array.from({ length: 6 }, (_, index) => <div className="inventory-part-card skeleton-inventory-card" key={index}><span /><span /><span /></div>)}</div>;
}

type SortHeaderProps = { label: string; column: SparePartOrder['column']; order: SparePartOrder; onSort: (column: SparePartOrder['column']) => void };
function SortHeader({ label, column, order, onSort }: SortHeaderProps) { const active = order.column === column; return <th><button className="sort-button" onClick={() => onSort(column)}>{label}{active ? order.ascending ? <ArrowUpAZ size={14} /> : <ArrowDownAZ size={14} /> : <ChevronsUpDown size={14} />}</button></th>; }

function PartRow({ part, t, onView, onEdit, onDelete, canEdit, canDelete }: PartActionProps & { part: SparePart }) { return <tr><td><div className="part-image">{part.image_url ? <img src={part.image_url} alt={part.part_name_en} /> : <ImageOff size={19} />}</div></td><td><div className="table-part-name"><strong>{part.part_name_en}</strong><span>{part.manufacturer}</span></div></td><td><span className="code-cell">{part.sap_material_number}</span></td><td><span className="code-cell">{part.part_number}</span></td><td><strong className={part.quantity <= part.minimum_stock ? 'quantity-cell is-low' : 'quantity-cell'}>{part.quantity}</strong></td><td><span className={`criticality-pill criticality-${part.criticality}`}>{criticalityLabel(part.criticality, t)}</span></td><td><div className="location-cell"><strong>{part.bin_location || '—'}</strong></div></td><td><PartActions part={part} t={t} onView={onView} onEdit={onEdit} onDelete={onDelete} canEdit={canEdit} canDelete={canDelete} /></td></tr>; }

function PartCardGrid({ parts, ...actionProps }: { parts: SparePart[] } & PartActionProps) { return <div className="inventory-card-grid">{parts.map((part) => <PartCard key={part.id} part={part} {...actionProps} />)}</div>; }

function PartCard({ part, t, onView, onEdit, onDelete, canEdit, canDelete }: PartActionProps & { part: SparePart }) {
  return <article className="inventory-part-card">
    <div className="inventory-part-card-header"><div className="inventory-part-card-image">{part.image_url ? <img src={part.image_url} alt={part.part_name_en} /> : <ImageOff size={25} />}</div><div className="inventory-part-card-status"><span className={`criticality-pill criticality-${part.criticality}`}>{criticalityLabel(part.criticality, t)}</span><strong className={part.quantity <= part.minimum_stock ? 'quantity-cell is-low' : 'quantity-cell'}>{part.quantity}</strong><small>{t('quantity')}</small></div></div>
    <div className="inventory-part-card-title"><span>{part.manufacturer || '—'}</span><h3>{part.part_name_en}</h3></div>
    {part.description_ar && <p className="inventory-part-card-description" dir="rtl">{part.description_ar}</p>}
    <div className="inventory-part-card-codes"><span className="code-cell">{part.sap_material_number}</span><span className="code-cell">{part.part_number}</span></div>
    <div className="inventory-part-card-meta"><div><span>{t('location')}</span><strong>{part.bin_location || '—'}</strong></div><div><span>{t('minimumStock')}</span><strong>{part.minimum_stock}</strong></div></div>
    <div className="inventory-part-card-meta inventory-part-card-meta-extra"><div><span>{t('unitPriceUsd')}</span><strong>${part.unit_price_usd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div><div><span>{t('unitPriceYer')}</span><strong>{part.unit_price_yer.toLocaleString()} {t('currencyYer')}</strong></div></div>
    <div className="inventory-part-card-meta inventory-part-card-meta-extra"><div><span>{t('equipmentDetails')}</span><strong>{[part.machine_code, part.equipment_number].filter(Boolean).join(' / ') || '—'}</strong></div></div>
    <PartActions part={part} t={t} onView={onView} onEdit={onEdit} onDelete={onDelete} canEdit={canEdit} canDelete={canDelete} />
  </article>;
}

function PartActions({ part, t, onView, onEdit, onDelete, canEdit, canDelete }: PartActionProps & { part: SparePart }) { return <div className="row-actions"><button onClick={() => onView(part)} aria-label={t('viewDetails')} title={t('viewDetails')}><Eye size={16} /></button>{canEdit && <button onClick={() => onEdit(part)} aria-label={t('editPart')} title={t('editPart')}><Pencil size={16} /></button>}{canDelete && <button className="danger-action" onClick={() => onDelete(part)} aria-label={t('deletePart')} title={t('deletePart')}><Trash2 size={16} /></button>}</div>; }

function LoadingRows() { return <>{Array.from({ length: 6 }, (_, index) => <tr className="loading-row" key={index}>{Array.from({ length: 8 }, (_, cell) => <td key={cell}><span /></td>)}</tr>)}</>; }

function criticalityLabel(value: Criticality, t: ReturnType<typeof useI18n>['t']) { const keys: Record<Criticality, 'criticalityLow' | 'criticalityNormal' | 'criticalityHigh' | 'criticalityCritical'> = { low: 'criticalityLow', normal: 'criticalityNormal', high: 'criticalityHigh', critical: 'criticalityCritical' }; return t(keys[value]); }

type ModalBaseProps = { t: ReturnType<typeof useI18n>['t']; onClose: () => void };

type ModalProps = ModalBaseProps & { title: string; children: ReactNode };
function Modal({ title, t, children, onClose }: ModalProps) { return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="modal-card" role="dialog" aria-modal="true" aria-label={title}><div className="modal-header"><h2>{title}</h2><button onClick={onClose} aria-label={t('cancel')}><X size={18} /></button></div>{children}</div></div>; }

type DetailsModalProps = ModalBaseProps & { part: SparePart };
function DetailsModal({ part, t, onClose }: DetailsModalProps) { return <Modal title={t('partDetails')} t={t} onClose={onClose}><div className="details-content"><div className="details-hero"><div className="details-image">{part.image_url ? <img src={part.image_url} alt={part.part_name_en} /> : <ImageOff size={28} />}</div><div><span className="section-eyebrow">{part.manufacturer}</span><h3>{part.part_name_en}</h3><span className={`criticality-pill criticality-${part.criticality}`}>{criticalityLabel(part.criticality, t)}</span></div></div><div className="details-grid"><DetailItem label={t('partName')} value={part.part_name_en} /><DetailItem label={t('sapNumber')} value={part.sap_material_number} /><DetailItem label={t('partNumber')} value={part.part_number} /><DetailItem label={t('quantity')} value={String(part.quantity)} /><DetailItem label={t('minimumStock')} value={String(part.minimum_stock)} /><DetailItem label={t('criticality')} value={criticalityLabel(part.criticality, t)} /><DetailItem label={t('location')} value={part.bin_location || '—'} /><DetailItem label={t('unitPriceUsd')} value={`${part.unit_price_usd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} /><DetailItem label={t('unitPriceYer')} value={`${part.unit_price_yer.toLocaleString()} ${t('currencyYer')}`} /><DetailItem label={t('equipmentDetails')} value={[part.machine_code, part.equipment_number].filter(Boolean).join(' / ') || '—'} /></div>{part.description_ar && <p className="details-description" dir="rtl">{part.description_ar}</p>}</div><div className="modal-actions"><button className="secondary-action" onClick={onClose}>{t('cancel')}</button></div></Modal>; }

function DetailItem({ label, value }: { label: string; value: string }) { return <div className="detail-item"><span>{label}</span><strong>{value}</strong></div>; }

type DeleteModalProps = ModalBaseProps & { part: SparePart; deleting: boolean; error: string; onConfirm: () => void };
function DeleteModal({ part, deleting, error, t, onConfirm, onClose }: DeleteModalProps) { return <Modal title={t('deletePartTitle')} t={t} onClose={onClose}><div className="delete-content"><div className="delete-icon"><Trash2 size={21} /></div><p>{t('deletePartDescription')}</p><strong>{part.part_name_en}</strong></div>{error && <div className="modal-error"><AlertCircle size={16} /> {error}</div>}<div className="modal-actions"><button className="secondary-action" onClick={onClose}>{t('cancel')}</button><button className="danger-button" onClick={onConfirm} disabled={deleting}><Trash2 size={15} /> {deleting ? t('deleting') : t('confirmDelete')}</button></div></Modal>; }
