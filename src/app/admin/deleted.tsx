import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, PhotoTile, Txt, useAsync } from '@/components/ui';
import { Page, TopBar } from '@/components/kit';
import { useLang } from '@/i18n';
import { useSession } from '@/lib/session';
import { events, moderation, now } from '@/services';
import { colors, eventAccents, radius } from '@/theme';
import { ReverifyModal } from '@/components/ReverifyModal';
import { useAppSize } from '@/lib/appSize';

const KEEP_DAYS = 30;
const DANGER = '#A3272F';

export default function Deleted() {
  const { celebrationId } = useSession();
  const { t, pn } = useLang();
  const { width } = useAppSize();
  const { data, reload } = useAsync(() => moderation.list(celebrationId), [celebrationId]);
  // Photos are deleted from other screens (the photo viewer, Moderate); refresh whenever this screen comes back into view.
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  const { data: subs } = useAsync(() => events.subEvents(celebrationId), [celebrationId]);
  const [tab, setTab] = useState<'deleted' | 'hidden'>('deleted');
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const all = data ?? [];
  const list = all.filter((r) => r.state === tab);
  const tile = Math.floor((width - 40 - 12) / 4);
  const daysLeft = (at: string) => Math.max(1, KEEP_DAYS - Math.floor((now().getTime() - new Date(at).getTime()) / 86400000));
  const groups = (subs ?? []).map((s) => ({ s, items: list.filter((r) => r.photo.subEventId === s.id) })).filter((g) => g.items.length);
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const done = () => { setSel([]); setSelecting(false); reload(); };
  const [reverify, setReverify] = useState(false);
  // Permanent delete needs a fresh code; the server says 'reverify' when the 5-minute window is closed.
  async function purge() {
    try { await moderation.purge(celebrationId, sel); done(); }
    catch (e) { if ((e as Error).message === 'reverify') setReverify(true); else Alert.alert(t('common.somethingWrong')); }
  }

  return (
    <Page>
      <TopBar right={<Button label={selecting ? t('common.cancel') : t('deleted.select')} variant={selecting ? 'quiet' : 'ink'} height={36} size={13}
        onPress={() => { setSelecting(!selecting); setSel([]); }} />} />
      <Txt font="display" size={32} accessibilityRole="header" style={{ marginBottom: 12 }}>{t('deleted.title')}</Txt>
      <View style={styles.tabs} accessibilityRole="tablist">
        {(['deleted', 'hidden'] as const).map((k) => {
          const on = tab === k;
          return (
            <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { setTab(k); setSel([]); }}
              style={[styles.tab, on && styles.tabOn]}>
              <Txt font={on ? 'bodySemi' : 'bodyMedium'} size={15} color={on ? colors.maroon : colors.muted}>
                {t(k === 'deleted' ? 'deleted.tabDeleted' : 'deleted.tabHidden', { count: all.filter((r) => r.state === k).length })}
              </Txt>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.note}><Txt size={13} color={colors.inkSoft} style={{ lineHeight: 20 }}>{tab === 'deleted' ? t('deleted.note') : t('deleted.hiddenNote')}</Txt></View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
        {!groups.length ? <Txt color={colors.muted}>{t('deleted.empty')}</Txt> : null}
        {groups.map(({ s, items }) => (
          <View key={s.id} style={{ gap: 8, paddingTop: 8 }}>
            <View style={styles.head}>
              <Txt font="display" latin size={22}>{pn(s.name)}</Txt>
              <Txt size={13} color={colors.muted}>{t('deleted.count', { count: items.length })}</Txt>
            </View>
            <View style={styles.grid}>
              {items.map((r) => {
                const on = sel.includes(r.photo.id);
                const d = daysLeft(r.at);
                return (
                  <View key={r.photo.id} style={{ width: tile }}>
                    <PhotoTile uri={r.photo.thumb ?? r.photo.uri} accent={eventAccents[s.id] ?? s.accent} style={[{ width: tile, height: tile, borderRadius: radius.tile, opacity: 0.85 }, on && styles.on]}
                      onPress={selecting ? () => toggle(r.photo.id) : undefined} />
                    {on ? <View style={styles.badge} pointerEvents="none"><Txt font="bodyBold" size={12} color={colors.ivory}>{sel.indexOf(r.photo.id) + 1}</Txt></View>
                      : selecting ? <View style={styles.ring} pointerEvents="none" /> : null}
                    {tab === 'deleted' ? (
                      <View style={[styles.days, d <= 3 && { backgroundColor: colors.maroon }]} pointerEvents="none">
                        <Txt font="bodySemi" size={10} color={colors.paper} numberOfLines={1}>{t('deleted.daysLeft', { count: d })}</Txt>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
      {sel.length ? (
        <View style={styles.bar}>
          <Txt font="bodySemi" size={13} color={colors.muted}>{t('moderate.selected', { count: sel.length })}</Txt>
          <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label={t('deleted.restore')} height={52} style={{ flex: 1 }} onPress={async () => { await moderation.restore(celebrationId, sel); done(); }} />
          {tab === 'deleted' ? (
            <Pressable accessibilityRole="button" style={({ pressed }) => [styles.forever, pressed && { opacity: 0.82 }]}
              onPress={() => Alert.alert(t('deleted.forever'), t('deleted.foreverConfirm'), [{ text: t('common.cancel'), style: 'cancel' },
                { text: t('deleted.forever'), style: 'destructive', onPress: purge }])}>
              <Txt font="bodySemi" size={16} color={DANGER}>{t('deleted.forever')}</Txt>
            </Pressable>
          ) : null}
          </View>
        </View>
      ) : null}
      <ReverifyModal visible={reverify} onCancel={() => setReverify(false)} onVerified={() => { setReverify(false); purge(); }} />
    </Page>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 24, borderBottomWidth: 1, borderBottomColor: colors.line },
  tab: { height: 44, justifyContent: 'center', marginBottom: -1, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: colors.maroon },
  note: { marginVertical: 14, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.field, backgroundColor: '#F6EBD6' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  on: { borderWidth: 3, borderColor: colors.maroon, opacity: 1 },
  badge: { position: 'absolute', top: 5, right: 5, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.maroon, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', top: 5, right: 5, width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.paper },
  days: { position: 'absolute', left: 4, right: 4, bottom: 4, paddingHorizontal: 4, paddingVertical: 2, borderRadius: 4, backgroundColor: 'rgba(42,26,20,0.72)', alignItems: 'center' },
  bar: { gap: 10, paddingTop: 12, paddingBottom: 20, borderTopWidth: 1, borderTopColor: colors.line },
  forever: { flex: 1, height: 52, borderRadius: radius.pill, borderWidth: 1, borderColor: DANGER, alignItems: 'center', justifyContent: 'center' },
});
