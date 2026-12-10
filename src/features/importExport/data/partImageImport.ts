import { uploadPartImage } from '@/features/inventory/data/partImages';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';
import { fetchAllSparePartsForExport } from './importExport';

type SparePart = Database['public']['Tables']['spare_parts']['Row'];

type ImageUploadDetail = {
  fileName: string;
  partName: string | null;
  status: 'matched' | 'unmatched' | 'failed';
};

export type ImageUploadSummary = {
  matched: number;
  unmatched: number;
  failed: number;
  details: ImageUploadDetail[];
};

export async function uploadPartImages(files: File[]): Promise<ImageUploadSummary> {
  const parts = await fetchAllSparePartsForExport();
  const details: ImageUploadDetail[] = [];
  let matched = 0;
  let unmatched = 0;
  let failed = 0;

  for (const file of files) {
    const part = findMatchingPart(file.name, parts);
    if (!part) {
      unmatched += 1;
      details.push({ fileName: file.name, partName: null, status: 'unmatched' });
      continue;
    }

    try {
      const imagePath = await uploadPartImage(file);
      const { error } = await supabase.from('spare_parts').update({ image_url: imagePath }).eq('id', part.id);
      if (error) throw error;
      matched += 1;
      details.push({ fileName: file.name, partName: part.part_name_en, status: 'matched' });
    } catch {
      failed += 1;
      details.push({ fileName: file.name, partName: part.part_name_en, status: 'failed' });
    }
  }

  return { matched, unmatched, failed, details };
}

function findMatchingPart(fileName: string, parts: SparePart[]): SparePart | null {
  const stem = normalize(fileName.replace(/\.[^/.]+$/, ''));
  if (!stem) return null;

  let bestMatch: SparePart | null = null;
  let bestScore = 0;
  for (const part of parts) {
    const sap = normalize(part.sap_material_number);
    const partNumber = normalize(part.part_number);
    const name = normalize(part.part_name_en);
    const score = sap.length >= 3 && stem.includes(sap)
      ? 100
      : partNumber.length >= 3 && stem.includes(partNumber)
        ? 90
        : name.length >= 4 && stem.includes(name)
          ? 80
          : nameTokenScore(stem, part.part_name_en);

    if (score > bestScore) {
      bestScore = score;
      bestMatch = part;
    }
  }

  return bestScore >= 60 ? bestMatch : null;
}

function nameTokenScore(fileStem: string, partName: string): number {
  const tokens = partName
    .toLocaleLowerCase()
    .normalize('NFKC')
    .split(/[^\p{L}\p{N}]+/gu)
    .map((token) => normalize(token))
    .filter((token) => token.length >= 3);
  if (tokens.length < 2) return 0;
  const matches = tokens.filter((token) => fileStem.includes(token)).length;
  return matches / tokens.length >= 0.7 ? 60 + Math.round((matches / tokens.length) * 15) : 0;
}

function normalize(value: string): string {
  return value.toLocaleLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');
}
