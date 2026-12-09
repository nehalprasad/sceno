import { Redirect } from 'expo-router';
import { PatrikaView } from '@/patrika';
import { fixtureData, fixtureSong } from '@/patrika/fixture';

/** Dev only: the Floral Patrika from fixture data. Open sceno://dev/patrika. */
export default function DevPatrika() {
  if (!__DEV__) return <Redirect href="/" />;
  return <PatrikaView templateId="floral" data={fixtureData} song={fixtureSong} />;
}
