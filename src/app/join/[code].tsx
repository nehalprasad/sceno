import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { scanFromURLAsync } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Button, Txt, useAsync } from '@/components/ui';
import { useLang } from '@/i18n';
import { dateRange } from '@/lib/dates';
import { NO_WEDDING, gatePassRoute, parseGatePass } from '@/lib/gatePass';
import { useSession } from '@/lib/session';
import { hasUnseenPatrika } from '@/patrika/published';
import { auth, events } from '@/services';
import { colors, radius } from '@/theme';

const PASS_LENGTH = 8;
const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, PASS_LENGTH);

/**
 * Gate pass landing (TestFlight-style). The Pass code comes from the link (?p=) or is typed;
 * Enter signs in anonymously, redeems it and lands the Guest on Home. No phone or OTP.
 * How the app finds the Wedding (decision 04) is open: the link's code only drives the preview.
 */
export default function Join() {
  const { code, p, go } = useLocalSearchParams<{ code: string; p?: string; go?: string }>();
  const { t, l } = useLang();
  const insets = useSafeAreaInsets();
  const { setUser, setCelebrationId } = useSession();
  const { data: c } = useAsync(() => (code && code !== NO_WEDDING ? events.byInvite(code).catch(() => undefined) : Promise.resolve(undefined)), [code]);
  const [pass, setPass] = useState(clean(p ?? ''));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  // Set when the code was used by someone else or turned off: the Guest can ask for a new one.
  const [askFor, setAskFor] = useState('');
  const [phone, setPhone] = useState('');
  const [askErr, setAskErr] = useState('');
  const [asking, setAsking] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const phoneNow = useRef(''); // Return can fire before the last keystroke's state lands.
  const autoEntered = useRef(false);

  // A scanned Gate pass arrives with go=1: redeem it straight away.
  useEffect(() => {
    const scanned = clean(p ?? '');
    if (go === '1' && !autoEntered.current && scanned.length === PASS_LENGTH) { autoEntered.current = true; enter(scanned); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go, p]);

  async function enter(passCode = pass) {
    if (passCode.length !== PASS_LENGTH) { setErr(t('join.badPass')); return; }
    setBusy(true); setErr(''); setAskFor(''); setSentTo('');
    try {
      const { user, weddingId } = await auth.enterWithPass(passCode);
      setUser(user);
      setCelebrationId(weddingId);
      router.replace((await hasUnseenPatrika(weddingId)) ? '/patrika/play' : '/home');
    } catch (x) {
      const msg = String((x as Error)?.message);
      const dead = /pass_used|pass_off/.test(msg);
      setErr(/pass_used/.test(msg) ? t('join.passUsed') : /pass_off/.test(msg) ? t('join.passOff') : /bad_pass/.test(msg) ? t('join.badPass') : t('common.somethingWrong'));
      if (dead) setAskFor(passCode);
    } finally {
      setBusy(false);
    }
  }

  async function ask() {
    const typed = phoneNow.current || phone;
    const digits = typed.replace(/[^\d+]/g, '');
    if (digits.replace('+', '').length < 10) { setAskErr(t('join.askBadPhone')); return; }
    setAsking(true); setAskErr('');
    try {
      await auth.requestPassCode(askFor, digits);
      setSentTo(typed.trim()); setAskFor(''); setErr('');
    } catch (x) {
      const msg = String((x as Error)?.message);
      setAskErr(/bad_phone/.test(msg) ? t('join.askBadPhone') : /too_many/.test(msg) ? t('join.askTooMany') : /pass_works/.test(msg) ? t('join.askWorks') : t('common.somethingWrong'));
    } finally {
      setAsking(false);
    }
  }

  /** Reads the Gate pass QR from a photo or screenshot, as UPI apps do. */
  async function uploadQr() {
    setErr('');
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 }).catch(() => null);
    const uri = !picked || picked.canceled ? undefined : picked.assets[0]?.uri;
    if (!uri) return;
    setReading(true);
    try {
      const found = await scanFromURLAsync(uri, ['qr']).catch(() => []);
      if (!found.length) { setErr(t('join.noQr')); return; }
      const gp = found.map((b) => parseGatePass(b.data)).find((g) => g.joinCode || g.passCode);
      if (!gp) { setErr(t('join.notSceno')); return; }
      if (gp.passCode) { setPass(gp.passCode); await enter(gp.passCode); return; }
      const route = gatePassRoute(gp);
      if (route) router.replace(route);
    } finally {
      setReading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.ivory }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}>
        <View style={[styles.hero, { paddingTop: insets.top + 96 }]}>
          {c && <>
            <Txt font="displayItalic" size={24} color={colors.ivory}>{t('join.invitedTo')}</Txt>
            <Txt font="display" size={48} color={colors.ivory} accessibilityRole="header">{l(c.title)}</Txt>
            <Txt size={15} color={colors.ivory}>
              {t('join.meta', { dates: dateRange(t, new Date(c.startsAt), new Date(c.endsAt)), city: l(c.city), count: c.subEventCount ?? 0 })}
            </Txt>
          </>}
        </View>
        <View style={styles.form}>
          <Txt color={colors.muted}>{t('join.passPitch')}</Txt>
          <View style={{ gap: 6 }}>
            <Txt nativeID="passLabel" font="bodySemi" size={14}>{t('join.passCode')}</Txt>
            <Txt size={13} color={colors.muted}>{t('join.passCodePh')}</Txt>
            <TextInput
              accessibilityLabelledBy="passLabel" value={pass} onChangeText={(s) => { setPass(clean(s)); setErr(''); }}
              placeholder="ABCD1234" placeholderTextColor={colors.muted} autoCapitalize="characters" autoCorrect={false}
              autoComplete="off" maxLength={PASS_LENGTH} returnKeyType="go" onSubmitEditing={() => enter()}
              style={[styles.input, err ? { borderColor: colors.danger, borderWidth: 1.5 } : null]}
            />
            {!!err && <Txt size={13} color={colors.danger} accessibilityLiveRegion="polite">{err}</Txt>}
          </View>
          {!!askFor && (
            <View style={styles.ask}>
              <Txt nativeID="askLabel" font="bodySemi" size={16}>{t('join.askTitle')}</Txt>
              <Txt size={14} color={colors.muted}>{t('join.askBody')}</Txt>
              <TextInput
                accessibilityLabelledBy="askLabel" accessibilityHint={t('join.askPhone')} value={phone} onChangeText={(s) => { phoneNow.current = s; setPhone(s); setAskErr(''); }}
                placeholder={t('join.askPhone')} placeholderTextColor={colors.muted} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber"
                returnKeyType="send" onSubmitEditing={ask} style={[styles.phone, askErr ? { borderColor: colors.danger, borderWidth: 1.5 } : null]}
              />
              {!!askErr && <Txt size={13} color={colors.danger} accessibilityLiveRegion="polite">{askErr}</Txt>}
              <Button variant="soft" height={48} size={15} label={t('join.askSend')} loading={asking} disabled={asking || !phone.trim()} onPress={ask} />
            </View>
          )}
          {!!sentTo && <Txt size={14} color={colors.ink} accessibilityLiveRegion="polite">{t('join.askSent', { phone: sentTo })}</Txt>}
          <Button label={t('join.enter')} loading={busy} disabled={busy || pass.length !== PASS_LENGTH} onPress={() => enter()} />
          <View style={{ gap: 10 }}>
            <Txt size={13} color={colors.muted} style={{ textAlign: 'center' }}>{t('join.orQr')}</Txt>
            <View style={styles.qrRow}>
              <Button style={{ flex: 1 }} variant="soft" icon="qr" height={48} size={14} label={t('join.scanQr')} disabled={busy || reading} onPress={() => router.push('/scan')} />
              <Button style={{ flex: 1 }} variant="soft" icon="images" height={48} size={14} label={t('join.uploadQr')} loading={reading} disabled={busy || reading} onPress={uploadQr} />
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.maroon, paddingHorizontal: 24, paddingBottom: 28, gap: 8 },
  ask: { gap: 10, padding: 16, borderRadius: radius.field, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.field },
  phone: { height: 52, borderRadius: radius.field, borderWidth: 1, borderColor: colors.field, backgroundColor: colors.ivory, paddingHorizontal: 14, fontSize: 18, color: colors.ink },
  qrRow: { flexDirection: 'row', gap: 10 },
  form: { paddingHorizontal: 24, paddingTop: 20, gap: 16 },
  input: {
    height: 60, borderRadius: radius.field, borderWidth: 1, borderColor: colors.field, backgroundColor: colors.paper,
    paddingHorizontal: 14, fontSize: 26, letterSpacing: 6, textAlign: 'center', color: colors.ink,
  },
});
