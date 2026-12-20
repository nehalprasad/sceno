import { useMemo } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton, LangToggle, PhotoTile, Txt, useAsync } from '@/components/ui';
import { useLang } from '@/i18n';
import { dayMonth, weekday } from '@/lib/dates';
import { useAppSize } from '@/lib/appSize';
import { useSession } from '@/lib/session';
import { hourLabel, photosAt, STEP_MS } from '@/lib/timeMarks';
import { events, photoService } from '@/services';
import { colors, radius } from '@/theme';

const COLS = 3;
const GAP = 4;

/** Every photo from one two-hour mark of a Function's time line, as a grid. The time line opens its first photo on top. */
export default function TimeSlot() {
  const { sub, at } = useLocalSearchParams<{ sub: string; at: string }>();
  const { t, pn } = useLang();
  const insets = useSafeAreaInsets();
  const { width } = useAppSize();
  // A reload on web lands here with nothing loaded yet: open the Wedding first, so its Function and photos can be found.
  const { celebrationId } = useSession();
  const { data: s } = useAsync(async () => { await events.get(celebrationId); return events.subEvent(sub!); }, [sub, celebrationId]);
  const { data: all } = useAsync(async () => { await events.get(celebrationId); return photoService.forSubEvent(sub!); }, [sub, celebrationId]);
  const ms = Number(at);
  const from = new Date(ms);
  const shots = useMemo(() => photosAt(all ?? [], ms), [all, ms]);
  const tile = (width - 40 - GAP * (COLS - 1)) / COLS;
  const accent = s?.accent ?? colors.maroon;

  return (
    <View style={{ flex: 1, backgroundColor: colors.ivory }}>
      <FlatList
        data={shots}
        keyExtractor={(p) => p.id}
        numColumns={COLS}
        columnWrapperStyle={{ gap: GAP }}
        contentContainerStyle={{ paddingHorizontal: 20, gap: GAP, paddingBottom: insets.bottom + 40 }}
        ListHeaderComponent={(
          <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
            <View style={styles.top}>
              <BackButton />
              <LangToggle />
            </View>
            <Txt font="bodyMedium" size={12} color={colors.muted} style={styles.caps} numberOfLines={1}>{s ? pn(s.name) : ' '}</Txt>
            <Txt font="display" size={34} color={colors.maroon} accessibilityRole="header" style={{ fontVariant: ['tabular-nums'] }}>
              {t('dates.range', { from: hourLabel(from), to: hourLabel(new Date(from.getTime() + STEP_MS)) })}
            </Txt>
            <Txt font="bodySemi" size={13} color={colors.muted}>
              {dayMonth(t, from, true)} · {weekday(t, from)} · {t('common.photos', { count: shots.length })}
            </Txt>
          </View>
        )}
        renderItem={({ item: p }) => (
          <PhotoTile uri={p.thumb ?? p.uri} accent={accent} style={{ width: tile, height: tile, borderRadius: radius.tile }}
            label={t('event.openPhoto', { name: p.uploadedBy.name })}
            onPress={() => router.push({ pathname: '/photo/[id]', params: { id: p.id } })} />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingBottom: 16, gap: 4 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  caps: { textTransform: 'uppercase', letterSpacing: 0.9 },
});
