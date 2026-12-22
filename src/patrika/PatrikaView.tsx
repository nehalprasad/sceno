import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Animated, {
  Easing, FadeIn, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from '@/components/ui';
import { useLang } from '@/i18n';
import type { PatrikaData } from './data';
import { getTemplate } from './registry';
import type { PatrikaTemplate, TemplateProps } from './types';
import { useSong } from './useSong';
import { useAppSize } from '@/lib/appSize';

export interface PatrikaViewProps {
  templateId: string;
  data: PatrikaData;
  song: { url: string; startSec: number } | null;
  /** When set, the Patrika shows Skip, and Continue at its end. Called after it has faded out. */
  onLeave?: () => void;
}

const LEAVE_MS = 520;
const END_SLACK = 48; // px from the bottom that count as "reached the end"

/** The engine: picks the Template, drives its scroll value and plays the song. */
export function PatrikaView({ templateId, data, song, onLeave }: PatrikaViewProps) {
  const template = getTemplate(templateId);
  const viewport = useAppSize();
  const reduceMotion = useReducedMotion();
  const scrollY = useSharedValue(0);
  const [atEnd, setAtEnd] = useState(false);
  const markEnd = useCallback(() => setAtEnd(true), []);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
    if (e.contentOffset.y + e.layoutMeasurement.height >= e.contentSize.height - END_SLACK) scheduleOnRN(markEnd);
  });
  const audio = useSong(song?.url ?? null, song?.startSec ?? 0);
  const props: TemplateProps = { data, scrollY, audio, viewport: { width: viewport.width, height: viewport.height }, reduceMotion };
  const { Backdrop, Content } = template;

  // Leaving fades the whole Patrika (and the song) out onto the ivory behind it, then hands over to Home.
  const shown = useSharedValue(1);
  const leaving = useRef(false);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: shown.value }));
  const leave = () => {
    if (!onLeave || leaving.current) return;
    leaving.current = true;
    const ms = reduceMotion ? 160 : LEAVE_MS;
    audio.fadeOut(ms);
    shown.set(withTiming(0, { duration: ms, easing: Easing.out(Easing.cubic) }, (done) => { if (done) scheduleOnRN(onLeave); }));
  };

  return (
    <Animated.View style={[styles.fill, { backgroundColor: template.ground }, fadeStyle]}>
      <StatusBar style={template.statusBar} />
      {Backdrop ? <View style={StyleSheet.absoluteFill} pointerEvents="none"><Backdrop {...props} /></View> : null}
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}>
        <Content {...props} />
      </Animated.ScrollView>
      {audio.hasSong ? <MuteButton chrome={template.chrome} muted={audio.muted} onPress={() => audio.setMuted(!audio.muted)} /> : null}
      {onLeave ? <LeaveControls chrome={template.chrome} atEnd={atEnd} onLeave={leave} /> : null}
    </Animated.View>
  );
}

/** Skip sits quietly in the top corner the whole way; at the end a full Continue invites the Guest in. */
function LeaveControls({ chrome, atEnd, onLeave }: { chrome: PatrikaTemplate['chrome']; atEnd: boolean; onLeave: () => void }) {
  const { t } = useLang();
  const insets = useSafeAreaInsets();
  return (
    <>
      {atEnd ? null : (
        <Pressable
          onPress={onLeave} accessibilityRole="button" accessibilityLabel={t('patrika.skipHint')} hitSlop={12}
          style={({ pressed }) => [styles.skip, { top: insets.top + 12, backgroundColor: chrome.surface, shadowColor: chrome.ink }, pressed && styles.pressed]}
        >
          <Txt font="bodySemi" size={15} color={chrome.ink}>{t('patrika.skip')}</Txt>
        </Pressable>
      )}
      {atEnd ? (
        <Animated.View entering={FadeIn.duration(360)} style={[styles.continueWrap, { bottom: insets.bottom + 20 }]}>
          <Pressable
            onPress={onLeave} accessibilityRole="button"
            style={({ pressed }) => [styles.continue, { backgroundColor: chrome.ink, shadowColor: chrome.ink }, pressed && styles.pressed]}
          >
            <Txt font="bodySemi" size={17} color={chrome.surface}>{t('patrika.continue')}</Txt>
          </Pressable>
        </Animated.View>
      ) : null}
    </>
  );
}

function MuteButton({ chrome, muted, onPress }: { chrome: PatrikaTemplate['chrome']; muted: boolean; onPress: () => void }) {
  const { t } = useLang();
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t(muted ? 'patrika.unmute' : 'patrika.mute')}
      hitSlop={12}
      style={[styles.mute, { top: insets.top + 12, backgroundColor: chrome.surface, shadowColor: chrome.ink }]}
    >
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={chrome.ink} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M4 9v6h4l5 4V5L8 9H4z" />
        {muted ? <Path d="M17 9l5 6M22 9l-5 6" /> : <Path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" />}
      </Svg>
    </Pressable>
  );
}

const shadow = { shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3 } as const;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  mute: { position: 'absolute', right: 16, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', ...shadow },
  skip: { position: 'absolute', left: 16, height: 44, paddingHorizontal: 18, borderRadius: 22, alignItems: 'center', justifyContent: 'center', ...shadow },
  continueWrap: { position: 'absolute', left: 24, right: 24 },
  continue: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', ...shadow, shadowOpacity: 0.2 },
  pressed: { opacity: 0.8 },
});
