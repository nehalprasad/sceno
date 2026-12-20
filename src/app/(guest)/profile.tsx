import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Button, Icon, LangSheet, PhotoTile, Txt, useAsync } from '@/components/ui';
import { Group, Page, Row, Sheet, TopBar } from '@/components/kit';
import { langName, useLang } from '@/i18n';
import { initials, useSession } from '@/lib/session';
import { auth, events, settings, uploads } from '@/services';
import { colors, eventAccents, radius } from '@/theme';

export default function Profile() {
  const { t, lang } = useLang();
  const [langOpen, setLangOpen] = useState(false);
  const { user, setUser, celebrationId } = useSession();
  const { data: mine } = useAsync(() => uploads.mine(celebrationId, user?.id ?? ''), [user?.id]);
  const { data: evs } = useAsync(() => events.listMine(), []);
  const { data: prefs, reload } = useAsync(() => settings.get(), []);
  const [nameDraft, setNameDraft] = useState<string | null>(null); // null: the name sheet is closed
  if (!user) return null;
  const set = async (k: 'waUpdates' | 'findMe', v: boolean) => { await settings.set({ [k]: v }); reload(); };

  // A sheet rather than Alert.prompt, which exists only on iOS: Android and web got nothing.
  function editName() { setNameDraft(user!.name); }
  async function saveName() {
    const v = nameDraft?.trim();
    setNameDraft(null);
    if (!v || v === user!.name) return;
    setUser({ ...user!, name: v });
    const u = await auth.updateProfile({ name: v }).catch(() => null);
    if (u) setUser(u);
  }
  async function pickAvatar() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (r.canceled) return;
    setUser({ ...user!, avatar: r.assets[0].uri }); // show at once, then swap in the Storage URL
    const u = await auth.updateProfile({ avatarUri: r.assets[0].uri }).catch(() => null);
    if (u) setUser(u);
  }
  async function signOut() {
    await auth.signOut(); setUser(null); router.replace('/');
  }
  function del() {
    Alert.alert(t('profile.deleteAcct'), t('profile.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('profile.deleteAcct'), style: 'destructive', onPress: async () => { await auth.deleteAccount(); setUser(null); router.replace('/'); } },
    ]);
  }

  return (
    <Page>
      <TopBar right={
        <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" style={({ pressed }) => [styles.chip, pressed && { opacity: 0.8 }]}>
          <Txt font="bodySemi" size={13}>{t('profile.settings')}</Txt>
        </Pressable>} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 16, gap: 14, paddingBottom: 28 }}>
        <View style={styles.who}>
          <Pressable onPress={pickAvatar} accessibilityRole="button" accessibilityLabel={t('profile.changePhoto')} style={({ pressed }) => pressed && { opacity: 0.85 }}>
            <View style={styles.avatar}>
              {user.avatar ? <Image source={{ uri: user.avatar }} style={StyleSheet.absoluteFill} contentFit="cover" /> :
                <Txt font="bodySemi" size={24} color={colors.ivory}>{initials(user.name)}</Txt>}
            </View>
            <View style={styles.camBadge}><Icon name="camera" size={14} color={colors.ink} /></View>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Txt font="display" size={30} numberOfLines={2} style={{ lineHeight: 32 }} accessibilityRole="header">{user.name}</Txt>
            <Txt size={14} color={colors.muted}>{user.phone.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2')}</Txt>
          </View>
          <Pressable onPress={editName} accessibilityRole="button" accessibilityLabel={t('profile.editName')} hitSlop={4} style={({ pressed }) => [styles.editPill, pressed && { backgroundColor: colors.paper }]}>
            <Txt font="bodyMedium" size={13}>{t('profile.edit')}</Txt>
          </Pressable>
        </View>

        <View style={styles.stats}>
          {[[mine?.length ?? 0, t('profile.uploads')], [evs?.length ?? 0, t('profile.events')]].map(([n, label]) => (
            <View key={String(label)} style={styles.stat}>
              <Txt font="bodySemi" size={22} style={{ fontVariant: ['tabular-nums'] }}>{String(n)}</Txt>
              <Txt size={12} color={colors.muted}>{label}</Txt>
            </View>
          ))}
        </View>

        <View style={{ gap: 8 }}>
          <View style={styles.rowHead}>
            <Txt font="display" size={22}>{t('profile.myUploads')}</Txt>
          </View>
          {mine?.length ? (
            <View style={styles.grid}>
              {mine.slice(0, 4).map((item) => (
                <View key={item.id} style={styles.cell}>
                  <PhotoTile uri={item.thumb ?? item.uri} accent={eventAccents[item.subEventId] ?? colors.marigold} style={styles.thumb}
                    onPress={() => router.push({ pathname: '/photo/[id]', params: { id: item.id } })} />
                </View>
              ))}
            </View>
          ) : (
            <Pressable onPress={() => router.push('/upload')} style={styles.emptyUp} accessibilityRole="button">
              <Icon name="upload" size={18} color={colors.maroon} /><Txt font="bodySemi" size={14} color={colors.maroon}>{t('common.uploadPhotos')}</Txt>
            </Pressable>
          )}
        </View>

        <Group>
          <Row label={t('profile.language')} value={langName(lang)} onPress={() => setLangOpen(true)} />
          <LangSheet visible={langOpen} onClose={() => setLangOpen(false)} />
          <Row label={t('profile.waUpdates')} sub={t('profile.waSub')} toggle={!!prefs?.waUpdates} onToggle={(v) => set('waUpdates', v)} />
          <Row label={t('profile.findMe')} sub={t('profile.findMeSub')} toggle={!!prefs?.findMe} onToggle={(v) => set('findMe', v)} last />
        </Group>

        <Button label={t('profile.signOut')} variant="outline" height={50} size={15} onPress={signOut} />
        <Pressable onPress={del} accessibilityRole="button" style={{ alignSelf: 'center', padding: 8 }}>
          <Txt font="bodyMedium" size={14} color={colors.danger}>{t('profile.deleteAcct')}</Txt>
        </Pressable>
      </ScrollView>
      <Sheet visible={nameDraft !== null} onClose={() => setNameDraft(null)}>
        <Txt font="display" size={28} color={colors.maroon} accessibilityRole="header" nativeID="nameSheet">{t('profile.editName')}</Txt>
        <TextInput accessibilityLabelledBy="nameSheet" value={nameDraft ?? ''} onChangeText={setNameDraft} placeholder={t('profile.namePrompt')}
          placeholderTextColor={colors.muted} autoFocus autoComplete="name" textContentType="name" returnKeyType="done" onSubmitEditing={saveName} style={styles.input} />
        <Button label={t('common.save')} icon="check" variant="ink" height={48} disabled={!nameDraft?.trim()} onPress={saveName} />
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  input: { height: 52, borderRadius: radius.field, borderWidth: 1, borderColor: colors.field, backgroundColor: colors.paper, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4 },
  chip: { height: 36, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.paper, justifyContent: 'center' },
  editPill: { height: 36, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center' },
  camBadge: { position: 'absolute', right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  avatar: { overflow: 'hidden', width: 72, height: 72, borderRadius: 36, backgroundColor: colors.maroon, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, padding: 12, gap: 2, borderRadius: radius.card, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  grid: { flexDirection: 'row', gap: 4 },
  cell: { flex: 1, aspectRatio: 1 },
  thumb: { width: '100%', height: '100%', borderRadius: radius.tile },
  emptyUp: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', height: 72, borderRadius: radius.card, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.maroon },
});
