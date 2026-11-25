import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Txt, useAsync } from '@/components/ui';
import { Page, TopBar } from '@/components/kit';
import { useLang } from '@/i18n';
import { dateRange } from '@/lib/dates';
import { useSession } from '@/lib/session';
import { Celebration, events, now } from '@/services';
import { colors, radius } from '@/theme';

export default function MyEvents() {
  const { t, l } = useLang();
  const { celebrationId, setCelebrationId } = useSession();
  const { data } = useAsync(() => events.listMine(), []);
  const n = now();
  const live = (data ?? []).filter((c) => new Date(c.startsAt) <= n && new Date(c.endsAt) >= n);
  const soon = (data ?? []).filter((c) => new Date(c.startsAt) > n);
  const past = (data ?? []).filter((c) => new Date(c.endsAt) < n);

  const open = (c: Celebration) => { setCelebrationId(c.id); router.replace('/home'); };
  const meta = (c: Celebration) => `${t(`myEvents.role.${c.myRole}`)} · ${dateRange(t, new Date(c.startsAt), new Date(c.endsAt))}`;
  const selected = (c: Celebration) => (c.id === celebrationId ? { selected: true } : undefined);

  const hero = (c: Celebration) => (
    <Pressable key={c.id} onPress={() => open(c)} accessibilityRole="button" accessibilityState={selected(c)}
      style={({ pressed }) => [styles.heroCard, pressed && { opacity: 0.85 }]}>
      <View style={[styles.heroTop, { backgroundColor: c.coverAccent }]}>
        <View style={styles.badge}><Txt font="bodySemi" size={12}>{t('myEvents.liveBadge')}</Txt></View>
        <Txt font="display" size={26} color={colors.ivory} numberOfLines={1}>{l(c.title)}</Txt>
      </View>
      <View style={styles.heroFoot}>
        <Txt size={13} color={colors.inkSoft}>{meta(c)}</Txt>
        {c.guestCount ? <Txt size={13} color={colors.inkSoft}>{t('myEvents.joined', { count: c.guestCount })}</Txt> : null}
      </View>
    </Pressable>
  );
  const row = (c: Celebration) => (
    <Pressable key={c.id} onPress={() => open(c)} accessibilityRole="button" accessibilityState={selected(c)}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt font="bodySemi" size={15} numberOfLines={1}>{l(c.title)}</Txt>
        <Txt size={13} color={colors.muted}>{meta(c)}</Txt>
      </View>
      {c.subEventCount ? <Txt size={13} color={colors.muted}>{t('myEvents.parts', { count: c.subEventCount })}</Txt> : null}
    </Pressable>
  );
  const album = (c: Celebration) => (
    <Pressable key={c.id} onPress={() => open(c)} accessibilityRole="button" accessibilityState={selected(c)}
      style={({ pressed }) => [styles.album, pressed && { opacity: 0.85 }]}>
      <View style={[styles.swatch, { backgroundColor: c.coverAccent }]} />
      <Txt font="bodySemi" size={13} numberOfLines={1}>{l(c.title)}</Txt>
      <Txt size={13} color={colors.muted} numberOfLines={1}>{dateRange(t, new Date(c.startsAt), new Date(c.endsAt))}</Txt>
    </Pressable>
  );

  return (
    <Page>
      <TopBar left={<Txt font="display" size={34} accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1 }}>{t('myEvents.title')}</Txt>}
        right={<Button label={t('myEvents.newEvent')} height={44} size={14} onPress={() => router.push('/admin/create')} />} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 14, gap: 14, paddingBottom: 32 }}>
        {live.length ? <Txt font="bodySemi" size={12} color={colors.muted} style={styles.h}>{t('myEvents.now')} · {live.length}</Txt> : null}
        {live.map(hero)}
        {soon.length ? <Txt font="bodySemi" size={12} color={colors.muted} style={[styles.h, { marginTop: 4 }]}>{t('myEvents.comingUp')}</Txt> : null}
        {soon.map(row)}
        {past.length ? <Txt font="bodySemi" size={12} color={colors.muted} style={[styles.h, { marginTop: 4 }]}>{t('myEvents.albums')}</Txt> : null}
        {past.length ? <View style={styles.grid}>{past.map(album)}</View> : null}
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  h: { letterSpacing: 0.7, textTransform: 'uppercase' },
  heroCard: { borderRadius: radius.hero, overflow: 'hidden', backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  heroTop: { height: 96, padding: 14, justifyContent: 'space-between' },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.marigold, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill },
  heroFoot: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.card, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  album: { width: '48.5%', padding: 12, gap: 2, borderRadius: radius.card, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  swatch: { height: 56, borderRadius: 10, marginBottom: 6 },
});
