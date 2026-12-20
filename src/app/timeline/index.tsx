import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton, Icon, LangToggle, Txt, tintOf, useAsync } from '@/components/ui';
import { useLang } from '@/i18n';
import { dateRange, dayMonth, timeRange, weekday } from '@/lib/dates';
import { useSession } from '@/lib/session';
import { events, photoService, SubEvent } from '@/services';
import { colors, radius } from '@/theme';

const CARD_W = 320;
const PREVIEW = 4;

/** The line joining one box of the chart to the next. */
const Link = () => <View style={styles.link} />;

/** One Function as a box in the chart: its name, day and time, how many photos, and the first few of them. */
function FunctionBox({ s }: { s: SubEvent }) {
  const { t, pn } = useLang();
  const { data } = useAsync(() => photoService.forSubEvent(s.id), [s.id, s.photoCount]);
  const start = new Date(s.startsAt);
  const count = data?.length ?? s.photoCount;
  const preview = (data ?? []).slice(0, PREVIEW);

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${pn(s.name)}, ${t('common.photos', { count })}`}
      onPress={() => router.push({ pathname: '/timeline/[id]', params: { id: s.id } })}
      style={({ pressed }) => [styles.card, { borderTopColor: s.accent }, pressed && { opacity: 0.85 }]}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt font="display" size={26} latin>{pn(s.name)}</Txt>
          <Txt font="bodySemi" size={13} color={colors.muted} style={{ fontVariant: ['tabular-nums'] }}>
            {dayMonth(t, start, true)} · {weekday(t, start)} · {s.timeTbd ? '' : timeRange(t, start, s.endsAt ? new Date(s.endsAt) : undefined)}
          </Txt>
        </View>
        <Icon name="chevron" size={18} color={colors.muted} />
      </View>
      {preview.length ? (
        <View style={styles.previewRow}>
          {preview.map((p, k) => (
            <View key={p.id} style={[styles.thumb, { backgroundColor: tintOf(s.accent) }]}>
              <Image source={{ uri: p.thumb ?? p.uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} recyclingKey={p.id} />
              {k === PREVIEW - 1 && count > PREVIEW ? (
                <View style={styles.more}><Txt font="bodySemi" size={14} color="#fff">+{count - PREVIEW + 1}</Txt></View>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      <View style={[styles.countPill, { backgroundColor: tintOf(s.accent, 0.8) }]}>
        <Icon name="images" size={14} color={colors.inkSoft} />
        <Txt font="bodySemi" size={12} color={colors.inkSoft}>{t('common.photos', { count })}</Txt>
      </View>
    </Pressable>
  );
}

/** The Wedding as a chart that reads top to bottom: the Wedding at the head, each Function in time order beneath it. */
export default function Timeline() {
  const { t, l } = useLang();
  const insets = useSafeAreaInsets();
  const { celebrationId } = useSession();
  const { data: c } = useAsync(() => events.get(celebrationId), [celebrationId]);
  const { data: subs } = useAsync(() => events.subEvents(celebrationId), [celebrationId]);
  const ordered = useMemo(() => [...(subs ?? [])].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()), [subs]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.ivory }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.top}>
          <BackButton />
          <LangToggle />
        </View>
        <Txt font="display" size={34} color={colors.maroon} accessibilityRole="header">{t('home.timeline')}</Txt>
        <Txt size={13} color={colors.muted}>{t('home.timelineHint')}</Txt>
      </View>
      <ScrollView contentContainerStyle={[styles.chart, { paddingBottom: insets.bottom + 40 }]}>
        {/* The head of the chart. */}
        <View style={styles.root}>
          <Txt font="display" size={24} color={colors.ivory} latin style={{ textAlign: 'center' }}>{c ? l(c.title) : ' '}</Txt>
          <Txt font="bodyMedium" size={12} color={colors.marigold} style={styles.caps}>
            {c ? dateRange(t, new Date(c.startsAt), new Date(c.endsAt)) : ' '}
          </Txt>
        </View>
        {ordered.map((s) => (
          <View key={s.id} style={styles.step}>
            <Link />
            <FunctionBox s={s} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 16, gap: 4 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  caps: { textTransform: 'uppercase', letterSpacing: 0.9, textAlign: 'center' },
  chart: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 8 },
  root: {
    width: '100%', maxWidth: CARD_W - 40, alignItems: 'center', gap: 4, paddingVertical: 16, paddingHorizontal: 18,
    borderRadius: radius.card, backgroundColor: colors.maroon,
  },
  step: { width: '100%', maxWidth: CARD_W, alignItems: 'center' },
  link: { width: 2, height: 28, backgroundColor: colors.lineStrong },
  card: {
    width: '100%', gap: 12, padding: 16, borderRadius: radius.card, backgroundColor: colors.paper,
    borderWidth: 1, borderColor: colors.line, borderTopWidth: 4,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  previewRow: { flexDirection: 'row', gap: 6 },
  thumb: { flex: 1, aspectRatio: 1, borderRadius: 8, overflow: 'hidden' },
  more: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,12,9,0.55)', alignItems: 'center', justifyContent: 'center' },
  countPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
});
