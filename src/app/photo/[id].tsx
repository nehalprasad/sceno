import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { CommonActions } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import * as MediaLibrary from 'expo-media-library/legacy';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton, Icon, LangToggle, Txt, useAsync } from '@/components/ui';
import { Toast, useToast } from '@/components/kit';
import { ZoomableImage } from '@/components/ZoomableImage';
import { useBioGate } from '@/components/BioSheet';
import { useLang } from '@/i18n';
import { dayMonth, hhmm } from '@/lib/dates';
import { saveUrl } from '@/lib/webFiles';
import { useCanSavePhotos, useSession } from '@/lib/session';
import { photosAt } from '@/lib/timeMarks';
import { events, moderation, Photo, photoService } from '@/services';
import { colors } from '@/theme';
import { useAppSize } from '@/lib/appSize';

const DARK = '#140C09';

export default function PhotoViewer() {
  // `slot` (a time line mark, in ms, of Function `sub`) means the viewer was opened from that mark: Close lands on its full list.
  const { id, sub: slotSub, slot } = useLocalSearchParams<{ id: string; sub?: string; slot?: string }>();
  const navigation = useNavigation();
  const { t, pn } = useLang();
  const insets = useSafeAreaInsets();
  const { width, height } = useAppSize();
  const { celebrationId } = useSession();
  const canSave = useCanSavePhotos();
  const [toast, show] = useToast();
  // A reload on web lands here with nothing loaded yet: open the Wedding first, so its Function and photos can be found.
  const { data: first } = useAsync(async () => { await events.get(celebrationId); return photoService.get(id!); }, [id, celebrationId]);
  const { data: all, reload } = useAsync(() => (first ? photoService.forSubEvent(first.subEventId) : Promise.resolve([] as Photo[])), [first?.subEventId]);
  // Opened from a time mark, swiping stays within that mark's photos ("1 of 5"), not the whole Function's.
  const list = useMemo(() => (slot && all ? photosAt(all, Number(slot)) : all), [all, slot]);
  const { data: sub } = useAsync(() => (first ? events.subEvent(first.subEventId) : Promise.resolve(undefined)), [first?.subEventId]);
  const { data: c } = useAsync(() => events.get(celebrationId), [celebrationId]);
  const start = useMemo(() => Math.max(0, (list ?? []).findIndex((p) => p.id === id)), [list, id]);
  const [index, setIndex] = useState<number | null>(null);
  // While a photo is zoomed, a drag moves around it instead of paging to the next one.
  const [zoomed, setZoomed] = useState(false);
  const { withBio, sheet: bioSheet } = useBioGate(celebrationId);
  const listRef = useRef<FlatList<Photo>>(null);
  // Once the viewer has faded in and covers the screen, slip the mark's full list in underneath it. Close is then a
  // plain back that uncovers the list, with no glimpse of the time line in between.
  useEffect(() => {
    if (!slot || !slotSub) return;
    const timer = setTimeout(() => {
      const state = navigation.getState();
      if (!state) return;
      const routes = state.routes;
      const top = routes[routes.length - 1]!;
      if (routes[routes.length - 2]?.name === 'timeline/slot') return;
      navigation.dispatch(CommonActions.reset({
        ...state,
        routes: [...routes.slice(0, -1), { name: 'timeline/slot', params: { sub: slotSub, at: slot } }, top],
        index: routes.length,
      } as never));
    }, 500);
    return () => clearTimeout(timer);
  }, [slot, slotSub, navigation]);
  const goTo = (k: number) => { listRef.current?.scrollToIndex({ index: k, animated: true }); setIndex(k); };

  // Web: a mouse can't swipe, so the arrow keys and the arrow buttons page through the photos.
  useEffect(() => {
    if (Platform.OS !== 'web' || !list?.length) return;
    const cur = Math.min(index ?? start, list.length - 1);
    const onKey = (e: KeyboardEvent) => {
      const k = cur + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0);
      if (k === cur || k < 0 || k >= list.length) return;
      listRef.current?.scrollToIndex({ index: k, animated: true }); setIndex(k);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [list, index, start]);

  // Dark while loading too, so opening a photo never flashes a light screen.
  if (!first || !list?.length || !sub) return <View style={{ flex: 1, backgroundColor: DARK }} />;
  const i = Math.min(index ?? start, list.length - 1);
  const p = list[i];
  const isAdmin = c?.myRole === 'admin' || c?.myRole === 'coadmin';
  const stageH = height - insets.top - insets.bottom - (isAdmin ? 330 : 270);

  async function download() {
    if (Platform.OS === 'web') {
      try { await saveUrl(p.uri, `sceno-${p.id.replace(/[^\w-]/g, '')}.jpg`); show(t('photo.downloaded')); } catch { show(t('common.somethingWrong')); }
      return;
    }
    const perm = await MediaLibrary.requestPermissionsAsync(true);
    if (!perm.granted) return show(t('upload.permission'));
    try { await MediaLibrary.saveToLibraryAsync(p.uri); show(t('photo.saved')); } catch { show(t('common.somethingWrong')); }
  }
  async function share() {
    const message = `${sub ? pn(sub.name) : ''} · ${p.uploadedBy.name}`;
    // Most desktop browsers have no share sheet: copy the photo's link instead of failing silently.
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && !navigator.share) {
      await Clipboard.setStringAsync(p.uri); show(t('invite.copied')); return;
    }
    await Share.share({ url: p.uri, message }).catch(() => {});
  }
  async function act(state: 'hidden' | 'deleted') {
    await moderation.remove(celebrationId, [p.id], state);
    show(t(state === 'hidden' ? 'photo.hidden' : 'photo.deleted'));
    if (list!.length <= 1) router.back(); else reload();
  }

  return (
    <View style={{ flex: 1, backgroundColor: DARK, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }}>
      <StatusBar style="light" />
      <View style={styles.top}>
        <BackButton icon="close" dark />
        <Txt font="bodySemi" size={14} color="#EFD28A" style={{ fontVariant: ['tabular-nums'] }}>{t('photo.counter', { n: i + 1, total: list.length })}</Txt>
        <LangToggle />
      </View>

      <View>
      <FlatList
        ref={listRef} data={list} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEnabled={!zoomed}
        initialScrollIndex={start} getItemLayout={(_, n) => ({ length: width, offset: width * n, index: n })}
        keyExtractor={(x) => x.id} style={{ flexGrow: 0, marginTop: 12 }}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        // Browsers send no momentum events; follow the scroll position instead.
        onScroll={web ? (e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width)) : undefined} scrollEventThrottle={100}
        renderItem={({ item }) => (
          <View style={{ width, height: stageH, paddingHorizontal: 8 }} accessible accessibilityRole="image" accessibilityLabel={t('event.openPhoto', { name: item.uploadedBy.name })}>
            {/* Whole photo, never cropped. Pinch or double-tap to zoom. */}
            <ZoomableImage uri={item.medium ?? item.uri} full={item.medium ? item.uri : undefined} placeholder={item.thumb} width={width - 16} height={stageH} onZoomChange={setZoomed} />
          </View>
        )}
      />
      {web && i > 0 ? (
        <Pressable onPress={() => goTo(i - 1)} accessibilityRole="button" accessibilityLabel={t('photo.prev')} style={[styles.arrow, { left: 14, top: 12 + stageH / 2 - 22 }]}>
          <Icon name="back" size={20} color={colors.ivory} />
        </Pressable>
      ) : null}
      {web && i < list.length - 1 ? (
        <Pressable onPress={() => goTo(i + 1)} accessibilityRole="button" accessibilityLabel={t('photo.next')} style={[styles.arrow, { right: 14, top: 12 + stageH / 2 - 22 }]}>
          <Icon name="chevron" size={20} color={colors.ivory} />
        </Pressable>
      ) : null}
      </View>
      <Txt size={12} color="rgba(251,246,238,0.6)" style={{ textAlign: 'center', marginTop: 8 }}>{t(web ? 'photo.swipeWeb' : 'photo.swipe')}</Txt>

      <View style={styles.info}>
        <Txt font="display" latin size={32} color={colors.marigold}>{pn(sub.name)}</Txt>
        <Txt size={14} color="rgba(251,246,238,0.8)">{t('photo.meta', { date: dayMonth(t, new Date(p.takenAt)), time: hhmm(new Date(p.takenAt)), name: p.uploadedBy.name })}</Txt>
      </View>
      <View style={styles.actions}>
        {canSave ? <DarkBtn label={t('photo.download')} onPress={() => withBio(download)} style={{ flex: 1 }} /> : null}
        {canSave ? (
          <DarkBtn label={t('photo.shareWa')} fill={colors.marigold} fg={colors.ink} style={{ flex: 1.6 }}
            onPress={() => withBio(share)} />
        ) : null}
        <DarkBtn label={t('photo.report')} style={{ flex: 1 }} onPress={async () => { await moderation.report(celebrationId, p.id); show(t('photo.reported')); }} />
      </View>
      {isAdmin ? (
        <View style={styles.admin}>
          <Txt font="bodySemi" size={12} color="rgba(251,246,238,0.6)" style={{ flex: 1, letterSpacing: 0.7, textTransform: 'uppercase' }}>{t('photo.admin')}</Txt>
          <DarkBtn label={t('photo.hide')} h={40} size={13} style={{ paddingHorizontal: 16 }} onPress={() => act('hidden')} />
          <DarkBtn label={t('photo.delete')} h={40} size={13} fill={colors.maroon} style={{ paddingHorizontal: 16 }}
            onPress={() => Alert.alert(t('moderate.confirmTitle', { count: 1 }), t('moderate.confirmBody', { name: sub.name }), [
              { text: t('common.cancel'), style: 'cancel' }, { text: t('photo.delete'), style: 'destructive', onPress: () => act('deleted') },
            ])} />
        </View>
      ) : null}
      <Toast text={toast} />
      {bioSheet}
    </View>
  );
}

// Pill button for the dark viewer: outlined by default, filled when `fill` is set.
function DarkBtn({ label, onPress, fill, fg = colors.ivory, h = 48, size = 14, style }: {
  label: string; onPress: () => void; fill?: string; fg?: string; h?: number; size?: number; style?: object;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [{ height: h, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
        backgroundColor: fill ?? 'transparent', borderWidth: fill ? 0 : 1, borderColor: 'rgba(251,246,238,0.35)', opacity: pressed ? 0.82 : 1 }, style]}>
      <Txt font="bodySemi" size={size} color={fg} numberOfLines={1}>{label}</Txt>
    </Pressable>
  );
}

const web = Platform.OS === 'web';

const styles = StyleSheet.create({
  arrow: { position: 'absolute', width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(42,26,20,0.55)', alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 },
  info: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14, gap: 4, marginTop: 'auto' },
  actions: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 20 },
  admin: { flexDirection: 'row', gap: 8, alignItems: 'center', marginHorizontal: 20, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(251,246,238,0.15)' },
});
