import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { Button, Chip, Icon, IconName, Txt, useAsync } from '@/components/ui';
import { Page, Sheet, Toast, TopBar, useToast } from '@/components/kit';
import { inviteMessage, ShareSheet } from '@/components/ShareSheet';
import { shareInvite } from '@/lib/shareInvite';
import { useLang } from '@/i18n';
import { dateRange } from '@/lib/dates';
import { useSession } from '@/lib/session';
import { admin, events, people } from '@/services';
import { colors, fonts, fontsFor, radius } from '@/theme';

type Media = 'card' | 'video' | 'none';
const WA_BUBBLE = '#DCF3D0';
const WA_GREEN = '#1F6F43';
const BLUSH = '#F6E7E4';

export default function Invite() {
  const { t, l, lang, pn } = useLang();
  const { celebrationId } = useSession();
  const [toast, show] = useToast();
  const { data: c, reload } = useAsync(() => events.get(celebrationId), [celebrationId]);
  const { data: guests } = useAsync(() => people.list(celebrationId), [celebrationId]);
  const { data: stats } = useAsync(() => admin.stats(celebrationId), [celebrationId]);
  const [editing, setEditing] = useState(false);
  const [custom, setCustom] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Saved on the event, so every share (admin or guest) sends the same card/video and message.
  const media: Media = c?.inviteMedia ? (c.inviteMedia.kind === 'video' ? 'video' : 'card') : 'none';
  const mediaUri = c?.inviteMedia?.url;
  const [qr, setQr] = useState(false);
  const { data: subs } = useAsync(() => events.subEvents(celebrationId), [celebrationId]);
  const [picking, setPicking] = useState(false);
  const [parts, setParts] = useState<string[]>([]);
  const link = admin.inviteLink(c?.joinCode ?? celebrationId);
  const msg = custom ?? (c?.inviteTextI18n ? l(c.inviteTextI18n) : c?.inviteText) ?? (c ? inviteMessage(t, l, c) : '');
  const pending = (guests ?? []).filter((g) => !g.joined);

  async function choose(m: Media) {
    if (m === 'none') { setSaving(true); await admin.setInvite(celebrationId, { clearMedia: true }).finally(() => setSaving(false)); return reload(); }
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: [m === 'card' ? 'images' : 'videos'], videoMaxDuration: 30, quality: 0.85 });
    if (r.canceled) return;
    setSaving(true);
    try { await admin.setInvite(celebrationId, { mediaUri: r.assets[0].uri, kind: m === 'card' ? 'image' : 'video' }); reload(); }
    catch { show(t('common.somethingWrong')); }
    finally { setSaving(false); }
  }
  async function saveText() {
    setEditing(false);
    if (custom != null && custom !== c?.inviteText) await admin.setInvite(celebrationId, { text: custom.trim() || null }).catch(() => {});
  }
  async function share() {
    try { if (await shareInvite(`${msg}\n${link}`, c?.inviteMedia)) show(t('invite.captionCopied')); }
    catch { show(t('common.somethingWrong')); }
  }

  async function sharePartsLink() {
    if (!parts.length) return show(t('access.pickOne'));
    try {
      const partsLink = await admin.createPartsInvite(celebrationId, parts);
      setPicking(false); setParts([]);
      if (await shareInvite(`${msg}\n${partsLink}`, c?.inviteMedia)) show(t('invite.captionCopied'));
    } catch { show(t('common.somethingWrong')); }
  }

  const opt = (m: Media, icon: IconName, title: string, sub: string) => (
    <Pressable key={m} onPress={() => choose(m)} accessibilityRole="radio" accessibilityState={{ selected: media === m }}
      style={[styles.opt, media === m && styles.optOn]}>
      <Txt font={media === m ? 'bodySemi' : 'bodyMedium'} size={13} color={media === m ? colors.maroon : colors.ink}>{title}</Txt>
      <Txt size={11} color={media === m ? colors.maroon : colors.muted}>{sub}</Txt>
    </Pressable>
  );

  return (
    <Page>
      <TopBar />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 8, gap: 14, paddingBottom: 32 }}>
        <Txt font="display" size={34} accessibilityRole="header">{t('invite.title')}</Txt>
        <Txt font="bodySemi" size={14}>{t('invite.yours')}</Txt>
        <View style={styles.opts} accessibilityRole="radiogroup">
          {opt('card', 'images', t('invite.card'), t('invite.cardSub'))}
          {opt('video', 'camera', t('invite.video'), media === 'video' ? t('invite.videoSub') : t('invite.videoMax'))}
          {opt('none', 'sparkle', t('invite.none'), t('invite.noneSub'))}
        </View>

        <Txt font="bodySemi" size={14}>{t('invite.preview')}</Txt>
        <View>
          <View style={styles.bubble}>
            {saving ? <View style={[styles.media, styles.center]}><ActivityIndicator color={colors.maroon} /></View> :
              mediaUri && media === 'card' ? <Image source={{ uri: mediaUri }} style={styles.media} contentFit="contain" /> :
              <View style={[styles.media, { backgroundColor: c?.coverAccent ?? colors.maroon, alignItems: 'center', justifyContent: 'center' }]}>
                {media === 'video' ? <View style={styles.play}><Icon name="camera" size={22} color={colors.ivory} /><Txt font="bodySemi" size={12} color={colors.ivory}>{t('invite.video')}</Txt></View> : null}
                <Txt font="display" size={26} color={colors.ivory}>{c ? l(c.title) : ''}</Txt>
              </View>}
            {editing ? (
              <TextInput value={msg} onChangeText={setCustom} multiline autoFocus onBlur={saveText}
                style={{ fontSize: 15, color: colors.ink, fontFamily: fontsFor(lang).body, minHeight: 80 }} />
            ) : <Txt size={14} style={{ lineHeight: 20 }}>{msg}</Txt>}
            <Txt font="bodySemi" size={14} color={WA_GREEN}>{link}</Txt>
          </View>
        </View>
        <View style={styles.row3}>
          <Button label={t('invite.editMsg')} icon="edit" variant="quiet" height={36} size={13} onPress={() => setEditing(true)} />
          <Button label={t('invite.copy')} icon="copy" variant="quiet" height={36} size={13} onPress={async () => { await Clipboard.setStringAsync(`${msg}\n${link}`); show(t('invite.copied')); }} />
          <Button label={t('invite.saveQr')} icon="qr" variant="quiet" height={36} size={13} onPress={() => setQr(true)} />
        </View>
        <Pressable onPress={share} disabled={saving} accessibilityRole="button" style={({ pressed }) => [styles.wab, { opacity: saving ? 0.45 : pressed ? 0.82 : 1 }]}>
          <Icon name="message" size={20} color="#FFFFFF" />
          <Txt font="bodySemi" size={16} color="#FFFFFF">{t('invite.share')}</Txt>
        </Pressable>
        <Txt size={13} color={colors.muted} style={{ textAlign: 'center' }}>{t('invite.shareHint')}</Txt>
        <Button label={t('access.chosen')} icon="users" variant="outline" onPress={() => setPicking(true)} />

        <View style={styles.stats}>
          <View style={[styles.stat, styles.statLine]}><Txt size={14}>{t('invite.joined')}</Txt><Txt size={14} style={{ fontVariant: ['tabular-nums'] }}>{(stats?.guests ?? 0).toLocaleString('en-IN')}</Txt></View>
          <View style={[styles.stat, styles.statLine]}><Txt size={14}>{t('invite.uploaded')}</Txt><Txt size={14} style={{ fontVariant: ['tabular-nums'] }}>{(stats?.uploaders ?? 0).toLocaleString('en-IN')}</Txt></View>
          <View style={[styles.stat, { paddingVertical: 8, alignItems: 'center' }]}>
          <Txt size={14} style={{ flex: 1 }}>{t('invite.notJoined')}</Txt>
          <Button label={t('invite.remind', { count: pending.length })} variant="ink" height={36} size={13}
            disabled={!pending.length} onPress={async () => { const k = await people.remind(celebrationId, pending.map((g) => g.id)); show(t('invite.remind', { count: k })); }} />
          </View>
        </View>
        <View style={styles.note}><Txt size={14} style={{ lineHeight: 20 }}>{t('invite.guestsInvite')}</Txt></View>
      </ScrollView>
      <Sheet visible={picking} onClose={() => setPicking(false)}>
        <Txt font="display" size={24}>{t('access.chosen')}</Txt>
        <Txt size={14} color={colors.muted}>{t('access.chosenSub')}</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(subs ?? []).filter((x) => !x.private).map((x) => (
            <Chip key={x.id} label={pn(x.name)} active={parts.includes(x.id)}
              onPress={() => setParts((p) => (p.includes(x.id) ? p.filter((y) => y !== x.id) : [...p, x.id]))} />
          ))}
        </View>
        <Button label={t('access.shareLink')} icon="message" disabled={!parts.length} onPress={sharePartsLink} />
      </Sheet>
      {c ? <ShareSheet c={c} visible={qr} onClose={() => setQr(false)} onToast={show} /> : null}
      <Toast text={toast} />
    </Page>
  );
}

const styles = StyleSheet.create({
  opts: { flexDirection: 'row', gap: 8 },
  opt: { flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: radius.field, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.lineStrong },
  optOn: { backgroundColor: BLUSH, borderColor: colors.maroon, borderWidth: 2 },
  bubble: { alignSelf: 'flex-end', backgroundColor: WA_BUBBLE, borderRadius: 12, borderBottomRightRadius: 2, paddingVertical: 10, paddingHorizontal: 12, gap: 8, maxWidth: 300, width: '100%' },
  media: { height: 140, borderRadius: 8, backgroundColor: colors.ivory },
  center: { alignItems: 'center', justifyContent: 'center' },
  play: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.35)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  row3: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  wab: { height: 54, borderRadius: radius.pill, backgroundColor: WA_GREEN, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  stats: { borderRadius: radius.card, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  stat: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 14 },
  statLine: { borderBottomWidth: 1, borderBottomColor: '#EFE6DA' },
  note: { padding: 14, paddingVertical: 12, borderRadius: radius.card, backgroundColor: BLUSH },
});
