import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Button, Txt, useAsync } from '@/components/ui';
import { useLang } from '@/i18n';
import { dateRange } from '@/lib/dates';
import { NO_WEDDING } from '@/lib/gatePass';
import { useSession } from '@/lib/session';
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
  const { code, p } = useLocalSearchParams<{ code: string; p?: string }>();
  const { t, l } = useLang();
  const insets = useSafeAreaInsets();
  const { setUser, setCelebrationId } = useSession();
  const { data: c } = useAsync(() => (code && code !== NO_WEDDING ? events.byInvite(code).catch(() => undefined) : Promise.resolve(undefined)), [code]);
  const [pass, setPass] = useState(clean(p ?? ''));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function enter() {
    if (pass.length !== PASS_LENGTH) { setErr(t('join.badPass')); return; }
    setBusy(true); setErr('');
    try {
      const { user, weddingId } = await auth.enterWithPass(pass);
      setUser(user);
      setCelebrationId(weddingId);
      router.replace('/home');
    } catch (x) {
      setErr(/bad_pass/.test(String((x as Error)?.message)) ? t('join.badPass') : t('common.somethingWrong'));
    } finally {
      setBusy(false);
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
              autoComplete="off" maxLength={PASS_LENGTH} returnKeyType="go" onSubmitEditing={enter}
              style={[styles.input, err ? { borderColor: colors.danger, borderWidth: 1.5 } : null]}
            />
            {!!err && <Txt size={13} color={colors.danger} accessibilityLiveRegion="polite">{err}</Txt>}
          </View>
          <Button label={t('join.enter')} loading={busy} disabled={busy || pass.length !== PASS_LENGTH} onPress={enter} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.maroon, paddingHorizontal: 24, paddingBottom: 28, gap: 8 },
  form: { paddingHorizontal: 24, paddingTop: 20, gap: 16 },
  input: {
    height: 60, borderRadius: radius.field, borderWidth: 1, borderColor: colors.field, backgroundColor: colors.paper,
    paddingHorizontal: 14, fontSize: 26, letterSpacing: 6, textAlign: 'center', color: colors.ink,
  },
});
