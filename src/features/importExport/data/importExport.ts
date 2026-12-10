import * as XLSX from 'xlsx';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';

type SparePart = Database['public']['Tables']['spare_parts']['Row'];

const IMPORT_BATCH_SIZE = 100;

export const IMPORT_REQUIRED_COLUMNS = ['sap_material_number', 'part_number', 'part_name_en'] as const;
export const IMPORT_ALL_COLUMNS = [
  'sap_material_number',
  'part_number',
  'part_name_en',
  'description_ar',
  'manufacturer',
  'quantity',
  'minimum_stock',
  'criticality',
  'bin_location',
  'unit_price_usd',
  'unit_price_yer',
  'machine_code',
  'image_url',
] as const;

export type ImportColumn = (typeof IMPORT_ALL_COLUMNS)[number];

export type ImportRow = {
  rowNumber: number;
  values: Partial<Record<ImportColumn, string>>;
  status: 'new' | 'update' | 'error';
  issues: string[];
};

export type ImportSummary = {
  inserted: number;
  updated: number;
  failed: number;
};

function normalizeKey(key: string): ImportColumn | null {
  const normalized = key.trim().toLowerCase().replace(/\s+/g, '_');
  return (IMPORT_ALL_COLUMNS as readonly string[]).includes(normalized) ? (normalized as ImportColumn) : null;
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function parseWorkbookSheet(sheet: XLSX.WorkSheet): Record<string, unknown>[] {
  return XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });
}

export function parseImportFile(file: File): Promise<{ rows: Partial<Record<ImportColumn, string>>[]; sheetNames: string[] }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read-failed'));
    reader.onload = () => {
      try {
        const workbook = XLSX.read(reader.result, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        if (!sheet) throw new Error('empty-file');
        resolve({ rows: parseWorkbookSheet(sheet), sheetNames: workbook.SheetNames });
      } catch {
        reject(new Error('parse-failed'));
      }
    };
    reader.readAsArrayBuffer(file);
  });
}

function buildIssue(value: string | undefined, checks: { required?: boolean; numeric?: boolean; enum?: string[] } , messages: { required: string; invalidNumber: string; invalidCriticality: string }): string {
  if (checks.required && !value?.trim()) return messages.required;
  if (checks.numeric && value?.trim() && (Number.isNaN(Number(value)) || Number(value) < 0)) return messages.invalidNumber;
  if (checks.enum && value?.trim() && !checks.enum.includes(value.trim().toLowerCase())) return messages.invalidCriticality;
  return '';
}

function rowIssues(values: Partial<Record<ImportColumn, string>>, messages: { required: string; invalidNumber: string; invalidCriticality: string }): string[] {
  const issues: string[] = [];
  for (const column of IMPORT_REQUIRED_COLUMNS) {
    const issue = buildIssue(values[column], { required: true }, messages);
    if (issue) issues.push(issue);
  }
  const numericColumns: ImportColumn[] = ['quantity', 'minimum_stock', 'unit_price_usd', 'unit_price_yer'];
  for (const column of numericColumns) {
    const issue = buildIssue(values[column], { numeric: true }, messages);
    if (issue) issues.push(issue);
  }
  const criticalityIssue = buildIssue(values.criticality, { enum: ['low', 'normal', 'high', 'critical'] }, messages);
  if (criticalityIssue) issues.push(criticalityIssue);
  return issues;
}

export async function buildImportPreview(
  rawRows: Record<string, unknown>[],
  messages: { required: string; invalidNumber: string; invalidCriticality: string; duplicateInFile: string },
): Promise<ImportRow[]> {
  const rows: ImportRow[] = rawRows.map((raw, index) => {
    const values: Partial<Record<ImportColumn, string>> = {};
    for (const [key, value] of Object.entries(raw)) {
      const column = normalizeKey(key);
      if (column) values[column] = cellToString(value);
    }
    return { rowNumber: index + 2, values, status: 'new', issues: rowIssues(values, messages) };
  });

  const existing = new Map<string, SparePart>();
  const identifiers = rows.map((row) => row.values.sap_material_number?.trim().toLowerCase()).filter(Boolean) as string[];
  if (identifiers.length > 0) {
    const { data, error } = await supabase
      .from('spare_parts')
      .select('*')
      .in('sap_material_number', identifiers);
    if (error) throw error;
    for (const part of (data ?? []) as SparePart[]) existing.set(part.sap_material_number.toLowerCase(), part);
  }

  const seenInFile = new Set<string>();
  for (const row of rows) {
    const key = row.values.sap_material_number?.trim().toLowerCase();
    if (!key) continue;
    if (seenInFile.has(key)) {
      row.issues.push(messages.duplicateInFile);
      row.status = 'error';
      continue;
    }
    seenInFile.add(key);
    if (row.issues.length > 0) {
      row.status = 'error';
    } else if (existing.has(key)) {
      row.status = 'update';
    }
  }
  return rows;
}

function toPayload(values: Partial<Record<ImportColumn, string>>, existing?: SparePart): Database['public']['Tables']['spare_parts']['Insert'] {
  const numberOrZero = (value?: string) => {
    const trimmed = value?.trim();
    return trimmed && !Number.isNaN(Number(trimmed)) ? Number(trimmed) : 0;
  };
  const nullIfEmpty = (value?: string) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
  };
  const criticality = values.criticality?.trim().toLowerCase();
  return {
    sap_material_number: values.sap_material_number?.trim() ?? '',
    part_number: values.part_number?.trim() ?? '',
    part_name_en: values.part_name_en?.trim() ?? '',
    description_ar: nullIfEmpty(values.description_ar),
    manufacturer: nullIfEmpty(values.manufacturer),
    quantity: numberOrZero(values.quantity),
    minimum_stock: numberOrZero(values.minimum_stock),
    criticality: criticality === 'low' || criticality === 'normal' || criticality === 'high' || criticality === 'critical' ? criticality : 'normal',
    bin_location: values.bin_location?.trim() ?? (existing?.bin_location ?? ''),
    unit_price_usd: numberOrZero(values.unit_price_usd),
    unit_price_yer: numberOrZero(values.unit_price_yer),
    machine_code: nullIfEmpty(values.machine_code),
    image_url: nullIfEmpty(values.image_url),
  };
}

export async function commitImport(rows: ImportRow[]): Promise<ImportSummary> {
  const newRows = rows.filter((row) => row.status === 'new').map((row) => toPayload(row.values));
  const updateRows = rows.filter((row) => row.status === 'update');

  let inserted = 0;
  let updated = 0;
  let failed = 0;

  for (let index = 0; index < newRows.length; index += IMPORT_BATCH_SIZE) {
    const batch = newRows.slice(index, index + IMPORT_BATCH_SIZE);
    const { data, error } = await supabase.from('spare_parts').insert(batch).select('id');
    if (error) failed += batch.length;
    else inserted += data?.length ?? 0;
  }

  for (const row of updateRows) {
    const { error } = await supabase
      .from('spare_parts')
      .update(toPayload(row.values))
      .eq('sap_material_number', row.values.sap_material_number?.trim() ?? '');
    if (error) failed += 1;
    else updated += 1;
  }

  return { inserted, updated, failed };
}

export async function fetchAllSparePartsForExport(): Promise<SparePart[]> {
  const all: SparePart[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('spare_parts')
      .select('*')
      .order('created_at', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const page = (data ?? []) as SparePart[];
    all.push(...page);
    if (page.length < pageSize) break;
  }
  return all;
}

function downloadWorkbook(workbook: XLSX.WorkBook, fileName: string): void {
  const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function exportSparePartsToExcel(parts: SparePart[]): void {
  const rows = parts.map((part) => ({
    sap_material_number: part.sap_material_number,
    part_number: part.part_number,
    part_name_en: part.part_name_en,
    description_ar: part.description_ar ?? '',
    manufacturer: part.manufacturer ?? '',
    quantity: part.quantity,
    minimum_stock: part.minimum_stock,
    criticality: part.criticality,
    bin_location: part.bin_location,
    unit_price_usd: part.unit_price_usd,
    unit_price_yer: part.unit_price_yer,
    machine_code: [part.machine_code, part.equipment_number].filter(Boolean).join(' / '),
    image_url: part.image_url ?? '',
    created_at: part.created_at,
    updated_at: part.updated_at,
  }));
  const sheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Spare Parts');
  downloadWorkbook(workbook, `spare-parts-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function downloadImportTemplate(): void {
  const sample = {
    sap_material_number: '100001',
    part_number: 'MTR-3PH-75KW',
    part_name_en: 'Three-Phase Induction Motor 75KW',
    description_ar: 'محرك كهربائي ثلاثي الأطوار',
    manufacturer: 'SIEMENS',
    quantity: 4,
    minimum_stock: 2,
    criticality: 'critical',
    bin_location: 'WH1 / A / 01 / BIN-101',
    unit_price_usd: 2450,
    unit_price_yer: 612500,
    machine_code: 'MC-CONV-01 / EQ-88210',
    image_url: '',
  };
  const sheet = XLSX.utils.json_to_sheet([sample]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Template');
  downloadWorkbook(workbook, 'spare-parts-import-template.xlsx');
}
