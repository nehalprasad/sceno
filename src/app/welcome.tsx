import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Button, Icon, IconName, LangToggle, Txt } from '@/components/ui';
import { useLang } from '@/i18n';
import { contact } from '@/lib/contact';
import { NO_WEDDING, type GatePass } from '@/lib/gatePass';
import { findPendingJoin } from '@/lib/pendingJoin';
import { useSession } from '@/lib/session';
import { auth, events } from '@/services';
import { colors, radius } from '@/theme';

/**
 * First screen when the app is opened without a Gate pass link (or by a signed-in person with no Weddings).
 * Weddings are made by a Representative, never in the app.
 */
export default function Welcome() {
  const { t, l } = useLang();
  const insets = useSafeAreaInsets();
  const { user, setUser } = useSession();
  // First launch after installing from an invitation link: offer that Wedding with its code filled in.
  const [offer, setOffer] = useState<{ gp: GatePass; couple: string } | null>(null);
  useEffect(() => {
    let live = true;
    findPendingJoin().then(async (gp) => {
      if (!gp.joinCode) return;
      const c = await events.byInvite(gp.joinCode).catch(() => undefined);
      if (live && c) setOffer({ gp, couple: l(c.title) });
    });
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const acceptOffer = () => {
    if (!offer) return;
    const { joinCode, passCode } = offer.gp;
    setOffer(null);
    router.push({ pathname: '/join/[code]', params: passCode ? { code: joinCode!, p: passCode } : { code: joinCode! } });
  };

  const choice = (icon: IconName, title: string, sub: string, onPress: () => void, primary?: boolean) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => [styles.choice, primary && styles.primary, pressed && { opacity: 0.88 }]}>
      <View style={[styles.icon, primary && { backgroundColor: 'rgba(251,246,238,0.14)' }]}>
        <Icon name={icon} size={22} color={primary ? colors.ivory : colors.maroon} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt font="bodySemi" size={17} color={primary ? colors.ivory : colors.ink}>{title}</Txt>
        <Txt size={14} color={primary ? '#EAD7CC' : colors.muted}>{sub}</Txt>
      </View>
      <Icon name="chevron" size={20} color={primary ? colors.ivory : colors.muted} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.ivory }}>
      <StatusBar style="light" />
      <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
        <View style={{ alignSelf: 'flex-end' }}><LangToggle /></View>
        <View style={{ flex: 1, justifyContent: 'flex-end', gap: 8 }}>
          <Txt font="display" size={64} color={colors.ivory} accessibilityRole="header">Sceno</Txt>
          <Txt font="displayItalic" size={24} color={colors.ivory}>{t('welcome.tagline')}</Txt>
          <Txt size={15} color="#EAD7CC">{t('welcome.pitch')}</Txt>
        </View>
      </View>
      <View style={[styles.body, { paddingBottom: insets.bottom + 20 }]}>
        {offer && (
          <View style={styles.offer} accessibilityLiveRegion="polite">
            <Txt font="display" size={28} color={colors.ink} accessibilityRole="header">{t('patrika.offerTitle', { couple: offer.couple })}</Txt>
            <Txt size={15} color={colors.muted}>{t('patrika.offerBody')}</Txt>
            {!!offer.gp.passCode && <Txt font="bodySemi" size={22} color={colors.maroon} style={styles.code} accessibilityLabel={offer.gp.passCode.split('').join(' ')}>{offer.gp.passCode}</Txt>}
            <Button label={t('patrika.offerJoin')} onPress={acceptOffer} />
            <Pressable onPress={() => setOffer(null)} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center', padding: 6 }}>
              <Txt font="bodySemi" size={15} color={colors.muted}>{t('patrika.offerLater')}</Txt>
            </Pressable>
          </View>
        )}
        {choice('qr', t('welcome.gatePass'), t('welcome.gatePassSub'), () => router.push({ pathname: '/join/[code]', params: { code: NO_WEDDING } }), true)}
        {choice('message', t('welcome.contact'), t('welcome.contactSub'), () => Alert.alert(t('welcome.contact'), t('welcome.contactSub'), [
          { text: t('welcome.contactWhatsApp'), onPress: () => Linking.openURL(contact.whatsapp(t('welcome.contactMessage'))) },
          { text: t('welcome.contactEmail'), onPress: () => Linking.openURL(contact.email(t('welcome.contactMessage'))) },
          { text: t('common.cancel'), style: 'cancel' },
        ]))}
        {!user ? (
          <Pressable onPress={() => router.push('/signin')} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center', padding: 8 }}>
            <Txt size={14} color={colors.muted}>{t('welcome.haveAccount')} <Txt font="bodySemi" size={14} color={colors.maroon}>{t('welcome.signIn')}</Txt></Txt>
          </Pressable>
        ) : (
          <Pressable onPress={async () => { await auth.signOut(); setUser(null); }} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center', padding: 8 }}>
            <Txt size={14} color={colors.muted}>{t('welcome.signedInAs', { name: user.name || user.phone })} <Txt font="bodySemi" size={14} color={colors.maroon}>{t('profile.signOut')}</Txt></Txt>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, backgroundColor: colors.maroon, paddingHorizontal: 24, paddingBottom: 32 },
  body: { paddingHorizontal: 20, paddingTop: 24, gap: 12 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: radius.panel, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  offer: { gap: 12, padding: 20, borderRadius: radius.panel, backgroundColor: colors.paper, borderWidth: 1.5, borderColor: colors.maroon },
  code: { letterSpacing: 4, textAlign: 'center', paddingVertical: 4 },
  primary: { backgroundColor: colors.ink, borderColor: colors.ink },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#F6E6D2', alignItems: 'center', justifyContent: 'center' },
});
