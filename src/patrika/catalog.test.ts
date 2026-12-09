// Run with admin's vitest: cd admin && npx vitest run --root .. src/patrika/catalog.test.ts
// eslint-disable-next-line import/no-unresolved
import { describe, expect, it } from 'vitest';
import { templateMeta } from './catalog';

describe('templateMeta', () => {
  it('finds Floral by id, with every required section', () => {
    const t = templateMeta('floral');
    expect(t.name).toBe('Floral');
    expect(t.sections).toEqual(['hero', 'couple', 'functions', 'countdown', 'closing']);
  });
  it('has Royal with its own slots and every required section', () => {
    const t = templateMeta('royal');
    expect(t.name).toBe('Royal');
    expect(t.sections).toEqual(['hero', 'couple', 'functions', 'countdown', 'closing']);
    expect(t.slots.map((s) => s.aspect)).not.toEqual(templateMeta('floral').slots.map((s) => s.aspect));
  });
  it('falls back to Floral for an unknown id so an old Patrika still plays', () => {
    expect(templateMeta('gone').id).toBe('floral');
  });
});
