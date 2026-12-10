import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type RefObject } from 'react';
import { AlertCircle, ArrowLeft, ImageOff, Package, Upload, X } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import type { Database } from '@/lib/database.types';
import { getSparePart, createSparePart, updateSparePart, type SparePartInsert, type SparePartUpdate } from './data/spareParts';
import { getPartImageUrl, PartImageUploadError, uploadPartImage } from './data/partImages';
import {
  criticalityValues,
  emptyPartForm,
  isUniqueViolation,
  partFormToPayload,
  partToForm,
  validatePartForm,
  type PartFieldErrors,
  type PartFormValues,
} from './partForm';

type SparePart = Database['public']['Tables']['spare_parts']['Row'];
type Criticality = SparePart['criticality'];
type Translate = ReturnType<typeof useI18n>['t'];

type PartFormPageProps = {
  partId: string | null;
  onDone: (saved: SparePart) => void;
  onCancel: () => void;
};

export default function PartFormPage({ partId, onDone, onCancel }: PartFormPageProps) {
  const { t } = useI18n();
  const isEdit = Boolean(partId);

  const [form, setForm] = useState<PartFormValues>(emptyPartForm);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<PartFieldErrors>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    if (!partId) {
      setForm(emptyPartForm);
      setImagePreview(null);
      setFieldErrors({});
      setFormError('');
      return;
    }
    setLoading(true);
    setLoadError('');
    getSparePart(partId)
      .then(async (part) => {
        if (!active) return;
        if (!part) {
          setLoadError(t('unableToLoadParts'));
          return;
        }
        setForm(partToForm(part));
        setImagePreview(await getPartImageUrl(part.image_url));
      })
      .catch(() => {
        if (active) setLoadError(t('unableToLoadParts'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [partId, t]);

  const updateForm = (key: keyof PartFormValues, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    setFormError('');
    try {
      const path = await uploadPartImage(file);
      setForm((current) => ({ ...current, image_url: path }));
      setImagePreview(await getPartImageUrl(path));
    } catch (cause) {
      if (cause instanceof PartImageUploadError) {
        setFormError(t(cause.reason === 'invalidType' ? 'imageInvalidType' : cause.reason === 'tooLarge' ? 'imageTooLarge' : 'imageUploadFailed'));
      } else {
        setFormError(t('imageUploadFailed'));
      }
    } finally {
      setUploading(false);
    }
  };

  const removeImage = () => {
    setForm((current) => ({ ...current, image_url: '' }));
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    const errors = validatePartForm(form, { required: t('validationRequired'), nonNegative: t('validationNonNegative') });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      const payload = partFormToPayload(form);
      const saved = partId
        ? await updateSparePart(partId, payload as SparePartUpdate)
        : await createSparePart(payload as SparePartInsert);
      onDone(saved);
    } catch (cause) {
      if (isUniqueViolation(cause)) setFormError(t('duplicateIdentifier'));
      else setFormError(t('operationFailed'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <section className="part-form-page"><div className="part-form-loading"><Package size={30} /><span>{t('saving')}</span></div></section>;
  }

  if (loadError) {
    return <section className="part-form-page"><div className="inline-error"><AlertCircle size={17} /> <span>{loadError}</span><button onClick={onCancel}>{t('backToParts')}</button></div></section>;
  }

  return <section className="part-form-page">
    <div className="part-form-heading">
      <button className="back-link" onClick={onCancel}><ArrowLeft size={16} /> {t('backToParts')}</button>
      <div>
        <span className="section-eyebrow">{t('newPartPageEyebrow')}</span>
        <h1>{isEdit ? t('editPartPage') : t('newPartPage')}</h1>
        <p>{isEdit ? t('editPartPageDescription') : t('newPartPageDescription')}</p>
      </div>
    </div>
    <form className="part-form-card" onSubmit={handleSubmit} noValidate>
      <fieldset className="form-section">
        <legend>{t('formSectionIdentification')}</legend>
        <div className="form-grid">
          <ImageField imagePreview={imagePreview} uploading={uploading} hasImage={Boolean(form.image_url)} t={t} fileInputRef={fileInputRef} onFileChange={(event) => void handleFileChange(event)} onRemove={removeImage} onUrlChange={(value) => updateForm('image_url', value)} />
          <TextField label={t('partName')} value={form.part_name_en} error={fieldErrors.part_name_en} required onChange={(value) => updateForm('part_name_en', value)} />
          <TextField label={t('sapNumber')} value={form.sap_material_number} error={fieldErrors.sap_material_number} required onChange={(value) => updateForm('sap_material_number', value)} />
          <TextField label={t('partNumber')} value={form.part_number} error={fieldErrors.part_number} required onChange={(value) => updateForm('part_number', value)} />
          <TextField label={t('manufacturerCode')} value={form.manufacturer} error={fieldErrors.manufacturer} onChange={(value) => updateForm('manufacturer', value)} />
          <label className="form-field form-field-wide"><span>{t('descriptionArabic')}</span><textarea dir="rtl" value={form.description_ar} onChange={(event) => updateForm('description_ar', event.target.value)} rows={3} /></label>
        </div>
      </fieldset>
      <fieldset className="form-section">
        <legend>{t('formSectionStock')}</legend>
        <div className="form-grid">
          <NumberField label={t('quantity')} value={form.quantity} error={fieldErrors.quantity} onChange={(value) => updateForm('quantity', value)} />
          <NumberField label={t('minimumStock')} value={form.minimum_stock} error={fieldErrors.minimum_stock} onChange={(value) => updateForm('minimum_stock', value)} />
          <label className="form-field"><span>{t('criticality')}</span><select value={form.criticality} onChange={(event) => updateForm('criticality', event.target.value)}>{criticalityValues.map((value) => <option key={value} value={value}>{criticalityLabel(value, t)}</option>)}</select></label>
          <NumberField label={t('unitPriceUsd')} step="0.01" value={form.unit_price_usd} error={fieldErrors.unit_price_usd} onChange={(value) => updateForm('unit_price_usd', value)} />
          <NumberField label={t('unitPriceYer')} step="0.01" value={form.unit_price_yer} error={fieldErrors.unit_price_yer} onChange={(value) => updateForm('unit_price_yer', value)} />
        </div>
      </fieldset>
      <fieldset className="form-section">
        <legend>{t('formSectionLocation')}</legend>
        <div className="form-grid">
          <TextField label={t('storageLocation')} value={form.bin_location} error={fieldErrors.bin_location} onChange={(value) => updateForm('bin_location', value)} />
        </div>
      </fieldset>
      <fieldset className="form-section">
        <legend>{t('formSectionExtra')}</legend>
        <div className="form-grid">
          <TextField label={t('equipmentDetails')} value={form.machine_code} onChange={(value) => updateForm('machine_code', value)} />
        </div>
      </fieldset>
      {formError && <div className="modal-error"><AlertCircle size={16} /> {formError}</div>}
      <div className="part-form-actions">
        <button type="button" className="secondary-action" onClick={onCancel} disabled={saving || uploading}>{t('cancel')}</button>
        <button type="submit" className="primary-action" disabled={saving || uploading}>{saving ? t('saving') : isEdit ? t('savePart') : t('createPart')}</button>
      </div>
    </form>
  </section>;
}

function criticalityLabel(value: Criticality, t: Translate): string {
  const keys: Record<Criticality, 'criticalityLow' | 'criticalityNormal' | 'criticalityHigh' | 'criticalityCritical'> = { low: 'criticalityLow', normal: 'criticalityNormal', high: 'criticalityHigh', critical: 'criticalityCritical' };
  return t(keys[value]);
}

type ImageFieldProps = {
  imagePreview: string | null;
  uploading: boolean;
  hasImage: boolean;
  t: Translate;
  fileInputRef: RefObject<HTMLInputElement>;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onRemove: () => void;
  onUrlChange: (value: string) => void;
};

function ImageField({ imagePreview, uploading, hasImage, t, fileInputRef, onFileChange, onRemove, onUrlChange }: ImageFieldProps) {
  return <div className="image-field">
    <span>{t('partImage')}</span>
    <div className={`image-drop ${imagePreview ? 'has-image' : ''}`}>
      {imagePreview ? <img src={imagePreview} alt="" /> : <ImageOff size={26} />}
      {uploading && <div className="image-drop-overlay">{t('imageUploading')}</div>}
      {imagePreview && !uploading && <button type="button" className="image-remove" onClick={onRemove} aria-label={t('removeImage')}><X size={15} /></button>}
    </div>
    <div className="image-field-buttons">
      <button type="button" className="secondary-action" onClick={() => fileInputRef.current?.click()} disabled={uploading}><Upload size={15} /> {hasImage ? t('replaceImage') : t('uploadImage')}</button>
      <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onFileChange} />
    </div>
    <small>{t('imageUploadHint')}</small>
    <label className="form-field"><span>{t('imageUrlHint')}</span><input type="url" value={imagePreview && imagePreview.startsWith('http') ? imagePreview : ''} onChange={(event) => onUrlChange(event.target.value)} /></label>
  </div>;
}

type TextFieldProps = { label: string; value: string; error?: string; required?: boolean; onChange: (value: string) => void };
function TextField({ label, value, error, required, onChange }: TextFieldProps) {
  return <label className="form-field"><span>{label}{required ? ' *' : ''}</span><input value={value} aria-invalid={Boolean(error)} onChange={(event) => onChange(event.target.value)} />{error && <em className="field-error">{error}</em>}</label>;
}

type NumberFieldProps = { label: string; value: string; step?: string; error?: string; onChange: (value: string) => void };
function NumberField({ label, value, step, error, onChange }: NumberFieldProps) {
  return <label className="form-field"><span>{label}</span><input type="number" min="0" step={step} value={value} aria-invalid={Boolean(error)} onChange={(event) => onChange(event.target.value)} />{error && <em className="field-error">{error}</em>}</label>;
}
