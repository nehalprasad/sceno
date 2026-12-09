import type { PublishedPatrika } from '@/patrika/published';

/** Mocks: every Wedding has the fixture Floral Patrika at version 1.
 * EXPO_PUBLIC_MOCK_PATRIKA=off has none; a number sets the version (to try a republish). */
export const patrika = {
  async published(_weddingId: string): Promise<PublishedPatrika | null> {
    const flag = process.env.EXPO_PUBLIC_MOCK_PATRIKA;
    if (flag === 'off') return null;
    const { fixtureData, fixtureSong } = await import('@/patrika/fixture');
    return { version: Number(flag) || 1, templateId: 'floral', data: fixtureData, song: fixtureSong };
  },
};
