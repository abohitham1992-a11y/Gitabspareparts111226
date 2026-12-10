import type { Database } from '@/lib/database.types';
import type { SparePartInsert, SparePartUpdate } from './data/spareParts';

type SparePart = Database['public']['Tables']['spare_parts']['Row'];
type Criticality = SparePart['criticality'];

export type PartFormValues = {
  sap_material_number: string;
  part_number: string;
  part_name_en: string;
  description_ar: string;
  manufacturer: string;
  quantity: string;
  minimum_stock: string;
  criticality: Criticality;
  bin_location: string;
  unit_price_usd: string;
  unit_price_yer: string;
  image_url: string;
  machine_code: string;
};

export const criticalityValues: Criticality[] = ['low', 'normal', 'high', 'critical'];

export const emptyPartForm: PartFormValues = {
  sap_material_number: '',
  part_number: '',
  part_name_en: '',
  description_ar: '',
  manufacturer: '',
  quantity: '0',
  minimum_stock: '0',
  criticality: 'normal',
  bin_location: '',
  unit_price_usd: '0',
  unit_price_yer: '0',
  image_url: '',
  machine_code: '',
};

export function partToForm(part: SparePart): PartFormValues {
  return {
    sap_material_number: part.sap_material_number,
    part_number: part.part_number,
    part_name_en: part.part_name_en,
    description_ar: part.description_ar ?? '',
    manufacturer: part.manufacturer ?? '',
    quantity: String(part.quantity),
    minimum_stock: String(part.minimum_stock),
    criticality: part.criticality,
    bin_location: [part.warehouse, part.rack, part.shelf, part.bin_location].filter(Boolean).join(' / '),
    unit_price_usd: String(part.unit_price_usd),
    unit_price_yer: String(part.unit_price_yer),
    image_url: part.image_url ?? '',
    machine_code: [part.machine_code, part.equipment_number].filter(Boolean).join(' / '),
  };
}

export type PartFieldErrors = Partial<Record<keyof PartFormValues, string>>;

export function validatePartForm(
  form: PartFormValues,
  messages: { required: string; nonNegative: string },
): PartFieldErrors {
  const errors: PartFieldErrors = {};

  const required: Array<keyof PartFormValues> = [
    'sap_material_number',
    'part_number',
    'part_name_en',
  ];
  for (const key of required) {
    if (!form[key].trim()) errors[key] = messages.required;
  }

  const nonNegative: Array<keyof PartFormValues> = [
    'quantity',
    'minimum_stock',
    'unit_price_usd',
    'unit_price_yer',
  ];
  for (const key of nonNegative) {
    const value = form[key].trim();
    if (value === '' || !Number.isFinite(Number(value)) || Number(value) < 0) {
      errors[key] = messages.nonNegative;
    }
  }

  return errors;
}

export function partFormToPayload(form: PartFormValues): SparePartInsert {
  const trim = (value: string) => value.trim();
  const numberOrZero = (value: string) => (value.trim() === '' || Number.isNaN(Number(value)) ? 0 : Number(value));
  const nullIfEmpty = (value: string) => trim(value) || null;

  return {
    sap_material_number: trim(form.sap_material_number),
    part_number: trim(form.part_number),
    part_name_en: trim(form.part_name_en),
    description_ar: nullIfEmpty(form.description_ar),
    manufacturer: nullIfEmpty(form.manufacturer),
    quantity: numberOrZero(form.quantity),
    minimum_stock: numberOrZero(form.minimum_stock),
    criticality: form.criticality,
    bin_location: trim(form.bin_location),
    unit_price_usd: numberOrZero(form.unit_price_usd),
    unit_price_yer: numberOrZero(form.unit_price_yer),
    image_url: nullIfEmpty(form.image_url),
    machine_code: nullIfEmpty(form.machine_code),
  };
}

export function isUniqueViolation(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === '23505');
}

export type PartWritePayload = SparePartInsert | SparePartUpdate;
