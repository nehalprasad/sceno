import { useEffect, useMemo } from 'react';
import { Canvas, Circle, Group, LinearGradient, Path, RadialGradient, Skia, vec } from '@shopify/react-native-skia';
import {
  Easing, useDerivedValue, useFrameCallback, useSharedValue, withDelay, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { floral, petalTips } from './palette';

/** One petal, 1 unit long, pointing right from the origin. */
const PETAL = Skia.Path.MakeFromSVGString('M0 0 C0.22 -0.36 0.7 -0.44 1 0 C0.7 0.44 0.22 0.36 0 0 Z')!;

function Petal({ color, size }: { color: number; size: number }) {
  return (
    <Group transform={[{ scale: size }]}>
      <Path path={PETAL}>
        <LinearGradient start={vec(0, 0)} end={vec(1, 0)} colors={[floral.petals[color], petalTips[color]]} />
      </Path>
    </Group>
  );
}

// Petals frame a calm centre so the names on top stay easy to read.
const RINGS = [
  { n: 24, r: 0.335, len: 0.07, color: 3 },
  { n: 28, r: 0.375, len: 0.075, color: 0 },
  { n: 32, r: 0.425, len: 0.065, color: 1 },
  { n: 40, r: 0.465, len: 0.045, color: 2 },
];
const CENTRE = 0.32;

/** Concentric rings of petals that bloom outward once, then turn gently with the scroll. */
export function Rangoli({ size, scrollY, reduceMotion, spin = true }: { size: number; scrollY: SharedValue<number>; reduceMotion: boolean; spin?: boolean }) {
  const bloom = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!reduceMotion) bloom.value = withDelay(150, withTiming(1, { duration: 1800, easing: Easing.out(Easing.exp) }));
  }, [bloom, reduceMotion]);
  const c = size / 2;
  return (
    <Canvas style={{ width: size, height: size }} accessible={false}>
      <Circle cx={c} cy={c} r={c}>
        <RadialGradient c={vec(c, c)} r={c} colors={[floral.glow, 'rgba(255,233,196,0)']} />
      </Circle>
      {RINGS.map((ring, i) => (
        <Ring key={i} index={i} ring={ring} size={size} bloom={bloom} scrollY={scrollY} reduceMotion={reduceMotion} spin={spin} />
      ))}
      <Circle cx={c} cy={c} r={size * CENTRE} color="rgba(252,243,243,0.9)" />
      <Circle cx={c} cy={c} r={size * CENTRE}>
        <RadialGradient c={vec(c, c)} r={size * CENTRE} colors={['rgba(255,233,196,0.55)', 'rgba(255,233,196,0)']} />
      </Circle>
      <Circle cx={c} cy={c} r={size * (CENTRE - 0.012)} color={floral.goldSoft} style="stroke" strokeWidth={1} />
      <Circle cx={c} cy={c} r={size * 0.49} color={floral.goldSoft} style="stroke" strokeWidth={1} />
    </Canvas>
  );
}

function Ring({ index, ring, size, bloom, scrollY, reduceMotion, spin }: {
  index: number; ring: (typeof RINGS)[number]; size: number;
  bloom: SharedValue<number>; scrollY: SharedValue<number>; reduceMotion: boolean; spin: boolean;
}) {
  const c = size / 2;
  const dir = index % 2 ? -1 : 1;
  const transform = useDerivedValue(() => {
    // Inner rings open first; each ring takes 40% of the bloom.
    const p = Math.min(1, Math.max(0, (bloom.value - index * 0.15) / 0.4));
    // Turn only while the rangoli can be on screen, so an off-screen canvas never redraws.
    const turn = spin && !reduceMotion ? dir * Math.min(scrollY.value, size) * 0.0012 : 0;
    return [{ rotate: turn + (1 - p) * dir * 0.6 }, { scale: 0.4 + 0.6 * p }];
  });
  const opacity = useDerivedValue(() => Math.min(1, Math.max(0, (bloom.value - index * 0.15) / 0.25)));
  // All petals of one colour in a ring are one path: two draws per ring instead of one per petal.
  const paths = useMemo(() => {
    const even = Skia.PathBuilder.Make();
    const odd = Skia.PathBuilder.Make();
    for (let k = 0; k < ring.n; k++) {
      const a = (k / ring.n) * Math.PI * 2 + (index % 2 ? Math.PI / ring.n : 0);
      const m = Skia.Matrix();
      m.translate(c, c); m.rotate(a); m.translate(ring.r * size, 0); m.scale(ring.len * size, ring.len * size);
      (k % 2 && index > 1 ? odd : even).addPath(PETAL, m);
    }
    return [even.build(), odd.build()];
  }, [ring, index, size, c]);
  const inner = ring.r * size;
  const outer = (ring.r + ring.len) * size;
  return (
    <Group origin={vec(c, c)} transform={transform} opacity={opacity}>
      {paths.map((path, j) => {
        const col = (ring.color + j) % 5;
        return (
          <Path key={j} path={path}>
            <RadialGradient c={vec(c, c)} r={outer} positions={[inner / outer, 1]} colors={[floral.petals[col], petalTips[col]]} />
          </Path>
        );
      })}
    </Group>
  );
}

const DRIFT = Array.from({ length: 10 }, (_, i) => ({
  x: ((i * 37) % 100) / 100,
  y: ((i * 61) % 100) / 100,
  speed: 0.012 + (i % 4) * 0.004, // px per ms
  sway: 10 + (i % 3) * 8,
  spin: (i % 2 ? 1 : -1) * (0.0004 + (i % 3) * 0.0002),
  size: 14 + (i % 4) * 5,
  color: i % 5,
}));

/** A few loose petals falling behind the page; they drift slower than the scroll for depth. */
export function DriftingPetals({ width, height, scrollY, reduceMotion }: {
  width: number; height: number; scrollY: SharedValue<number>; reduceMotion: boolean;
}) {
  const time = useSharedValue(0);
  useFrameCallback((f) => { time.value = f.timeSinceFirstFrame; }, !reduceMotion);
  return (
    <Canvas style={{ width, height }}>
      {DRIFT.map((p, i) => <DriftPetal key={i} p={p} width={width} height={height} time={time} scrollY={scrollY} />)}
    </Canvas>
  );
}

function DriftPetal({ p, width, height, time, scrollY }: {
  p: (typeof DRIFT)[number]; width: number; height: number; time: SharedValue<number>; scrollY: SharedValue<number>;
}) {
  const transform = useDerivedValue(() => {
    const t = time.value;
    const span = height + 80;
    const raw = p.y * span + t * p.speed - scrollY.value * 0.35;
    const y = (((raw % span) + span) % span) - 40;
    const x = p.x * width + Math.sin(t * 0.001 + p.x * 6) * p.sway;
    return [{ translateX: x }, { translateY: y }, { rotate: t * p.spin + p.x * 6 }];
  });
  return (
    <Group transform={transform} opacity={0.55}>
      <Petal color={p.color} size={p.size} />
    </Group>
  );
}
