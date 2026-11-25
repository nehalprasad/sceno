import { useRef, useState, useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Button, PhotoTile, Txt, useAsync } from '@/components/ui';
import { Page, Toast, TopBar, useToast } from '@/components/kit';
import { DownloadSheet } from '@/components/DownloadSheet';
import { useBioGate } from '@/components/BioSheet';
import { downloadable } from '@/lib/downloadAll';
import { zipAndShare } from '@/lib/zipPart';
import { useLang } from '@/i18n';
import { dayMonth } from '@/lib/dates';
import { useSession } from '@/lib/session';
import { events, now, photoService, SubEvent, uploads } from '@/services';
import { colors, radius } from '@/theme';


/** One part on the timeline: dot, name with date and count, a strip of four photos, and "ZIP" to save that part as one file. */
function Chapter({ s, missed, myId, toast, withBio }: { s: SubEvent; missed: boolean; myId?: string; toast: (m: string) => void; withBio: (go: () => void) => void }) {
  const { t, pn } = useLang();
  const { width } = useWindowDimensions();
  const { data } = useAsync(() => photoService.forSubEvent(s.id), [s.id]);
  const shots = (data ?? []).slice(0, 4);
  const tile = (width - 44 - 20 - 12) / 4;
  const open = (id: string) => router.push({ pathname: '/photo/[id]', params: { id } });
  const [prog, setProg] = useState<{ done: number; total: number } | null>(null);
  const stop = useRef(false);
  const zip = async () => {
    if (prog) { stop.current = true; return; }
    stop.current = false; setProg({ done: 0, total: 0 });
    try {
      const photos = downloadable(await photoService.forSubEvent(s.id), myId);
      const r = await zipAndShare(s.name, photos, (done, total) => setProg({ done, total }), () => stop.current);
      if (r === 'empty') toast(t('story.zipEmpty'));
    } catch { toast(t('common.somethingWrong')); }
    setProg(null);
  };
  return (
    <View style={styles.chapter}>
      <View style={[styles.dot, { backgroundColor: s.accent }]} />
      <View style={styles.chapterHead}>
        <Pressable onPress={() => router.push({ pathname: '/event/[id]', params: { id: s.id } })} accessibilityRole="link" style={{ flexShrink: 1 }}>
          <Txt font="display" latin size={22}>{pn(s.name)}</Txt>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Txt size={13} color={colors.muted}>{dayMonth(t, new Date(s.startsAt), true)} · {s.photoCount}</Txt>
          <Pressable onPress={() => (prog ? zip() : withBio(zip))} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('story.zipLabel', { name: s.name })}>
            <Txt font="bodySemi" size={13} color={colors.maroon}>{prog ? t('story.zipping', { done: prog.done, total: prog.total || '…' }) : t('story.zip')}</Txt>
          </Pressable>
        </View>
      </View>
      {shots.length ? (
        <View style={styles.strip}>
          {shots.map((p) => (
            <PhotoTile key={p.id} uri={p.thumb ?? p.uri} accent={s.accent} style={{ width: tile, height: tile, borderRadius: radius.tile }} onPress={() => open(p.id)} label={t('event.openPhoto', { name: p.uploadedBy.name })} />
          ))}
        </View>
      ) : <Txt size={13} color={colors.muted}>{t('event.empty', { name: s.name })}</Txt>}
      {missed && shots.length ? <Txt size={13} color={colors.maroon} font="bodySemi">{t('story.missed')}</Txt> : null}
    </View>
  );
}

export default function Story() {
  const { t, l } = useLang();
  const { celebrationId, user } = useSession();
  const { data: mine } = useAsync(() => uploads.mine(celebrationId, user?.id ?? ''), [celebrationId, user?.id]);
  const [toast, show] = useToast();
  const [dl, setDl] = useState(false);
  const { withBio, sheet: bioSheet } = useBioGate(celebrationId);
  const { data: c, reload: reloadC } = useAsync(() => events.get(celebrationId), [celebrationId]);
  const { data: subs, reload: reloadSubs } = useAsync(() => events.subEvents(celebrationId), [celebrationId]);
  // Refresh when coming back from an edit screen, so a changed venue or time shows at once.
  useFocusEffect(useCallback(() => { reloadC(); reloadSubs(); }, [reloadC, reloadSubs]));
  const shown = (subs ?? []).filter((s) => c?.published || new Date(s.startsAt) <= now());
  const total = (subs ?? []).reduce((a, s) => a + s.photoCount, 0);

  return (
    <Page>
      <View style={styles.head}>
        <TopBar left={<Txt size={12} color={colors.muted} style={{ letterSpacing: 1, textTransform: 'uppercase' }}>{t('story.kicker')}</Txt>} />
        <Txt font="display" size={40} color={colors.maroon} accessibilityRole="header">{c ? l(c.title) : ' '}</Txt>
        <Txt size={14} color={colors.inkSoft}>{t('story.meta', { photos: total.toLocaleString('en-IN'), guests: c?.guestCount ?? 0, events: subs?.length ?? 0 })}</Txt>
        {c && !c.published ? <Txt size={14} color={colors.muted}>{t('story.notPublished')}</Txt> : null}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <Button label={t('story.downloadAll')} height={44} size={14} style={{ paddingHorizontal: 18 }} onPress={() => withBio(() => setDl(true))} disabled={!shown.length} />
          <Button label={t('story.photosOfMe')} variant="quiet" height={44} size={14} style={{ paddingHorizontal: 18 }} onPress={() => router.push('/photos-of-me')} />
        </View>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 18, paddingBottom: 32 }}>
        <View style={styles.timeline}>
          <View style={styles.rail} />
          {shown.map((s) => (
            <Chapter key={s.id} s={s} myId={user?.id} toast={show} withBio={withBio} missed={!!mine && !mine.some((p) => p.subEventId === s.id)} />
          ))}
        </View>
      </ScrollView>
      <Toast text={toast} />
      {bioSheet}
      <DownloadSheet visible={dl} onClose={() => setDl(false)} cid={celebrationId} eventName={c ? c.title.en : ''} subs={shown} myId={user?.id} />
    </Page>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
  timeline: { position: 'relative', paddingLeft: 24, gap: 18 },
  rail: { position: 'absolute', left: 6, top: 6, bottom: 0, width: 2, backgroundColor: colors.line },
  chapter: { gap: 8, position: 'relative' },
  dot: { position: 'absolute', left: -24, top: 6, width: 12, height: 12, borderRadius: 6 },
  chapterHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  strip: { flexDirection: 'row', gap: 4 },
});
