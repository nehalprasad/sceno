import { Redirect, useLocalSearchParams } from 'expo-router';
import { PatrikaView } from '@/patrika';
import { fixtureData, fixtureSong } from '@/patrika/fixture';

/** Dev only: a Patrika from fixture data. Open sceno://dev/patrika (Floral) or sceno://dev/patrika?t=royal. */
export default function DevPatrika() {
  const { t } = useLocalSearchParams<{ t?: string }>();
  if (!__DEV__) return <Redirect href="/" />;
  return <PatrikaView key={t ?? 'floral'} templateId={t ?? 'floral'} data={fixtureData} song={fixtureSong} />;
}
