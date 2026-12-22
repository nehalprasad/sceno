import { useCallback, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton, Icon, LangToggle, Txt, tintOf, useAsync } from '@/components/ui';
import { useLang } from '@/i18n';
import { dayMonth, sameDay, weekday } from '@/lib/dates';
import { useSession } from '@/lib/session';
import { hourLabel, marks } from '@/lib/timeMarks';
import { events, Photo, photoService } from '@/services';
import { colors, radius } from '@/theme';

const TILE = 104;
const GAP = 6;
/** Photos shown on each side of the line at one mark; the mark itself opens all of them. */
const PER_SIDE = 2;
/** The short line from the time line out to a group of photos. */
const STEM = 16;
const AXIS_H = 64;
const EMPTY_COL = 76;
const COL_PAD = 12;

const rowWidth = (n: number) => (n ? n * (TILE + GAP) - GAP : 0);

function Tile({ p, accent, label }: { p: Photo; accent: string; label: string }) {
  return (
    <Pressable accessibilityRole="imagebutton" accessibilityLabel={label}
      onPress={() => router.push({ pathname: '/photo/[id]', params: { id: p.id } })}
      style={({ pressed }) => [styles.tile, { backgroundColor: tintOf(accent) }, pressed && { opacity: 0.85 }]}>
      <Image source={{ uri: p.thumb ?? p.uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} recyclingKey={p.id} />
    </Pressable>
  );
}

/**
 * One Function's photos along a time line that runs left to right. Each two-hour mark shows a few photos above and
 * below it; tapping the mark opens every photo from those two hours.
 */
/**
 * Web: a mouse wheel only scrolls up and down, which would leave the later times out of reach. Turn it into sideways
 * movement along the time line. A trackpad's own sideways swipe is left alone.
 */
function useWheelSideways() {
  return useCallback((sv: object | null) => {
    if (Platform.OS !== 'web' || !sv) return;
    const node = (sv as unknown as { getScrollableNode(): HTMLElement }).getScrollableNode();
    node.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      node.scrollLeft += e.deltaY;
      e.preventDefault();
    }, { passive: false });
  }, []);
}

export default function FunctionTimeline() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, pn } = useLang();
  const insets = useSafeAreaInsets();
  const wheelSideways = useWheelSideways();
  // A reload on web lands here with nothing loaded yet: open the Wedding first, so its Function and photos can be found.
  const { celebrationId } = useSession();
  const { data: s } = useAsync(async () => { await events.get(celebrationId); return events.subEvent(id!); }, [id, celebrationId]);
  const { data: photos } = useAsync(async () => { await events.get(celebrationId); return photoService.forSubEvent(id!); }, [id, celebrationId]);
  const list = useMemo(() => marks(photos ?? []), [photos]);
  const [areaH, setAreaH] = useState(0);

  const accent = s?.accent ?? colors.maroon;
  const start = s ? new Date(s.startsAt) : new Date();
  const count = photos?.length ?? s?.photoCount ?? 0;
  const halfH = Math.max(TILE + STEM, (areaH - AXIS_H) / 2);
  const label = (p: Photo) => t('event.openPhoto', { name: p.uploadedBy.name });

  return (
    <View style={{ flex: 1, backgroundColor: colors.ivory }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.top}>
          <BackButton />
          <LangToggle />
        </View>
        <Txt font="display" size={34} color={colors.maroon} latin accessibilityRole="header">{s ? pn(s.name) : ' '}</Txt>
        <Txt font="bodySemi" size={13} color={colors.muted} style={{ fontVariant: ['tabular-nums'] }}>
          {s ? `${dayMonth(t, start, true)} · ${weekday(t, start)} · ${t('common.photos', { count })}` : ' '}
        </Txt>
        {list.length ? <Txt size={12} color={colors.muted}>{t('home.timelineScroll')}</Txt> : null}
      </View>

      {photos && !list.length ? (
        <View style={styles.empty}>
          <Icon name="images" size={18} color={colors.muted} />
          <Txt size={13} color={colors.muted} style={{ flex: 1 }}>{s ? t('event.empty', { name: pn(s.name) }) : ''}</Txt>
        </View>
      ) : (
        <View style={{ flex: 1, paddingBottom: insets.bottom + 12 }} onLayout={(e) => setAreaH(e.nativeEvent.layout.height - insets.bottom - 12)}>
          {areaH > 0 && list.length ? (
            <ScrollView ref={wheelSideways} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.track}>
              {/* The time line itself, under the marks. */}
              <View style={[styles.axis, { top: halfH + AXIS_H / 2 - 1 }]} />
              {list.map((m, k) => {
                const prev = list[k - 1];
                const showDay = prev ? !sameDay(prev.at, m.at) : !sameDay(start, m.at);
                const n = m.photos.length;
                // Taking turns above and below, so the first photos sit either side of the mark.
                const top = m.photos.filter((_, j) => j % 2 === 0).slice(0, PER_SIDE);
                const bottom = m.photos.filter((_, j) => j % 2 === 1).slice(0, PER_SIDE);
                const w = n ? Math.max(rowWidth(top.length), rowWidth(bottom.length), 96) + COL_PAD * 2 : EMPTY_COL;
                // Only the first photo opens, so nothing shows through while the viewer fades in. The viewer then
                // puts this time's full list underneath itself (its `sub` and `slot` params), and Close lands there.
                const openAll = () =>
                  router.push({ pathname: '/photo/[id]', params: { id: m.photos[0]!.id, sub: id!, slot: String(m.at.getTime()) } });
                return (
                  <View key={m.at.getTime()} style={{ width: w, alignItems: 'center' }}>
                    <View style={[styles.half, { height: halfH, justifyContent: 'flex-end' }]}>
                      {top.length ? (
                        <>
                          <View style={styles.row}>{top.map((p) => <Tile key={p.id} p={p} accent={accent} label={label(p)} />)}</View>
                          <View style={styles.stem} />
                        </>
                      ) : null}
                    </View>

                    <View style={styles.markRow}>
                      {n ? (
                        <Pressable onPress={openAll} accessibilityRole="button" hitSlop={8}
                          accessibilityLabel={`${showDay ? `${dayMonth(t, m.at, true)} ` : ''}${hourLabel(m.at)}, ${t('common.photos', { count: n })}`}
                          style={({ pressed }) => [styles.mark, { backgroundColor: tintOf(accent, 0.6), borderColor: accent }, pressed && { opacity: 0.8 }]}>
                          {showDay ? <Txt font="bodySemi" size={10} color={colors.muted}>{dayMonth(t, m.at, true)}</Txt> : null}
                          <Txt font="bodySemi" size={14} color={colors.ink} style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1}>{hourLabel(m.at)}</Txt>
                          <View style={styles.markCount}>
                            <Txt font="bodySemi" size={11} color={colors.maroon} numberOfLines={1}>{t('common.photos', { count: n })}</Txt>
                            <Icon name="chevron" size={11} color={colors.maroon} />
                          </View>
                        </Pressable>
                      ) : (
                        <View style={[styles.mark, styles.markEmpty]}>
                          {showDay ? <Txt font="bodySemi" size={10} color={colors.muted}>{dayMonth(t, m.at, true)}</Txt> : null}
                          <Txt font="bodySemi" size={11} color={colors.muted} numberOfLines={1}>{hourLabel(m.at)}</Txt>
                        </View>
                      )}
                    </View>

                    <View style={[styles.half, { height: halfH }]}>
                      {bottom.length ? (
                        <>
                          <View style={styles.stem} />
                          <View style={styles.row}>{bottom.map((p) => <Tile key={p.id} p={p} accent={accent} label={label(p)} />)}</View>
                        </>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 8, gap: 4 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  track: { paddingHorizontal: 14 },
  axis: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: colors.lineStrong },
  half: { alignItems: 'center', overflow: 'hidden' },
  row: { flexDirection: 'row', gap: GAP },
  tile: { width: TILE, height: TILE, borderRadius: 10, overflow: 'hidden' },
  stem: { width: 2, height: STEM, backgroundColor: colors.lineStrong },
  markRow: { height: AXIS_H, justifyContent: 'center', alignItems: 'center' },
  mark: { alignItems: 'center', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 16, borderWidth: 1.5 },
  markCount: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  markEmpty: { backgroundColor: colors.ivory, borderColor: colors.lineStrong, paddingHorizontal: 8, borderRadius: 999 },
  empty: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, margin: 20, borderRadius: radius.card,
    borderWidth: 1, borderStyle: 'dashed', borderColor: colors.lineStrong,
  },
});
