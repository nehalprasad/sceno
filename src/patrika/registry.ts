import { templateMeta } from './catalog';
import type { PatrikaTemplate } from './types';
import { Floral } from './templates/floral';

const ALL: PatrikaTemplate[] = [Floral];

/** The Template for an id; unknown ids fall back like `templateMeta` does. */
export function getTemplate(id: string): PatrikaTemplate {
  const meta = templateMeta(id);
  return ALL.find((t) => t.meta.id === meta.id)!;
}
