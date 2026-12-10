import { getPartImageUrl } from '@/features/inventory/data/partImages';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';
import type { SmartSearchResult } from './data/smartSearch';

type SparePart = Database['public']['Tables']['spare_parts']['Row'];
export type ImageSearchPart = SmartSearchResult & Pick<SparePart, 'image_url'>;

export type ImageMatch = {
  part: ImageSearchPart;
  imageUrl: string;
  score: number;
};

const SIGNATURE_SIZE = 24;

export async function findSimilarParts(file: File): Promise<ImageMatch[]> {
  const { data, error } = await supabase
    .from('spare_parts')
    .select('id, sap_material_number, part_number, part_name_en, description_ar, manufacturer, machine_code, equipment_number, quantity, minimum_stock, criticality, warehouse, rack, shelf, bin_location, unit_price_usd, unit_price_yer, image_url')
    .not('image_url', 'is', null)
    .order('part_name_en', { ascending: true })
    .range(0, 999);
  if (error) throw error;

  const querySignature = await createImageSignature(file);
  const matches = await Promise.all((data ?? []).map(async (part) => {
    const imageUrl = await getPartImageUrl(part.image_url);
    if (!imageUrl) return null;

    try {
      const response = await fetch(imageUrl);
      if (!response.ok) return null;
      const candidateSignature = await createImageSignature(await response.blob());
      return {
        part: part as ImageSearchPart,
        imageUrl,
        score: similarityScore(querySignature, candidateSignature),
      };
    } catch {
      return null;
    }
  }));

  return matches
    .filter((match): match is ImageMatch => Boolean(match))
    .sort((first, second) => second.score - first.score)
    .slice(0, 12);
}

async function createImageSignature(source: Blob): Promise<number[]> {
  const bitmap = await createImageBitmap(source);
  const canvas = document.createElement('canvas');
  canvas.width = SIGNATURE_SIZE;
  canvas.height = SIGNATURE_SIZE;
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();
    throw new Error('Image processing is unavailable');
  }

  const scale = Math.max(SIGNATURE_SIZE / bitmap.width, SIGNATURE_SIZE / bitmap.height);
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, SIGNATURE_SIZE, SIGNATURE_SIZE);
  context.drawImage(bitmap, (SIGNATURE_SIZE - width) / 2, (SIGNATURE_SIZE - height) / 2, width, height);
  bitmap.close();

  const pixels = context.getImageData(0, 0, SIGNATURE_SIZE, SIGNATURE_SIZE).data;
  const signature: number[] = [];
  for (let index = 0; index < pixels.length; index += 4) {
    signature.push(pixels[index] / 255, pixels[index + 1] / 255, pixels[index + 2] / 255);
  }
  return signature;
}

function similarityScore(first: number[], second: number[]): number {
  const difference = first.reduce((total, value, index) => total + Math.abs(value - second[index]), 0) / first.length;
  return Math.round(Math.max(0, 1 - difference) * 100);
}
