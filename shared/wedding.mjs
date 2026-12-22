/**
 * Creating a Wedding, shared by the Representative website (admin/) and scripts/create-wedding.mjs.
 * Turns what a Representative typed into the createCelebration request, then issues Gate passes.
 * Dates and times are typed in India time (IST, +05:30).
 */

/** The functions createCelebration knows (its WEDDING list in functions/src/index.ts). */
export const FUNCTIONS = ['Roka', 'Sagai', 'Tilak', 'Ganesh Puja', 'Mata ki Chowki', 'Chooda', 'Haldi', 'Mehendi', 'Sangeet', 'Cocktail', 'Baraat', 'Jaimala', 'Pheras', 'Vidaai', 'Reception', 'Grih Pravesh'];
/** Hindi names for FUNCTIONS (the app's src/i18n/hi.ts parts uses the same). */
export const FUNCTIONS_HI = {'Roka': 'रोका', 'Sagai': 'सगाई', 'Tilak': 'तिलक', 'Ganesh Puja': 'गणेश पूजा', 'Mata ki Chowki': 'माता की चौकी', 'Chooda': 'चूड़ा', 'Haldi': 'हल्दी', 'Mehendi': 'मेहंदी', 'Sangeet': 'संगीत', 'Cocktail': 'कॉकटेल', 'Baraat': 'बारात', 'Jaimala': 'जयमाला', 'Pheras': 'फेरे', 'Vidaai': 'विदाई', 'Reception': 'रिसेप्शन', 'Grih Pravesh': 'गृह प्रवेश'};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export class WeddingFormError extends Error {
  /** @param {string} field @param {string} [fn] the function at fault, when one is */
  constructor(field, fn) { super(fn ? `${field}:${fn}` : field); this.field = field; this.fn = fn; }
}

/** Longest Wedding createCelebration accepts (its MAX_DAYS). */
export const MAX_DAYS = 14;
const ist = (local) => new Date(`${local}+05:30`);
/** A real date and time in IST, or null for "2026-02-31" or "25:99". */
const istValid = (local) => {
  const asUtc = new Date(`${local}Z`); // round-trips only if no field rolled over
  return !isNaN(asUtc.getTime()) && asUtc.toISOString().startsWith(local) ? ist(local) : null;
};

/** "+91 98111 11111" → "+919811111111"; a bare 10-digit number is Indian. */
export function normalisePhone(s) {
  const p = String(s ?? '').replace(/[\s()-]/g, '');
  return /^\d{10}$/.test(p) ? `+91${p}` : p;
}

/**
 * @param {{ couple: string[], city: string, from: string, to?: string, private?: boolean,
 *   functions: (string | { name: string, at?: string, venue?: string, mapLink?: string })[], couplePhones: string[] }} form
 * couplePhones: only so Sceno can contact the Couple; they join with a Pass code like every Guest.
 */
export function weddingRequest(form) {
  const couple = (form.couple ?? []).map((n) => String(n ?? '').trim());
  if (couple.length !== 2 || couple.some((n) => !n)) throw new WeddingFormError('couple');
  const city = String(form.city ?? '').trim();
  if (!city) throw new WeddingFormError('city');
  const start = DAY.test(form.from ?? '') && istValid(`${form.from}T00:00:00`);
  if (!start) throw new WeddingFormError('from');
  const to = form.to || form.from;
  const end = DAY.test(to) && istValid(`${to}T23:59:00`);
  if (!end || end <= start || end - start > MAX_DAYS * 86400000) throw new WeddingFormError('to');
  const functions = (form.functions ?? []).map((f) => {
    const { name, at, venue, mapLink } = typeof f === 'string' ? { name: f } : f;
    const pin = String(mapLink ?? '').trim();
    if (pin && !/^https:\/\/\S{4,500}$/.test(pin)) throw new WeddingFormError('map', name);
    if (!FUNCTIONS.includes(name)) throw new WeddingFormError('functions');
    const when = at ? TIME.test(at) && istValid(`${at}:00`) : null;
    if (at && !when) throw new WeddingFormError('functions', name);
    // Same rule as updateWedding's "outside:<function>" (functions/src/index.ts), caught here first.
    if (when && (when < start || when > end)) throw new WeddingFormError('functions', name);
    const out = when ? { name, startsAt: when.toISOString(), venue: String(venue ?? '').trim() } : { name, venue: String(venue ?? '').trim() };
    return pin ? { ...out, mapLink: pin } : out;
  });
  const couplePhones = (form.couplePhones ?? []).map(normalisePhone).filter(Boolean);
  if (couplePhones.some((p) => !/^\+\d{8,15}$/.test(p))) throw new WeddingFormError('couplePhones');
  return {
    couple, city, private: !!form.private, functions, couplePhones,
    startsAt: start.toISOString(),
    endsAt: end.toISOString(),
  };
}

/**
 * Creates the Wedding, then its card code and `passes` personal codes (0 is fine).
 * @param {(name: string, data: unknown) => Promise<any>} call a callable-function invoker
 * @returns {Promise<{ id: string, cardCode: string, codes: string[] }>}
 */
export async function createWedding(call, form, passes) {
  const { id } = await call('createCelebration', weddingRequest(form));
  const { cardCode, codes } = await call('issueGatePasses', { weddingId: id, count: passes });
  return { id, cardCode, codes };
}

/** Saves a Representative's edits to a Wedding they set up. */
export const updateWedding = (call, weddingId, form) => call('updateWedding', { weddingId, ...weddingRequest(form) });

/** The link a Guest opens (or scans) to enter with this Pass code filled in. */
export const joinLink = (joinCode, passCode) => `https://sceno.app/join/${encodeURIComponent(joinCode)}?p=${encodeURIComponent(passCode)}`;
