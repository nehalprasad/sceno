import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { Canvas, LinearGradient, Path, vec } from '@shopify/react-native-skia';
import Animated, {
  Easing, Extrapolation, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { useLang } from '@/i18n';
import { fonts, fontsFor } from '@/theme';
import { dayMonth, timeRange, weekday } from '@/lib/dates';
import { openDirections } from '@/lib/actions';
import { templateMeta } from '../../catalog';
import type { PatrikaTemplate, TemplateProps } from '../../types';
import { ArchPhoto, Colonnade, Lamp, archPath, useClock } from './arch';
import { royal } from './palette';

const GUTTER = 24;
const isDevanagari = (s: string) => /[ऀ-ॿ]/.test(s);
/** Names stay as typed, so their face follows their own script, not the app language. */
const nameFace = (s: string) => (isDevanagari(s) ? fonts.devanagari.display : fonts.latin.display);
const meta = templateMeta('royal');
const aspectOf = (id: string) => meta.slots.find((s) => s.id === id)!.aspect;

function Backdrop({ viewport, scrollY }: TemplateProps) {
  return <Colonnade width={viewport.width} height={viewport.height} scrollY={scrollY} />;
}

function Content(props: TemplateProps) {
  const time = useClock(props.reduceMotion);
  return (
    <View>
      <Hero {...props} time={time} />
      <Couple {...props} time={time} />
      <Functions {...props} time={time} />
      <Countdown {...props} />
      <Closing {...props} time={time} />
    </View>
  );
}
type Props = TemplateProps & { time: SharedValue<number> };

/** Where a section sits in the scroll; `at(offset)` gives 0..1 as that point comes into view. */
function useSection(scrollY: SharedValue<number>, viewportH: number) {
  const top = useSharedValue(1e6);
  const onLayout = (e: { nativeEvent: { layout: { y: number } } }) => { top.value = e.nativeEvent.layout.y; };
  return { top, onLayout, scrollY, viewportH };
}
type Section = ReturnType<typeof useSection>;

function useProgress(s: Section, offset: number, reduceMotion: boolean) {
  return useDerivedValue(() => {
    if (reduceMotion) return 1;
    return interpolate(s.scrollY.value + s.viewportH - s.top.value - offset, [0, s.viewportH * 0.5], [0, 1], Extrapolation.CLAMP);
  });
}

/** Text that fades up with the scroll. Under Reduce Motion it is simply there. */
function Appear({ s, offset = 0, reduceMotion, children, style }: { s: Section; offset?: number; reduceMotion: boolean; children: ReactNode; style?: object }) {
  const a = useAnimatedStyle(() => {
    if (reduceMotion) return { opacity: 1 };
    const p = interpolate(s.scrollY.value + s.viewportH - s.top.value - 40 - offset, [0, s.viewportH * 0.3], [0, 1], Extrapolation.CLAMP);
    return { opacity: p, transform: [{ translateY: (1 - p) * 16 }] };
  });
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** A short gold rule with a diamond at its centre. */
function Rule({ width = 120 }: { width?: number }) {
  return (
    <View style={[styles.rule, { width }]} accessible={false}>
      <View style={styles.ruleLine} /><View style={styles.diamond} /><View style={styles.ruleLine} />
    </View>
  );
}

function Hero({ data, scrollY, viewport, reduceMotion, time }: Props) {
  const { t, lang } = useLang();
  const f = fontsFor(lang);
  const start = new Date(data.startsAt);
  const w = Math.min(viewport.width - GUTTER * 2, 400);
  const h = Math.min(viewport.height * 0.78, w * 1.75);
  const gate = useMemo(() => archPath(w, h, 2), [w, h]);
  const inner = useMemo(() => archPath(w, h, 12), [w, h]);
  const open = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!reduceMotion) open.value = withDelay(200, withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.cubic) }));
  }, [open, reduceMotion]);
  const innerEnd = useDerivedValue(() => Math.max(0, (open.value - 0.25) / 0.75));
  const words = useAnimatedStyle(() => ({ opacity: interpolate(open.value, [0.45, 1], [0, 1], Extrapolation.CLAMP) }));
  const cue = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, 120], [1, 0], Extrapolation.CLAMP) }));
  const [a, b] = data.names;
  return (
    <View style={[styles.hero, { height: viewport.height }]}>
      <View style={{ width: w, height: h }}>
        <Canvas style={StyleSheet.absoluteFill}>
          <Path path={gate} color={royal.groundRaised} />
          <Path path={gate} style="stroke" strokeWidth={2} end={open}>
            <LinearGradient start={vec(0, 0)} end={vec(w, h)} colors={[royal.goldDeep, royal.gold, royal.shine, royal.gold, royal.goldDeep]} />
          </Path>
          <Path path={inner} style="stroke" strokeWidth={0.75} end={innerEnd} color={royal.goldDeep} />
        </Canvas>
        <View style={[styles.lampL, { top: h - 44 }]}><Lamp size={64} time={time} /></View>
        <View style={[styles.lampR, { top: h - 44 }]}><Lamp size={64} time={time} seed={2} /></View>
        <Animated.View style={[styles.heroWords, { paddingTop: w * 0.42 }, words]}>
          <View style={styles.names} accessible accessibilityRole="header">
            <Text style={[styles.name, { fontFamily: nameFace(a ?? '') }]} maxFontSizeMultiplier={1.3} adjustsFontSizeToFit numberOfLines={2}>{a ?? data.title.en}</Text>
            {b ? <Text style={[styles.amp, { fontFamily: fonts.latin.displayItalic }]}>&amp;</Text> : null}
            {b ? <Text style={[styles.name, { fontFamily: nameFace(b) }]} maxFontSizeMultiplier={1.3} adjustsFontSizeToFit numberOfLines={2}>{b}</Text> : null}
          </View>
          <Rule />
          <Text style={[styles.heroDate, { fontFamily: f.displaySemi }]}>{weekday(t, start)}, {dayMonth(t, start)} {start.getFullYear()}</Text>
          <Text style={[styles.saveDate, { fontFamily: f.bodyMedium }]}>{t('patrika.saveTheDate')}</Text>
        </Animated.View>
      </View>
      <Animated.View style={[styles.cue, cue]}>
        <Text style={[styles.cueText, { fontFamily: f.body }]}>{t('patrika.scroll')}</Text>
        <View style={styles.cueStem} />
      </Animated.View>
    </View>
  );
}

/** Three arches like a durbar hall: the couple in the tall centre, each of them either side. */
function Couple({ data, scrollY, viewport, reduceMotion, time }: Props) {
  const { t, lang } = useLang();
  const f = fontsFor(lang);
  const s = useSection(scrollY, viewport.height);
  const full = viewport.width - GUTTER * 2;
  const gap = 10;
  const centreW = full * 0.44;
  const sideW = (full - centreW - gap * 2) / 2;
  const centreH = centreW / aspectOf('hero');
  const sideH = sideW / aspectOf('partner1');
  const pc = useProgress(s, 0, reduceMotion);
  const pl = useProgress(s, 90, reduceMotion);
  const pr = useProgress(s, 150, reduceMotion);
  const [a, b] = data.names;
  return (
    <View style={styles.section} onLayout={s.onLayout}>
      <Appear s={s} reduceMotion={reduceMotion}><Text style={[styles.lede, { fontFamily: f.displayItalic }]}>{t('patrika.weddingOf')}</Text></Appear>
      <View style={styles.durbar}>
        <View style={styles.side} accessible accessibilityRole="image" accessibilityLabel={a ?? ''}>
          <ArchPhoto photo={data.photos.partner1} width={sideW} height={sideH} progress={pl} time={time} />
          <Text style={[styles.caption, { fontFamily: nameFace(a ?? '') }]} numberOfLines={1} adjustsFontSizeToFit>{a}</Text>
        </View>
        <View accessible accessibilityRole="image" accessibilityLabel={data.title.en}>
          <ArchPhoto photo={data.photos.hero} width={centreW} height={centreH} progress={pc} time={time} />
        </View>
        <View style={styles.side} accessible accessibilityRole="image" accessibilityLabel={b ?? ''}>
          <ArchPhoto photo={data.photos.partner2} width={sideW} height={sideH} progress={pr} time={time} />
          <Text style={[styles.caption, { fontFamily: nameFace(b ?? '') }]} numberOfLines={1} adjustsFontSizeToFit>{b}</Text>
        </View>
      </View>
    </View>
  );
}

function Functions({ data, scrollY, viewport, reduceMotion, time }: Props) {
  const { t, lang, pn } = useLang();
  const f = fontsFor(lang);
  const s = useSection(scrollY, viewport.height);
  if (!data.functions.length) return null;
  return (
    <View style={[styles.section, styles.center]} onLayout={s.onLayout}>
      <Appear s={s} reduceMotion={reduceMotion} style={styles.center}>
        <Text style={[styles.h2, { fontFamily: f.display }]} accessibilityRole="header">{t('patrika.celebrations')}</Text>
        <Rule />
      </Appear>
      {data.functions.map((fn, i) => {
        const at = new Date(fn.startsAt);
        const name = pn(fn.name);
        return (
          <Appear key={fn.id} s={s} offset={120 + i * 110} reduceMotion={reduceMotion} style={styles.fn}>
            <Lamp size={56} time={time} seed={i * 1.7} />
            <Text style={[styles.fnName, { fontFamily: isDevanagari(name) ? fonts.devanagari.display : f.display }]}>{name}</Text>
            <Text style={[styles.fnWhen, { fontFamily: f.bodyMedium }]}>
              {weekday(t, at)}, {dayMonth(t, at)}{fn.timeTbd ? '' : ` · ${timeRange(t, at, fn.endsAt ? new Date(fn.endsAt) : undefined)}`}
            </Text>
            <Text style={[styles.fnWhere, { fontFamily: fonts.latin.body }]}>{fn.place.en}</Text>
            <Pressable
              onPress={() => openDirections(fn)}
              accessibilityRole="link"
              style={({ pressed }) => [styles.dir, pressed && { backgroundColor: royal.goldFaint }]}
            >
              <Text style={[styles.dirText, { fontFamily: f.bodySemi }]}>{t('patrika.directions')}</Text>
            </Pressable>
          </Appear>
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
  const s = useSection(scrollY, viewport.height);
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
  const numStyle: TextStyle = { fontFamily: fonts.latin.displaySemi, fontVariant: ['tabular-nums', 'lining-nums'] };
  return (
    <View style={[styles.section, styles.center]} onLayout={s.onLayout}>
      <Appear s={s} reduceMotion={reduceMotion}>
        <Text style={[styles.lede, { fontFamily: f.displayItalic }]}>
          {left <= 0 ? t('patrika.begun') : first ? t('patrika.until', { name: pn(first.name) }) : t('patrika.saveTheDate')}
        </Text>
      </Appear>
      {units.length ? (
        <Appear s={s} offset={60} reduceMotion={reduceMotion} style={styles.units}>
          {units.map((u, i) => (
            <View key={u.k} style={[styles.unit, i > 0 && styles.unitRule]} accessible accessibilityLabel={`${u.n} ${t(`patrika.${u.k}`, { count: u.n })}`}>
              <Text style={[styles.num, numStyle]}>{u.n}</Text>
              <Text style={[styles.unitLabel, { fontFamily: f.bodyMedium }]}>{t(`patrika.${u.k}`, { count: u.n })}</Text>
            </View>
          ))}
        </Appear>
      ) : null}
    </View>
  );
}

function Closing({ data, scrollY, viewport, reduceMotion, time }: Props) {
  const { t, lang } = useLang();
  const f = fontsFor(lang);
  const s = useSection(scrollY, viewport.height);
  const start = new Date(data.startsAt);
  const w = Math.min(viewport.width - GUTTER * 2, 360);
  const h = w / aspectOf('closing');
  const p = useProgress(s, 0, reduceMotion);
  return (
    <View style={[styles.section, styles.center, { paddingBottom: 120 }]} onLayout={s.onLayout}>
      <View accessible accessibilityRole="image" accessibilityLabel={data.title.en}>
        <ArchPhoto photo={data.photos.closing} width={w} height={h} progress={p} time={time} />
      </View>
      <Appear s={s} offset={160} reduceMotion={reduceMotion} style={styles.center}>
        <Text style={[styles.h2, { fontFamily: f.display, marginTop: 32 }]}>{t('patrika.joinUs')}</Text>
        <Text style={[styles.closingNames, { fontFamily: nameFace(data.title.en) }]}>{data.names.join(' & ')}</Text>
        <Rule width={96} />
        <Text style={[styles.body, { fontFamily: f.body }]}>{t('patrika.withLove')}</Text>
        <Text style={[styles.heroDate, { fontFamily: f.displaySemi }]}>{dayMonth(t, start)} {start.getFullYear()}</Text>
      </Appear>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: GUTTER },
  heroWords: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', paddingHorizontal: 28 },
  lampL: { position: 'absolute', left: -24 },
  lampR: { position: 'absolute', right: -24 },
  names: { alignItems: 'center' },
  name: { fontSize: 46, lineHeight: 54, color: royal.ivory, textAlign: 'center' },
  amp: { fontSize: 34, lineHeight: 40, color: royal.gold },
  heroDate: { fontSize: 20, lineHeight: 26, color: royal.ivory, marginTop: 12, textAlign: 'center' },
  saveDate: { fontSize: 16, color: royal.ivorySoft, marginTop: 6, textAlign: 'center' },
  cue: { position: 'absolute', bottom: 36, alignItems: 'center' },
  cueText: { fontSize: 14, color: royal.ivorySoft },
  cueStem: { width: 1, height: 26, marginTop: 8, backgroundColor: royal.gold },
  rule: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', marginTop: 16 },
  ruleLine: { flex: 1, height: 1, backgroundColor: royal.goldDeep },
  diamond: { width: 7, height: 7, marginHorizontal: 8, backgroundColor: royal.gold, transform: [{ rotate: '45deg' }] },
  section: { paddingHorizontal: GUTTER, paddingTop: 80 },
  center: { alignItems: 'center' },
  lede: { fontSize: 26, lineHeight: 34, color: royal.ivorySoft, textAlign: 'center', marginBottom: 28 },
  h2: { fontSize: 38, lineHeight: 46, color: royal.ivory, textAlign: 'center' },
  durbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  side: { alignItems: 'center' },
  caption: { fontSize: 20, color: royal.ivory, marginTop: 10, textAlign: 'center' },
  fn: { alignItems: 'center', paddingTop: 36, alignSelf: 'stretch' },
  fnName: { fontSize: 30, lineHeight: 38, color: royal.ivory, textAlign: 'center', marginTop: -6 },
  fnWhen: { fontSize: 17, lineHeight: 24, color: royal.gold, marginTop: 6, textAlign: 'center' },
  fnWhere: { fontSize: 17, lineHeight: 24, color: royal.ivorySoft, marginTop: 2, textAlign: 'center' },
  dir: {
    marginTop: 14, minHeight: 44, paddingHorizontal: 20, justifyContent: 'center',
    borderRadius: 22, borderWidth: 1, borderColor: royal.gold,
  },
  dirText: { fontSize: 16, color: royal.ivory },
  units: { flexDirection: 'row', alignSelf: 'stretch', justifyContent: 'center' },
  unit: { alignItems: 'center', flex: 1, maxWidth: 110, paddingVertical: 6 },
  unitRule: { borderLeftWidth: 1, borderLeftColor: royal.goldDeep },
  num: { fontSize: 52, lineHeight: 60, color: royal.gold },
  unitLabel: { fontSize: 15, color: royal.ivorySoft, marginTop: 2 },
  closingNames: { fontSize: 34, lineHeight: 42, color: royal.ivory, textAlign: 'center', marginTop: 6 },
  body: { fontSize: 18, lineHeight: 26, color: royal.ivorySoft, textAlign: 'center', marginTop: 14 },
});

export const Royal: PatrikaTemplate = {
  meta, Backdrop, Content, ground: royal.ground, chrome: { ink: royal.ivory, surface: royal.groundRaised }, statusBar: 'light',
};
