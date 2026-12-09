import { useState, useCallback, useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon, PhotoTile, RoundButton, Txt, useAsync } from '@/components/ui';
import { useLang } from '@/i18n';
import { addToCalendar, openDirections, useInCalendar } from '@/lib/actions';
import { partStatus, dateRange, dayMonth, relativeStart, timeRange, weekday } from '@/lib/dates';
import { homeOrder } from '@/lib/homeOrder';
import { initials, useSession } from '@/lib/session';
import { Toast, useToast } from '@/components/kit';
import { ShareSheet } from '@/components/ShareSheet';
import { DownloadSheet } from '@/components/DownloadSheet';
import { useBioGate } from '@/components/BioSheet';
import { events, now, photoService, SubEvent, inbox, isAdminRole } from '@/services';
import { hasUnseenPatrika, loadPublished } from '@/patrika/published';
import { colors, radius } from '@/theme';

const GRID = 9;

/** One Function: its plan, then its photos as a grid. The live one is filled with its accent. */
function FunctionSection({ s }: { s: SubEvent }) {
  const { t, l, pn } = useLang();
  const { width } = useWindowDimensions();
  const inCal = useInCalendar(s.id);
  const { data } = useAsync(() => photoService.forSubEvent(s.id), [s.id, s.photoCount]);
  const n = now();
  const start = new Date(s.startsAt);
  const status = partStatus(s.startsAt, s.endsAt, n, s.timeTbd);
  const live = status === 'live';
  const done = status === 'done';
  const shots = (data ?? []).slice(0, GRID);
  const tile = (width - 40 - 8) / 3;
  const openAll = () => router.push({ pathname: '/event/[id]', params: { id: s.id } });

  return (
    <View style={styles.section}>
      <View style={[styles.plan, live && { backgroundColor: s.accent, borderWidth: 0 }]}>
        <View style={styles.meta}>
          <Txt font="bodySemi" size={13} color={live ? colors.ink : colors.muted} style={{ fontVariant: ['tabular-nums'] }}>
            {dayMonth(t, start, true)} · {weekday(t, start)} · {s.timeTbd ? t('editEvent.timeTbd') : timeRange(t, start, s.endsAt ? new Date(s.endsAt) : undefined)}
          </Txt>
          {live ? (
            <View style={styles.livePill}><Txt font="bodySemi" size={12} color={colors.ivory}>{t('common.liveNow')}</Txt></View>
          ) : !done ? (
            <Txt font="bodySemi" size={13} color={colors.maroon}>{relativeStart(t, start, n)}</Txt>
          ) : null}
        </View>
        <Pressable onPress={openAll} accessibilityRole="link">
          <Txt font="display" size={live ? 38 : 30} accessibilityRole="header" latin>{pn(s.name)}</Txt>
        </Pressable>
        <Txt size={14} color={live ? colors.inkSoft : colors.muted}>
          {l(s.place)}{s.dress ? `\n${t('common.wear', { dress: l(s.dress) })}` : ''}
        </Txt>
        {s.note ? <Txt size={13} color={live ? colors.inkSoft : colors.muted}>{l(s.note)}</Txt> : null}
        {!done ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <Button label={t('common.directions')} icon="pin" height={44} size={14} variant={live ? 'ink' : 'soft'} style={{ flex: 1, paddingHorizontal: 8 }} onPress={() => openDirections(s)} />
            <Button label={inCal ? t('itinerary.inCalendar') : t('common.addToCalendar')} icon={inCal ? 'check' : 'calendar'} height={44} size={14}
              variant={live ? 'outline' : 'soft'} style={{ flex: 1, paddingHorizontal: 8 }} onPress={() => addToCalendar(t, s)} />
          </View>
        ) : null}
      </View>

      {shots.length ? (
        <>
          <View style={styles.grid}>
            {shots.map((p) => (
              <PhotoTile key={p.id} uri={p.thumb ?? p.uri} accent={s.accent} style={{ width: tile, height: tile, borderRadius: radius.tile }}
                label={t('event.openPhoto', { name: p.uploadedBy.name })}
                onPress={() => router.push({ pathname: '/photo/[id]', params: { id: p.id } })} />
            ))}
          </View>
          {s.photoCount > shots.length ? (
            <Pressable onPress={openAll} accessibilityRole="link" hitSlop={8} style={{ alignSelf: 'flex-start' }}>
              <Txt font="bodySemi" size={14} color={colors.maroon}>{t('home.seeAll')} · {t('common.photos', { count: s.photoCount })}</Txt>
            </Pressable>
          ) : null}
        </>
      ) : (
        <View style={styles.empty}>
          <Icon name="images" size={18} color={colors.muted} />
          <Txt size={13} color={colors.muted} style={{ flex: 1 }}>{t('event.empty', { name: pn(s.name) })}</Txt>
        </View>
      )}
    </View>
  );
}

export default function Home() {
  const [sharing, setSharing] = useState(false);
  const [dl, setDl] = useState(false);
  const [toast, show] = useToast();
  const { t, l } = useLang();
  const insets = useSafeAreaInsets();
  const { user, celebrationId } = useSession();
  const { withBio, sheet: bioSheet } = useBioGate(celebrationId);
  const { data: c, reload: reloadC } = useAsync(() => events.get(celebrationId), [celebrationId]);
  const { data: subs, reload: reloadSubs } = useAsync(() => events.subEvents(celebrationId), [celebrationId]);
  // Refresh when coming back from an edit or upload, so a changed venue, time or new photo shows at once.
  useFocusEffect(useCallback(() => { reloadC(); reloadSubs(); }, [reloadC, reloadSubs]));
  const { data: notices } = useAsync(() => inbox.list(), [user?.id]);
  const UNREAD = (notices ?? []).filter((x) => !x.read).length;
  const ordered = homeOrder(subs ?? [], now());
  const hasPhotos = ordered.some((s) => s.photoCount > 0);
  // The Patrika: a replay button when one is published, and a republished version plays once more on open.
  const { data: published } = useAsync(() => loadPublished(celebrationId), [celebrationId]);
  useEffect(() => {
    let alive = true;
    hasUnseenPatrika(celebrationId, true).then((unseen) => { if (alive && unseen) router.push('/patrika/play'); });
    return () => { alive = false; };
  }, [celebrationId]);

  return (
    <>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerTop}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Txt font="bodyMedium" size={12} color={colors.muted} style={[styles.caps, { flexShrink: 1 }]} numberOfLines={1}>
              {c ? dateRange(t, new Date(c.startsAt), new Date(c.endsAt)) : ' '}
            </Txt>
            {c && isAdminRole(c.myRole) ? (
              <Pressable onPress={() => router.push('/admin')} accessibilityRole="link" accessibilityLabel={t('dash.youreAdmin')} hitSlop={8}
                style={({ pressed }) => [styles.adminPill, pressed && { opacity: 0.8 }]}>
                <Icon name="settings" size={12} color={colors.ivory} />
                <Txt font="bodySemi" size={11} color={colors.ivory} style={{ lineHeight: 14 }}>{t('myEvents.role.admin')}</Txt>
              </Pressable>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            {published ? <RoundButton icon="sparkle" label={t('patrika.replay')} onPress={() => router.push({ pathname: '/patrika/play', params: { replay: '1' } })} /> : null}
            <RoundButton icon="share" label={t('invite.shareEvent')} onPress={() => setSharing(true)} />
            <RoundButton label={t('home.notifications', { count: UNREAD })} onPress={() => router.push('/notifications')}>
              <Icon name="bell" />
              {UNREAD ? <View style={styles.badge}><Txt font="bodyBold" size={11} color={colors.ivory} style={{ lineHeight: 14 }}>{UNREAD}</Txt></View> : null}
            </RoundButton>
            <Pressable onPress={() => router.push('/profile')} accessibilityRole="button" accessibilityLabel={t('home.profile')} hitSlop={6}
              style={({ pressed }) => [styles.avatar, pressed && { opacity: 0.8 }]}>
              {user?.avatar ? <Image source={{ uri: user.avatar }} style={StyleSheet.absoluteFill} contentFit="cover" /> :
                (user?.name?.trim() ? <Txt font="bodySemi" size={14} color={colors.ivory}>{initials(user.name)}</Txt> : <Icon name="user" size={18} color={colors.ivory} />)}
            </Pressable>
          </View>
        </View>
        <View style={styles.titleRow}>
          <Txt font="display" size={28} color={colors.maroon} numberOfLines={2} style={{ flex: 1 }} accessibilityRole="header">{c ? l(c.title) : ' '}</Txt>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 4, paddingBottom: insets.bottom + 104, gap: 36 }}>
        {ordered.map((s) => <FunctionSection key={s.id} s={s} />)}
        {hasPhotos ? (
          <View style={styles.more}>
            <Button label={t('story.downloadAll')} height={44} size={14} style={{ paddingHorizontal: 18 }} onPress={() => withBio(() => setDl(true))} />
            <Button label={t('story.photosOfMe')} variant="quiet" height={44} size={14} style={{ paddingHorizontal: 18 }} onPress={() => router.push('/photos-of-me')} />
          </View>
        ) : null}
      </ScrollView>

      <Pressable onPress={() => router.push('/upload')} accessibilityRole="button" accessibilityLabel={t('common.uploadPhotos')}
        style={({ pressed }) => [styles.fab, { bottom: insets.bottom + 20 }, pressed && { opacity: 0.85 }]}>
        <Icon name="upload" size={20} color={colors.ivory} />
        <Txt font="bodySemi" size={15} color={colors.ivory}>{t('common.uploadPhotos')}</Txt>
      </Pressable>

      {c ? <ShareSheet c={c} visible={sharing} onClose={() => setSharing(false)} onToast={show} /> : null}
      {bioSheet}
      <DownloadSheet visible={dl} onClose={() => setDl(false)} cid={celebrationId} eventName={c ? c.title.en : ''} subs={ordered} myId={user?.id} />
      <Toast text={toast} />
    </>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 12, gap: 6 },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  caps: { textTransform: 'uppercase', letterSpacing: 0.9 },
  badge: { position: 'absolute', top: 1, right: 1, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.maroon, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  adminPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 22, borderRadius: 11, backgroundColor: colors.maroon },
  avatar: { width: 40, height: 40, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.maroon, alignItems: 'center', justifyContent: 'center' },
  section: { paddingHorizontal: 20, gap: 10 },
  plan: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, borderRadius: radius.hero, padding: 18, gap: 6 },
  meta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  livePill: { backgroundColor: colors.ink, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.card, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.lineStrong },
  more: { paddingHorizontal: 20, flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  fab: {
    position: 'absolute', right: 20, height: 56, paddingHorizontal: 22, borderRadius: 28, backgroundColor: colors.ink,
    flexDirection: 'row', alignItems: 'center', gap: 8,
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
});
