import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Href, router } from 'expo-router';
import { Icon, IconName, Txt, useAsync } from '@/components/ui';
import { Page, TopBar } from '@/components/kit';
import { useLang } from '@/i18n';
import { hhmm, sameDay } from '@/lib/dates';
import { inbox, Notice, now } from '@/services';
import { colors, radius } from '@/theme';

const KIND_ICON: Record<Notice['kind'], IconName> = { photos: 'images', you: 'user', reminder: 'calendar', change: 'pin', album: 'sparkle', mine: 'upload' };
const KIND_BG: Record<Notice['kind'], string> = { photos: colors.marigold, you: '#D9892B', reminder: '#B04A8C', change: colors.maroon, album: '#7E9B5B', mine: '#A3B57A' };
const ROUND: Notice['kind'][] = ['you', 'mine'];

export default function Notifications() {
  const { t, l } = useLang();
  const [tab, setTab] = useState('all');
  const { data, reload } = useAsync(() => inbox.list(), []);
  const n = now();
  const list = (data ?? []).filter((x) => tab === 'all' || !x.read);
  const unread = (data ?? []).filter((x) => !x.read).length;
  const when = (iso: string) => {
    const mins = Math.round((n.getTime() - new Date(iso).getTime()) / 60000);
    return mins < 60 ? t('notif.minAgo', { count: mins }) : sameDay(new Date(iso), n) ? t('notif.hAgo', { count: Math.round(mins / 60) }) : hhmm(new Date(iso));
  };
  const today = list.filter((x) => sameDay(new Date(x.at), n));
  const earlier = list.filter((x) => !sameDay(new Date(x.at), n));

  const row = (x: Notice) => (
    <Pressable key={x.id} accessibilityRole="link" style={({ pressed }) => [styles.row, !x.read && styles.rowUnread, pressed && { opacity: 0.8 }]}
      onPress={async () => { await inbox.markRead(x.id); reload(); if (x.link) router.push(x.link as Href); }}>
      <View style={[styles.icon, { backgroundColor: KIND_BG[x.kind], borderRadius: ROUND.includes(x.kind) ? 24 : 10 }]}>
        <Icon name={KIND_ICON[x.kind]} size={20} color={x.kind === 'photos' ? colors.ink : colors.ivory} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt size={14} font={x.read ? 'body' : 'bodySemi'} style={{ lineHeight: 20 }}>{l(x.text)}</Txt>
        <Txt size={12} color={colors.muted}>{when(x.at)}</Txt>
      </View>
      {!x.read ? <View style={styles.unreadDot} accessibilityLabel={t('notif.unreadLabel')} /> : null}
    </Pressable>
  );
  const chip = (key: string, label: string) => {
    const on = tab === key;
    return (
      <Pressable key={key} onPress={() => setTab(key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]}>
        <Txt font={on ? 'bodySemi' : 'bodyMedium'} size={13} color={on ? colors.ivory : colors.ink}>{label}</Txt>
      </Pressable>
    );
  };

  return (
    <Page pad={false}>
      <View style={styles.top}>
        <TopBar />
        <View style={styles.head}>
          <Txt font="display" size={34} accessibilityRole="header" style={{ flexShrink: 1 }}>{t('notif.title')}</Txt>
          <Pressable disabled={!unread} onPress={async () => { await inbox.markAllRead(); reload(); }} accessibilityRole="button" hitSlop={4} style={{ height: 36, justifyContent: 'center', paddingHorizontal: 4, opacity: unread ? 1 : 0.4 }}>
            <Txt font="bodySemi" size={14} color={colors.maroon}>{t('notif.markAll')}</Txt>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="tablist">
          {chip('all', t('notif.all'))}{chip('unread', t('notif.unread', { count: unread }))}
        </View>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}>
        {!list.length ? <Txt color={colors.muted} style={{ paddingHorizontal: 20, paddingTop: 12 }}>{t('notif.empty')}</Txt> : null}
        {today.length ? <Txt font="bodySemi" size={13} color={colors.muted} style={styles.h}>{t('notif.today')}</Txt> : null}
        {today.map(row)}
        {earlier.length ? <Txt font="bodySemi" size={13} color={colors.muted} style={styles.h}>{t('notif.yesterday')}</Txt> : null}
        {earlier.map(row)}
        <Pressable onPress={() => router.push('/settings')} accessibilityRole="link" style={styles.footer}>
          <Txt size={13} color={colors.inkSoft} style={{ lineHeight: 20 }}>{t('notif.footer')} <Txt font="bodySemi" size={13} color={colors.maroon}>{t('notif.footerLink')}</Txt></Txt>
        </Pressable>
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 20, paddingBottom: 8, gap: 10 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.paper, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  h: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingHorizontal: 20, paddingVertical: 12 },
  rowUnread: { backgroundColor: '#FFF8E6' },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  unreadDot: { width: 8, height: 8, marginTop: 6, borderRadius: 4, backgroundColor: colors.maroon },
  footer: { marginTop: 'auto', marginHorizontal: 20, paddingTop: 12, paddingHorizontal: 14, paddingBottom: 12, borderRadius: radius.card, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
});
