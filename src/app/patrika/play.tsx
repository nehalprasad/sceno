import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { PatrikaView } from '@/patrika';
import { loadPublished, markSeen, type PublishedPatrika } from '@/patrika/published';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

/**
 * The Wedding's published Patrika, full screen. Plays once after joining (or after a republish),
 * and again from Home's replay button (?replay=1). Skip or Continue fades it out onto Home.
 */
export default function PlayPatrika() {
  const { replay } = useLocalSearchParams<{ replay?: string }>();
  const { celebrationId } = useSession();
  const [p, setP] = useState<PublishedPatrika | null | undefined>(undefined);

  const toHome = () => {
    if (replay === '1' && router.canGoBack()) router.back();
    else router.replace('/home');
  };

  useEffect(() => {
    let alive = true;
    loadPublished(celebrationId).then((r) => {
      if (!alive) return;
      if (!r) { toHome(); return; }
      // Counted as seen once it starts, so closing the app mid-way still reopens on Home.
      markSeen(celebrationId, r.version);
      setP(r);
    });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebrationId]);

  return (
    <View style={styles.fill}>
      {p ? <PatrikaView templateId={p.templateId} data={p.data} song={p.song} onLeave={toHome} /> :
        <View style={styles.center}><ActivityIndicator color={colors.maroon} /></View>}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.ivory },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
