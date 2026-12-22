import { fontsReady } from '@/i18n';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  CormorantGaramond_600SemiBold, CormorantGaramond_600SemiBold_Italic, CormorantGaramond_700Bold,
} from '@expo-google-fonts/cormorant-garamond';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { NotoSerifDevanagari_600SemiBold, NotoSerifDevanagari_700Bold } from '@expo-google-fonts/noto-serif-devanagari';
import {
  NotoSansDevanagari_400Regular, NotoSansDevanagari_500Medium, NotoSansDevanagari_600SemiBold, NotoSansDevanagari_700Bold,
} from '@expo-google-fonts/noto-sans-devanagari';
import { SessionProvider, useSession } from '@/lib/session';
import { usePush } from '@/lib/push';
import { AlertHost } from '@/components/AlertHost';
import { colors, WEB_COLUMN } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const [fontsLoaded] = useFonts({
    CormorantGaramond_600SemiBold, CormorantGaramond_600SemiBold_Italic, CormorantGaramond_700Bold,
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold,
    NotoSerifDevanagari_600SemiBold, NotoSerifDevanagari_700Bold,
    NotoSansDevanagari_400Regular, NotoSansDevanagari_500Medium, NotoSansDevanagari_600SemiBold, NotoSansDevanagari_700Bold,
  });
  const [scriptReady, setScriptReady] = useState(false);
  useEffect(() => { fontsReady.then(() => setScriptReady(true)); }, []);
  const { ready, user } = useSession();
  usePush(user?.id);
  useEffect(() => {
    if (fontsLoaded && scriptReady && ready) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, scriptReady, ready]);
  if (!fontsLoaded || !scriptReady || !ready) return null;
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ivory } }}>
        {/* Opened from a time mark (`slot`), the viewer is a plain screen rather than a modal: iOS will not put the
            mark's list under a modal until it closes, which would show the time line on the way back. */}
        <Stack.Screen name="photo/[id]" options={({ route }) => {
          const fromMark = !!(route.params as { slot?: string } | undefined)?.slot;
          return { presentation: fromMark ? 'card' : 'fullScreenModal', animation: 'fade', gestureEnabled: !fromMark };
        }} />
      </Stack>
      <AlertHost />
    </>
  );
}

export default function Layout() {
  return (
    // Gestures (photo zoom) need this at the root.
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <SessionProvider>
        {/* On a wide browser the app keeps a phone-width column in the middle of the page. */}
        {Platform.OS === 'web' ? (
          <View style={styles.webPage}><View style={styles.webColumn}><Root /></View></View>
        ) : <Root />}
      </SessionProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  webPage: { flex: 1, backgroundColor: colors.line, alignItems: 'center' },
  webColumn: { flex: 1, width: '100%', maxWidth: WEB_COLUMN, backgroundColor: colors.ivory, overflow: 'hidden' },
});
