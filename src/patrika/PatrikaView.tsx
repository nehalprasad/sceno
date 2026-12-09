import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLang } from '@/i18n';
import type { PatrikaData } from './data';
import { getTemplate } from './registry';
import type { PatrikaTemplate, TemplateProps } from './types';
import { useSong } from './useSong';

export interface PatrikaViewProps {
  templateId: string;
  data: PatrikaData;
  song: { url: string; startSec: number } | null;
}

/** The engine: picks the Template, drives its scroll value and plays the song. */
export function PatrikaView({ templateId, data, song }: PatrikaViewProps) {
  const template = getTemplate(templateId);
  const viewport = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => { scrollY.value = e.contentOffset.y; });
  const audio = useSong(song?.url ?? null, song?.startSec ?? 0);
  const props: TemplateProps = { data, scrollY, audio, viewport: { width: viewport.width, height: viewport.height }, reduceMotion };
  const { Backdrop, Content } = template;

  return (
    <View style={[styles.fill, { backgroundColor: template.ground }]}>
      {Backdrop ? <View style={StyleSheet.absoluteFill} pointerEvents="none"><Backdrop {...props} /></View> : null}
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}>
        <Content {...props} />
      </Animated.ScrollView>
      {audio.hasSong ? <MuteButton chrome={template.chrome} muted={audio.muted} onPress={() => audio.setMuted(!audio.muted)} /> : null}
    </View>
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

const styles = StyleSheet.create({
  fill: { flex: 1 },
  mute: {
    position: 'absolute', right: 16, width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
    shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3,
  },
});
