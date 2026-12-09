import type { Localized } from '@/i18n';
import type { PatrikaCrop, SubEvent } from '@/services/types';

export interface WeddingInput { title: Localized; startsAt: string }
export type FunctionInput = Pick<SubEvent, 'id' | 'name' | 'startsAt' | 'place' | 'private'> & Partial<Pick<SubEvent, 'endsAt' | 'mapLink' | 'mapsQuery' | 'timeTbd'>>;
/** A Template's photo slot. `aspect` is width / height. */
export interface PhotoSlot { id: string; aspect: number; label: string }
export interface SlotPhoto { url: string; crop: PatrikaCrop }

/** Everything a Template renders, already shaped from the Wedding. Names and venues stay as typed. */
export interface PatrikaData {
  names: string[];
  title: Localized;
  startsAt: string;
  functions: FunctionInput[]; // Guest-visible, in time order
  photos: Record<string, SlotPhoto | null>; // every slot of the Template, null when empty
  countdownTo: string; // ISO: the first Function, else the Wedding start
}

export function buildPatrikaData(input: {
  wedding: WeddingInput;
  functions: FunctionInput[];
  slots: PhotoSlot[];
  photoUrls: Record<string, SlotPhoto>;
}): PatrikaData {
  const { wedding } = input;
  const names = wedding.title.en.split(/\s*(?:&|\+|\band\b)\s*/i).map((s) => s.trim()).filter(Boolean);
  const functions = input.functions
    .filter((f) => !f.private)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const photos = Object.fromEntries(input.slots.map((s) => [s.id, input.photoUrls[s.id] ?? null]));
  return { names, title: wedding.title, startsAt: wedding.startsAt, functions, photos, countdownTo: functions[0]?.startsAt ?? wedding.startsAt };
}
