import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { Image } from 'expo-image';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, Extrapolation, type SharedValue } from 'react-native-reanimated';
import { useLang } from '@/i18n';
import { fonts, fontsFor } from '@/theme';
import { dayMonth, timeRange, weekday } from '@/lib/dates';
import { openDirections } from '@/lib/actions';
import { templateMeta } from '../../catalog';
import type { SlotPhoto } from '../../data';
import type { PatrikaTemplate, TemplateProps } from '../../types';
import { floral } from './palette';
import { DriftingPetals, Rangoli } from './petals';

const GUTTER = 24;
const isDevanagari = (s: string) => /[ऀ-ॿ]/.test(s);
/** Names stay as typed, so their face follows their own script, not the app language. */
const nameFace = (s: string) => (isDevanagari(s) ? fonts.devanagari.display : fonts.latin.display);

function Backdrop({ viewport, scrollY, reduceMotion }: TemplateProps) {
  return <DriftingPetals width={viewport.width} height={viewport.height} scrollY={scrollY} reduceMotion={reduceMotion} />;
}

function Content(props: TemplateProps) {
  return (
    <View>
      <Hero {...props} />
      <Couple {...props} />
      <Functions {...props} />
      <Countdown {...props} />
      <Closing {...props} />
    </View>
  );
}

/** Tracks where a section sits in the scroll, and gives 0..1 as it comes into view. */
function useSectionReveal(scrollY: SharedValue<number>, viewportH: number, reduceMotion: boolean) {
  const top = useSharedValue(1e6);
  const onLayout = (e: { nativeEvent: { layout: { y: number } } }) => { top.value = e.nativeEvent.layout.y; };
  return { top, onLayout, viewportH, scrollY, reduceMotion };
}
type Reveal = ReturnType<typeof useSectionReveal>;

function Rise({ reveal, delay = 0, children, style }: { reveal: Reveal; delay?: number; children: ReactNode; style?: object }) {
  const { top, scrollY, viewportH } = reveal;
  const a = useAnimatedStyle(() => {
    const p = interpolate(scrollY.value + viewportH - top.value - 60 - delay * 90, [0, viewportH * 0.35], [0, 1], Extrapolation.CLAMP);
    // Reduce Motion: fade only, no travel.
    return { opacity: p, transform: [{ translateY: reveal.reduceMotion ? 0 : (1 - p) * 28 }] };
  });
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** A photo that unveils as it scrolls in: a blush veil lifts and the image settles from a slight zoom. */
function RevealPhoto({ photo, aspect, width, reveal, delay = 0, label, round }: {
  photo: SlotPhoto | null; aspect: number; width: number; reveal: Reveal; delay?: number; label: string; round?: boolean;
}) {
  const { top, scrollY, viewportH, reduceMotion } = reveal;
  const p = () => {
    'worklet';
    return interpolate(scrollY.value + viewportH - top.value - 40 - delay * 120, [0, viewportH * 0.55], [0, 1], Extrapolation.CLAMP);
  };
  const height = width / aspect;
  const veil = useAnimatedStyle(() => (reduceMotion ? { opacity: 1 - p() } : { transform: [{ translateY: -p() * height }] }));
  const img = useAnimatedStyle(() => ({ transform: [{ scale: reduceMotion ? 1 : 1.12 - 0.12 * p() }] }));
  // The crop is fractions of the photo, drawn to fill the frame (Staff crop to the slot's aspect).
  const crop = photo?.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const imgW = width / crop.w;
  const imgH = height / crop.h;
  return (
    <View style={[styles.frame, { width, height, borderRadius: round ? width / 2 : 6 }]} accessible accessibilityRole="image" accessibilityLabel={label}>
      {photo ? (
        <Animated.View style={[StyleSheet.absoluteFill, img]}>
          <Image source={{ uri: photo.url }} style={{ position: 'absolute', width: imgW, height: imgH, left: -crop.x * imgW, top: -crop.y * imgH }} contentFit="fill" transition={300} />
        </Animated.View>
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.empty]} />
      )}
      <Animated.View style={[StyleSheet.absoluteFill, styles.veil, veil]} />
    </View>
  );
}

function Hero({ data, scrollY, viewport, reduceMotion }: TemplateProps) {
  const { t, lang } = useLang();
  const f = fontsFor(lang);
  const start = new Date(data.startsAt);
  const size = Math.min(viewport.width * 1.3, 620);
  const cue = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, 120], [1, 0], Extrapolation.CLAMP) }));
  const drift = useAnimatedStyle(() => ({ transform: [{ translateY: scrollY.value * 0.35 }] }));
  const [a, b] = data.names;
  return (
    <View style={[styles.hero, { height: viewport.height }]}>
      <Animated.View style={[styles.rangoli, { width: size, height: size, top: (viewport.height - size) / 2 }, drift]}>
        <Rangoli size={size} scrollY={scrollY} reduceMotion={reduceMotion} />
      </Animated.View>
      <View style={styles.names} accessible accessibilityRole="header">
        <Text style={[styles.name, { fontFamily: nameFace(a ?? '') }]} maxFontSizeMultiplier={1.3}>{a ?? data.title.en}</Text>
        {b ? <Text style={[styles.amp, { fontFamily: fonts.latin.displaySemi }]}>&amp;</Text> : null}
        {b ? <Text style={[styles.name, { fontFamily: nameFace(b) }]} maxFontSizeMultiplier={1.3}>{b}</Text> : null}
      </View>
      <Text style={[styles.heroDate, { fontFamily: f.displaySemi }]}>
        {weekday(t, start)}, {dayMonth(t, start)} {start.getFullYear()}
      </Text>
      <Text style={[styles.saveDate, { fontFamily: f.bodyMedium }]}>{t('patrika.saveTheDate')}</Text>
      <Animated.View style={[styles.cue, cue]}>
        <Text style={[styles.cueText, { fontFamily: f.body }]}>{t('patrika.scroll')}</Text>
        <View style={styles.cueStem} />
      </Animated.View>
    </View>
  );
}

function Couple({ data, scrollY, viewport, reduceMotion }: TemplateProps) {
  const { t, lang } = useLang();
  const f = fontsFor(lang);
  const reveal = useSectionReveal(scrollY, viewport.height, reduceMotion);
  const slots = templateMeta('floral').slots;
  const slot = (id: string) => slots.find((s) => s.id === id)!;
  const full = viewport.width - GUTTER * 2;
  const half = (full - 14) / 2;
  const [a, b] = data.names;
  return (
    <View style={styles.section} onLayout={reveal.onLayout}>
      <Rise reveal={reveal}><Text style={[styles.lede, { fontFamily: f.displayItalic }]}>{t('patrika.weddingOf')}</Text></Rise>
      <RevealPhoto photo={data.photos.hero} aspect={slot('hero').aspect} width={full} reveal={reveal} label={data.title.en} />
      <View style={styles.pair}>
        <View>
          <RevealPhoto photo={data.photos.partner1} aspect={slot('partner1').aspect} width={half} reveal={reveal} delay={1.6} label={a ?? ''} />
          <Text style={[styles.caption, { fontFamily: nameFace(a ?? '') }]}>{a}</Text>
        </View>
        <View style={{ marginTop: 48 }}>
          <RevealPhoto photo={data.photos.partner2} aspect={slot('partner2').aspect} width={half} reveal={reveal} delay={2.2} label={b ?? ''} />
          <Text style={[styles.caption, { fontFamily: nameFace(b ?? '') }]}>{b}</Text>
        </View>
      </View>
    </View>
  );
}

function Functions({ data, scrollY, viewport, reduceMotion }: TemplateProps) {
  const { t, lang, pn } = useLang();
  const f = fontsFor(lang);
  const reveal = useSectionReveal(scrollY, viewport.height, reduceMotion);
  if (!data.functions.length) return null;
  return (
    <View style={styles.section} onLayout={reveal.onLayout}>
      <Rise reveal={reveal}><Text style={[styles.h2, { fontFamily: f.display }]} accessibilityRole="header">{t('patrika.celebrations')}</Text></Rise>
      <View style={styles.stem} />
      {data.functions.map((fn, i) => {
        const s = new Date(fn.startsAt);
        return (
          <Rise key={fn.id} reveal={reveal} delay={i * 1.4} style={styles.fn}>
            <View style={[styles.bud, { backgroundColor: floral.petals[i % 5] }]} />
            <Text style={[styles.fnName, { fontFamily: isDevanagari(pn(fn.name)) ? fonts.devanagari.display : f.display }]}>{pn(fn.name)}</Text>
            <Text style={[styles.fnWhen, { fontFamily: f.bodyMedium }]}>
              {weekday(t, s)}, {dayMonth(t, s)}{fn.timeTbd ? '' : ` · ${timeRange(t, s, fn.endsAt ? new Date(fn.endsAt) : undefined)}`}
            </Text>
            <Text style={[styles.fnWhere, { fontFamily: fonts.latin.body }]}>{fn.place.en}</Text>
            <Pressable
              onPress={() => openDirections(fn)}
              accessibilityRole="link"
              style={({ pressed }) => [styles.dir, pressed && { backgroundColor: floral.groundDeep }]}
            >
              <Text style={[styles.dirText, { fontFamily: f.bodySemi }]}>{t('patrika.directions')}</Text>
            </Pressable>
          </Rise>
        );
      })}
    </View>
  );
}

function useNow(everyMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), everyMs); return () => clearInterval(id); }, [everyMs]);
  return now;
}

function Countdown({ data, scrollY, viewport, reduceMotion }: TemplateProps) {
  const { t, lang, pn } = useLang();
  const f = fontsFor(lang);
  const reveal = useSectionReveal(scrollY, viewport.height, reduceMotion);
  const now = useNow(20000);
  const left = Date.parse(data.countdownTo) - now;
  const first = data.functions[0];
  const units = left > 0
    ? [
      { n: Math.floor(left / 86400000), k: 'days' },
      { n: Math.floor(left / 3600000) % 24, k: 'hours' },
      { n: Math.floor(left / 60000) % 60, k: 'minutes' },
    ]
    : [];
  // Lining figures: the display face's old-style 1 reads as an I.
  const numStyle: TextStyle = { fontFamily: fonts.latin.bodySemi, fontVariant: ['tabular-nums', 'lining-nums'] };
  return (
    <View style={[styles.section, styles.center]} onLayout={reveal.onLayout}>
      <Rise reveal={reveal}>
        <Text style={[styles.lede, { fontFamily: f.displayItalic }]}>
          {left <= 0 ? t('patrika.begun') : first ? t('patrika.until', { name: pn(first.name) }) : t('patrika.saveTheDate')}
        </Text>
      </Rise>
      {units.length ? (
        <Rise reveal={reveal} delay={1} style={styles.units}>
          {units.map((u) => (
            <View key={u.k} style={styles.unit} accessible accessibilityLabel={`${u.n} ${t(`patrika.${u.k}`, { count: u.n })}`}>
              <Text style={[styles.num, numStyle]}>{u.n}</Text>
              <Text style={[styles.unitLabel, { fontFamily: f.bodyMedium }]}>{t(`patrika.${u.k}`, { count: u.n })}</Text>
            </View>
          ))}
        </Rise>
      ) : null}
    </View>
  );
}

function Closing({ data, scrollY, viewport, reduceMotion }: TemplateProps) {
  const { t, lang } = useLang();
  const f = fontsFor(lang);
  const reveal = useSectionReveal(scrollY, viewport.height, reduceMotion);
  const start = new Date(data.startsAt);
  const size = Math.min(viewport.width - GUTTER * 4, 280);
  return (
    <View style={[styles.section, styles.center, { paddingBottom: 120 }]} onLayout={reveal.onLayout}>
      <View style={{ width: size + 64, height: size + 64, alignItems: 'center', justifyContent: 'center' }}>
        <View style={StyleSheet.absoluteFill}><Rangoli size={size + 64} scrollY={scrollY} reduceMotion={reduceMotion} spin={false} /></View>
        <RevealPhoto photo={data.photos.closing} aspect={1} width={size - 40} reveal={reveal} label={data.title.en} round />
      </View>
      <Rise reveal={reveal} delay={1.5} style={styles.center}>
        <Text style={[styles.h2, { fontFamily: f.display, marginTop: 28 }]}>{t('patrika.joinUs')}</Text>
        <Text style={[styles.closingNames, { fontFamily: nameFace(data.title.en) }]}>{data.names.join(' & ')}</Text>
        <Text style={[styles.body, { fontFamily: f.body }]}>{t('patrika.withLove')}</Text>
        <Text style={[styles.heroDate, { fontFamily: f.displaySemi, marginTop: 12 }]}>{dayMonth(t, start)} {start.getFullYear()}</Text>
      </Rise>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: GUTTER, overflow: 'hidden' },
  rangoli: { position: 'absolute', alignSelf: 'center' },
  saveDate: { fontSize: 17, color: floral.inkSoft, marginTop: 8, textAlign: 'center' },
  names: { alignItems: 'center' },
  name: { fontSize: 50, lineHeight: 58, color: floral.ink, textAlign: 'center' },
  amp: { fontSize: 32, lineHeight: 38, color: floral.gold },
  heroDate: { fontSize: 20, color: floral.ink, marginTop: 20, textAlign: 'center' },
  cue: { position: 'absolute', bottom: 44, alignItems: 'center' },
  cueText: { fontSize: 14, color: floral.inkSoft },
  cueStem: { width: 1, height: 28, marginTop: 8, backgroundColor: floral.gold },
  section: { paddingHorizontal: GUTTER, paddingTop: 72 },
  center: { alignItems: 'center' },
  lede: { fontSize: 26, lineHeight: 34, color: floral.inkSoft, textAlign: 'center', marginBottom: 24 },
  h2: { fontSize: 38, lineHeight: 46, color: floral.ink, textAlign: 'center', marginBottom: 12 },
  frame: { overflow: 'hidden', backgroundColor: floral.groundDeep },
  empty: { backgroundColor: floral.groundDeep },
  veil: { backgroundColor: floral.ground },
  pair: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  caption: { fontSize: 24, color: floral.ink, textAlign: 'center', marginTop: 10 },
  stem: { position: 'absolute', left: GUTTER + 7, top: 150, bottom: 8, width: 1, backgroundColor: floral.goldSoft },
  fn: { paddingLeft: 36, paddingVertical: 22 },
  bud: { position: 'absolute', left: 0, top: 32, width: 15, height: 15, borderRadius: 8, borderWidth: 2, borderColor: floral.ground },
  fnName: { fontSize: 30, lineHeight: 38, color: floral.ink },
  fnWhen: { fontSize: 17, lineHeight: 24, color: floral.ink, marginTop: 4 },
  fnWhere: { fontSize: 17, lineHeight: 24, color: floral.inkSoft, marginTop: 2 },
  dir: {
    alignSelf: 'flex-start', marginTop: 12, minHeight: 44, paddingHorizontal: 18, justifyContent: 'center',
    borderRadius: 22, borderWidth: 1, borderColor: floral.gold,
  },
  dirText: { fontSize: 16, color: floral.ink },
  units: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', justifyContent: 'center' },
  unit: { alignItems: 'center', flex: 1, maxWidth: 104, paddingVertical: 18, borderRadius: 14, backgroundColor: floral.card },
  num: { fontSize: 44, lineHeight: 54, letterSpacing: -1, color: floral.ink },
  unitLabel: { fontSize: 15, color: floral.inkSoft, marginTop: 2 },
  closingNames: { fontSize: 34, lineHeight: 42, color: floral.ink, textAlign: 'center', marginTop: 6 },
  body: { fontSize: 18, lineHeight: 26, color: floral.inkSoft, textAlign: 'center', marginTop: 10 },
});

export const Floral: PatrikaTemplate = {
  meta: templateMeta('floral'), Backdrop, Content, ground: floral.ground, chrome: { ink: floral.ink, surface: '#FFF8F8' }, statusBar: 'dark',
};
