/** A Template's photo slot. `aspect` is width / height. */
export interface PhotoSlot { id: string; aspect: number; label: string }

/** The sections every Template must render, in this order. */
export const SECTIONS = ['hero', 'couple', 'functions', 'countdown', 'closing'] as const;
export type SectionId = (typeof SECTIONS)[number];

/** What Staff and the engine know about a Template, without its React Native code (admin imports this, so it imports nothing). */
export interface TemplateMeta { id: string; name: string; slots: PhotoSlot[]; sections: readonly SectionId[] }

export const TEMPLATES: TemplateMeta[] = [
  {
    id: 'floral',
    name: 'Floral',
    slots: [
      { id: 'hero', aspect: 4 / 5, label: 'The couple together' },
      { id: 'partner1', aspect: 3 / 4, label: 'First name in the title' },
      { id: 'partner2', aspect: 3 / 4, label: 'Second name in the title' },
      { id: 'closing', aspect: 1, label: 'Closing photo' },
    ],
    sections: SECTIONS,
  },
  {
    id: 'royal',
    name: 'Royal',
    slots: [
      { id: 'hero', aspect: 3 / 5, label: 'The couple together (tall, centre arch)' },
      { id: 'partner1', aspect: 2 / 3, label: 'First name in the title (left arch)' },
      { id: 'partner2', aspect: 2 / 3, label: 'Second name in the title (right arch)' },
      { id: 'closing', aspect: 4 / 5, label: 'Closing photo (arch)' },
    ],
    sections: SECTIONS,
  },
];

export const DEFAULT_TEMPLATE_ID = 'floral';
export const templateMeta = (id: string): TemplateMeta =>
  TEMPLATES.find((t) => t.id === id) ?? TEMPLATES.find((t) => t.id === DEFAULT_TEMPLATE_ID)!;
