import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertCircle, ArrowDownAZ, ArrowUpAZ, CalendarClock, Check, ChevronLeft, ChevronRight, ChevronsUpDown, ClipboardList, Pencil, Plus, Search, ShoppingCart, Trash2, Truck, X } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import type { Database } from '@/lib/database.types';
import {
  PURCHASE_STATUSES,
  createPurchaseOrder,
  deletePurchaseOrder,
  listPurchaseOrders,
  listVendors,
  updatePurchaseOrder,
  updatePurchaseOrderStatus,
  type PurchaseOrderOrder,
  type PurchaseStatus,
} from './data/purchaseOrders';
import { useAuth } from '@/auth/AuthContext';
import { emptyPurchaseOrderForm, toPurchaseOrderInsert, validatePurchaseOrderForm, type PurchaseOrderFormErrors, type PurchaseOrderFormValues } from './purchaseOrderForm';

type PurchaseOrder = Database['public']['Tables']['purchase_orders']['Row'];
type ModalMode = 'form' | 'details' | 'delete' | null;

const STATUS_INDEX = Object.fromEntries(PURCHASE_STATUSES.map((status, index) => [status, index])) as Record<PurchaseStatus, number>;
const PAGE_SIZE = 25;

export default function PurchaseTrackingPage() {
  const { t } = useI18n();
  const { permissions } = useAuth();
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [vendors, setVendors] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState({ search: '', status: '' as PurchaseStatus | '', vendor: '' });
  const [order, setOrder] = useState<PurchaseOrderOrder>({ column: 'request_date', ascending: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [modal, setModal] = useState<ModalMode>(null);
  const [editing, setEditing] = useState<PurchaseOrder | null>(null);
  const [selected, setSelected] = useState<PurchaseOrder | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await listPurchaseOrders({ ...filters, status: filters.status || undefined, vendor: filters.vendor || undefined }, page, PAGE_SIZE, order);
      setOrders(result.data);
      setTotal(result.count);
    } catch {
      setError(t('unableToLoadPurchases'));
    } finally {
      setLoading(false);
    }
  }, [filters, order, page, t]);

  useEffect(() => { void loadOrders(); }, [loadOrders]);

  useEffect(() => {
    let active = true;
    listVendors().then((values) => { if (active) setVendors(values); }).catch(() => { /* filter is optional */ });
    return () => { active = false; };
  }, []);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(filters.search || filters.status || filters.vendor);
  const start = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const end = Math.min((page + 1) * PAGE_SIZE, total);

  const updateFilter = (key: keyof typeof filters, value: string) => {
    setPage(0);
    setStatusMessage('');
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const clearFilters = () => { setPage(0); setFilters({ search: '', status: '', vendor: '' }); };
  const sortBy = (column: PurchaseOrderOrder['column']) => { setPage(0); setOrder((current) => current.column === column ? { column, ascending: !current.ascending } : { column, ascending: true }); };

  const openCreate = () => { if (!permissions.canAdd) { setError(t('permissionDenied')); return; } setStatusMessage(''); setEditing(null); setModal('form'); };
  const openEdit = (purchase: PurchaseOrder) => { if (!permissions.canEdit) { setError(t('permissionDenied')); return; } setStatusMessage(''); setEditing(purchase); setModal('form'); };
  const openDetails = (purchase: PurchaseOrder) => { setSelected(purchase); setModal('details'); };
  const openDelete = (purchase: PurchaseOrder) => { if (!permissions.canDelete) { setError(t('permissionDenied')); return; } setSelected(purchase); setError(''); setModal('delete'); };
  const closeModal = () => { if (!deleting) setModal(null); };

  const handleDelete = async () => {
    if (!selected) return;
    setDeleting(true);
    setError('');
    try {
      await deletePurchaseOrder(selected.id);
      setModal(null);
      setStatusMessage(t('purchaseDeleted'));
      if (orders.length === 1 && page > 0) setPage((current) => current - 1);
      else await loadOrders();
    } catch {
      setError(t('operationFailed'));
    } finally {
      setDeleting(false);
    }
  };

  const advanceStatus = async (purchase: PurchaseOrder, status: PurchaseStatus) => {
    if (purchase.status === status) return;
    if (!permissions.canEdit) { setError(t('permissionDenied')); return; }
    try {
      await updatePurchaseOrderStatus(purchase.id, status);
      await loadOrders();
    } catch {
      setError(t('operationFailed'));
    }
  };

  return <section className="purchase-tracking-page">
    <div className="purchase-tracking-heading"><div><span className="section-eyebrow">{t('purchaseTrackingEyebrow')}</span><h1>{t('purchaseTracking')}</h1><p>{t('purchaseTrackingDescription')}</p></div>{permissions.canAdd && <button className="primary-action" onClick={openCreate}><Plus size={17} /> {t('newPurchaseOrder')}</button>}</div>
    <div className="parts-toolbar"><label className="parts-search"><Search size={17} /><input value={filters.search} onChange={(event) => updateFilter('search', event.target.value)} placeholder={t('purchaseSearchPlaceholder')} aria-label={t('search')} /></label><select className="parts-select" value={filters.status} onChange={(event) => updateFilter('status', event.target.value)} aria-label={t('status')}><option value="">{t('statusAll')}</option>{PURCHASE_STATUSES.map((value) => <option key={value} value={value}>{statusLabel(value, t)}</option>)}</select><select className="parts-select" value={filters.vendor} onChange={(event) => updateFilter('vendor', event.target.value)} aria-label={t('vendor')}><option value="">{t('vendorAll')}</option>{vendors.map((value) => <option key={value} value={value}>{value}</option>)}</select>{hasFilters && <button className="clear-filters" onClick={clearFilters}><X size={15} /> {t('clearFilters')}</button>}</div>
    {statusMessage && <div className="inline-status">{statusMessage}</div>}
    {error && <div className="inline-error"><AlertCircle size={17} /> <span>{error}</span><button onClick={() => void loadOrders()}>{t('tryAgain')}</button></div>}
    <div className="parts-table-card"><div className="parts-table-summary"><span>{total.toLocaleString()} {t('purchaseTotalCount')}</span><span>{hasFilters ? t('filter') : ''}</span></div><div className="parts-table-scroll"><table className="parts-table"><thead><tr><SortHeader label={t('indentNumber')} column="indent_number" order={order} onSort={sortBy} /><SortHeader label={t('spNumber')} column="sp_number" order={order} onSort={sortBy} /><th>{t('materialNumber')}</th><SortHeader label={t('vendor')} column="vendor" order={order} onSort={sortBy} /><th>{t('requiredPartsDescription')}</th><SortHeader label={t('quantity')} column="quantity" order={order} onSort={sortBy} /><SortHeader label={t('requestDate')} column="request_date" order={order} onSort={sortBy} /><SortHeader label={t('expectedArrival')} column="expected_arrival_date" order={order} onSort={sortBy} /><SortHeader label={t('status')} column="status" order={order} onSort={sortBy} /><th>{t('actions')}</th></tr></thead><tbody>{loading ? <LoadingRows /> : orders.length ? orders.map((purchase) => <OrderRow key={purchase.id} purchase={purchase} t={t} onView={openDetails} onEdit={openEdit} onDelete={openDelete} canEdit={permissions.canEdit} canDelete={permissions.canDelete} />) : <tr><td colSpan={10}><div className="table-empty"><ShoppingCart size={31} /><strong>{t('noPurchaseOrders')}</strong><span>{t('noPurchaseOrdersDescription')}</span>{hasFilters && <button onClick={clearFilters}>{t('clearFilters')}</button>}</div></td></tr>}</tbody></table></div><div className="parts-pagination"><span>{t('showing')} {start}–{end} {t('of')} {total}</span><div><button disabled={page === 0 || loading} onClick={() => setPage((current) => current - 1)} aria-label={t('previousPage')}><ChevronLeft size={17} /></button><strong>{page + 1} <small>/ {totalPages}</small></strong><button disabled={page >= totalPages - 1 || loading} onClick={() => setPage((current) => current + 1)} aria-label={t('nextPage')}><ChevronRight size={17} /></button></div></div></div>
    {modal === 'form' ? <OrderFormModal existing={editing} t={t} onClose={closeModal} onSaved={(message) => { setModal(null); setStatusMessage(message); void loadOrders(); }} /> : null}
    {modal === 'details' && selected ? <TimelineModal purchase={selected} t={t} onStatus={(status) => { void advanceStatus(selected, status); }} onClose={closeModal} /> : null}
    {modal === 'delete' && selected ? <DeleteModal purchase={selected} deleting={deleting} t={t} onConfirm={() => void handleDelete()} onClose={closeModal} /> : null}
  </section>;
}

function statusLabel(value: PurchaseStatus, t: ReturnType<typeof useI18n>['t']) { const keys: Record<PurchaseStatus, 'statusWaitingRfq' | 'statusQuotationReceived' | 'statusApproved' | 'statusOrdered' | 'statusShipped' | 'statusReceived'> = { waiting_rfq: 'statusWaitingRfq', quotation_received: 'statusQuotationReceived', approved: 'statusApproved', ordered: 'statusOrdered', shipped: 'statusShipped', received: 'statusReceived' }; return t(keys[value]); }

type SortHeaderProps = { label: string; column: PurchaseOrderOrder['column']; order: PurchaseOrderOrder; onSort: (column: PurchaseOrderOrder['column']) => void };
function SortHeader({ label, column, order, onSort }: SortHeaderProps) { const active = order.column === column; return <th><button className="sort-button" onClick={() => onSort(column)}>{label}{active ? order.ascending ? <ArrowUpAZ size={14} /> : <ArrowDownAZ size={14} /> : <ChevronsUpDown size={14} />}</button></th>; }

type OrderRowProps = { purchase: PurchaseOrder; t: ReturnType<typeof useI18n>['t']; onView: (purchase: PurchaseOrder) => void; onEdit: (purchase: PurchaseOrder) => void; onDelete: (purchase: PurchaseOrder) => void; canEdit: boolean; canDelete: boolean };
function OrderRow({ purchase, t, onView, onEdit, onDelete, canEdit, canDelete }: OrderRowProps) {
  return <tr>
    <td><span className="code-cell">{purchase.indent_number}</span></td>
    <td><span className="code-cell">{purchase.sp_number}</span></td>
    <td><span className="code-cell">{purchase.material_number || '—'}</span></td>
    <td><strong>{purchase.vendor || '—'}</strong></td>
    <td><span className="purchase-description-cell">{purchase.required_parts_description || '—'}</span></td>
    <td><strong className="quantity-cell">{purchase.quantity}</strong></td>
    <td>{formatDate(purchase.request_date)}</td>
    <td>{purchase.expected_arrival_date ? formatDate(purchase.expected_arrival_date) : '—'}</td>
    <td><span className={`purchase-status-pill purchase-status-${purchase.status}`}>{statusLabel(purchase.status, t)}</span></td>
    <td><div className="row-actions"><button onClick={() => onView(purchase)} aria-label={t('viewTimeline')} title={t('viewTimeline')}><ClipboardList size={16} /></button>{canEdit && <button onClick={() => onEdit(purchase)} aria-label={t('editPurchase')} title={t('editPurchase')}><Pencil size={16} /></button>}{canDelete && <button className="danger-action" onClick={() => onDelete(purchase)} aria-label={t('deletePurchase')} title={t('deletePurchase')}><Trash2 size={16} /></button>}</div></td>
  </tr>;
}

function LoadingRows() { return <>{Array.from({ length: 6 }, (_, index) => <tr className="loading-row" key={index}>{Array.from({ length: 10 }, (_, cell) => <td key={cell}><span /></td>)}</tr>)}</>; }

function formatDate(value: string): string {
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
}

type ModalBaseProps = { t: ReturnType<typeof useI18n>['t']; onClose: () => void };

type ModalProps = ModalBaseProps & { title: string; children: ReactNode };
function Modal({ title, t, children, onClose }: ModalProps) { return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="modal-card" role="dialog" aria-modal="true" aria-label={title}><div className="modal-header"><h2>{title}</h2><button onClick={onClose} aria-label={t('cancel')}><X size={18} /></button></div>{children}</div></div>; }

type OrderFormModalProps = ModalBaseProps & { existing: PurchaseOrder | null; onSaved: (message: string) => void };
function OrderFormModal({ existing, t, onSaved, onClose }: OrderFormModalProps) {
  const [values, setValues] = useState<PurchaseOrderFormValues>(() => existing ? {
    indent_number: existing.indent_number,
    sp_number: existing.sp_number,
    material_number: existing.material_number ?? '',
    vendor: existing.vendor ?? '',
    required_parts_description: existing.required_parts_description ?? '',
    quantity: String(existing.quantity),
    request_date: existing.request_date,
    expected_arrival_date: existing.expected_arrival_date ?? '',
    status: existing.status,
  } : emptyPurchaseOrderForm);
  const [errors, setErrors] = useState<PurchaseOrderFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const messages = useMemo(() => ({ required: t('validationRequired'), invalidQuantity: t('purchaseInvalidQuantity'), invalidDate: t('purchaseInvalidDate') }), [t]);

  const setField = (key: keyof PurchaseOrderFormValues, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const submit = async () => {
    const nextErrors = validatePurchaseOrderForm(values, messages);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).some((key) => nextErrors[key as keyof PurchaseOrderFormErrors])) return;
    setSubmitting(true);
    setFormError('');
    try {
      if (existing) await updatePurchaseOrder(existing.id, toPurchaseOrderInsert(values));
      else await createPurchaseOrder(toPurchaseOrderInsert(values));
      onSaved(t('purchaseSaved'));
    } catch {
      setFormError(t('operationFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return <Modal title={existing ? t('editPurchaseTitle') : t('newPurchaseTitle')} t={t} onClose={onClose}>
    <div className="part-form">
      <div className="form-grid">
        <Field label={t('indentNumber')} error={errors.indent_number}><input value={values.indent_number} onChange={(event) => setField('indent_number', event.target.value)} aria-invalid={Boolean(errors.indent_number)} placeholder="IND-2026-001" /></Field>
        <Field label={t('spNumber')} error={errors.sp_number}><input value={values.sp_number} onChange={(event) => setField('sp_number', event.target.value)} aria-invalid={Boolean(errors.sp_number)} placeholder="SP-001" /></Field>
        <Field label={`${t('materialNumber')} (${t('optional')})`} error={errors.material_number}><input value={values.material_number} onChange={(event) => setField('material_number', event.target.value)} aria-invalid={Boolean(errors.material_number)} /></Field>
        <Field label={`${t('vendor')} (${t('optional')})`} error={errors.vendor}><input value={values.vendor} onChange={(event) => setField('vendor', event.target.value)} aria-invalid={Boolean(errors.vendor)} /></Field>
        <div className="form-field form-field-wide"><span>{t('requiredPartsDescription')}</span><textarea value={values.required_parts_description} onChange={(event) => setField('required_parts_description', event.target.value)} rows={3} /></div>
        <Field label={t('quantity')} error={errors.quantity}><input type="number" min={1} value={values.quantity} onChange={(event) => setField('quantity', event.target.value)} aria-invalid={Boolean(errors.quantity)} /></Field>
        <Field label={t('status')}><select value={values.status} onChange={(event) => setField('status', event.target.value)}>{PURCHASE_STATUSES.map((value) => <option key={value} value={value}>{statusLabel(value, t)}</option>)}</select></Field>
        <Field label={t('requestDate')} error={errors.request_date}><input type="date" value={values.request_date} onChange={(event) => setField('request_date', event.target.value)} aria-invalid={Boolean(errors.request_date)} /></Field>
        <Field label={t('expectedArrival')} error={errors.expected_arrival_date}><input type="date" value={values.expected_arrival_date} onChange={(event) => setField('expected_arrival_date', event.target.value)} aria-invalid={Boolean(errors.expected_arrival_date)} /></Field>
      </div>
      {formError && <div className="modal-error"><AlertCircle size={16} /> {formError}</div>}
    </div>
    <div className="modal-actions"><button className="secondary-action" onClick={onClose} disabled={submitting}>{t('cancel')}</button><button className="primary-action" onClick={() => void submit()} disabled={submitting}>{submitting ? t('saving') : existing ? t('savePart') : t('createPurchase')}</button></div>
  </Modal>;
}

type FieldProps = { label: string; error?: string; children: ReactNode };
function Field({ label, error, children }: FieldProps) { return <div className="form-field"><span>{label}</span>{children}{error ? <em className="field-error">{error}</em> : null}</div>; }

type TimelineModalProps = ModalBaseProps & { purchase: PurchaseOrder; onStatus: (status: PurchaseStatus) => void };
function TimelineModal({ purchase, t, onStatus, onClose }: TimelineModalProps) {
  const currentIndex = STATUS_INDEX[purchase.status];
  return <Modal title={t('purchaseTimelineTitle')} t={t} onClose={onClose}>
    <div className="timeline-content">
      <div className="timeline-summary">
        <div className="timeline-summary-ids">
          <span className="code-cell">{purchase.indent_number}</span>
          <span className="code-cell">{purchase.sp_number}</span>
          {purchase.material_number && <span className="code-cell">{purchase.material_number}</span>}
        </div>
        <span className={`purchase-status-pill purchase-status-${purchase.status}`}>{statusLabel(purchase.status, t)}</span>
      </div>
      <div className="timeline-details">
        <DetailItem label={t('vendor')} value={purchase.vendor || '—'} />
        <DetailItem label={t('quantity')} value={String(purchase.quantity)} />
        <DetailItem label={t('requestDate')} value={formatDate(purchase.request_date)} />
        <DetailItem label={t('expectedArrival')} value={purchase.expected_arrival_date ? formatDate(purchase.expected_arrival_date) : '—'} />
      </div>
      <div className="timeline-description" dir="auto"><span>{t('requiredPartsDescription')}</span><p>{purchase.required_parts_description || '—'}</p></div>
      <ol className="status-timeline">
        {PURCHASE_STATUSES.map((status, index) => {
          const done = index < currentIndex;
          const active = index === currentIndex;
          return <li key={status} className={done ? 'is-done' : active ? 'is-active' : ''}>
            <span className="status-timeline-marker">{done ? <Check size={13} /> : active ? <Truck size={13} className={status === 'received' ? undefined : 'spin'} style={status === 'received' ? undefined : { animationDuration: '3s' }} /> : null}</span>
            <div className="status-timeline-copy">
              <strong>{statusLabel(status, t)}</strong>
              {active && <span>{t('statusCurrentStage')}</span>}
            </div>
          </li>;
        })}
      </ol>
      <div className="timeline-status-picker">
        <CalendarClock size={16} />
        <select value={purchase.status} onChange={(event) => onStatus(event.target.value as PurchaseStatus)} aria-label={t('status')}>
          {PURCHASE_STATUSES.map((value) => <option key={value} value={value}>{statusLabel(value, t)}</option>)}
        </select>
      </div>
    </div>
    <div className="modal-actions"><button className="secondary-action" onClick={onClose}>{t('close')}</button></div>
  </Modal>;
}

function DetailItem({ label, value }: { label: string; value: string }) { return <div className="detail-item"><span>{label}</span><strong>{value}</strong></div>; }

type DeleteModalProps = ModalBaseProps & { purchase: PurchaseOrder; deleting: boolean; onConfirm: () => void };
function DeleteModal({ purchase, deleting, t, onConfirm, onClose }: DeleteModalProps) { return <Modal title={t('deletePurchaseTitle')} t={t} onClose={onClose}><div className="delete-content"><div className="delete-icon"><Trash2 size={21} /></div><p>{t('deletePurchaseDescription')}</p><strong>{purchase.indent_number}</strong></div><div className="modal-actions"><button className="secondary-action" onClick={onClose}>{t('cancel')}</button><button className="danger-button" onClick={onConfirm} disabled={deleting}><Trash2 size={15} /> {deleting ? t('deleting') : t('confirmDeletePurchase')}</button></div></Modal>; }
