import { useMemo } from 'react';
import { Canvas, Circle, Group, Image, LinearGradient, Path, RadialGradient, Rect, Skia, useImage, vec } from '@shopify/react-native-skia';
import { useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import type { SlotPhoto } from '../../data';
import { royal } from './palette';

/** A pointed palace arch filling w x h: straight jambs, then two curves meeting at the crown. */
export function archPath(w: number, h: number, inset = 0) {
  const x0 = inset, x1 = w - inset, y0 = inset, y1 = h - inset;
  const cw = x1 - x0;
  const shoulder = y0 + Math.min(cw * 0.55, (y1 - y0) * 0.5);
  const mid = (x0 + x1) / 2;
  const s = shoulder - y0;
  return Skia.Path.MakeFromSVGString(
    `M${x0} ${y1} L${x0} ${shoulder} C${x0} ${shoulder - s * 0.55} ${mid - cw * 0.16} ${y0 + s * 0.22} ${mid} ${y0} ` +
    `C${mid + cw * 0.16} ${y0 + s * 0.22} ${x1} ${shoulder - s * 0.55} ${x1} ${shoulder} L${x1} ${y1} Z`,
  )!;
}

/** Shared clock for shimmer and lamp flicker; stopped under Reduce Motion. */
export function useClock(reduceMotion: boolean) {
  const time = useSharedValue(0);
  useFrameCallback((f) => { time.value = f.timeSinceFirstFrame; }, !reduceMotion);
  return time;
}

/** A gold line whose bright band slides along it, slowly. */
function useShimmer(time: SharedValue<number>, w: number, h: number) {
  const start = useDerivedValue(() => {
    const p = ((time.value / 4200) % 1.6) - 0.3;
    return vec(p * (w + h) - h, 0);
  });
  const end = useDerivedValue(() => vec(start.value.x + h, h));
  return { start, end };
}

/**
 * A photo inside an arch. `progress` (0..1) traces the gold outline first, then the photo warms in.
 * The crop is fractions of the photo, drawn to fill the arch's box.
 */
export function ArchPhoto({ photo, width, height, progress, time }: {
  photo: SlotPhoto | null; width: number; height: number; progress: SharedValue<number>; time: SharedValue<number>;
}) {
  const image = useImage(photo?.url ?? null);
  const pad = 6;
  const clip = useMemo(() => archPath(width, height, pad + 3), [width, height]);
  const outer = useMemo(() => archPath(width, height, 1.5), [width, height]);
  const crop = photo?.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const imgW = width / crop.w;
  const imgH = height / crop.h;
  const trace = useDerivedValue(() => Math.min(1, progress.value / 0.6));
  const fill = useDerivedValue(() => Math.max(0, (progress.value - 0.35) / 0.65));
  const { start, end } = useShimmer(time, width, height);
  return (
    <Canvas style={{ width, height }}>
      <Path path={clip} color={royal.groundRaised} />
      {image ? (
        <Group clip={clip} opacity={fill}>
          <Image image={image} x={-crop.x * imgW} y={-crop.y * imgH} width={imgW} height={imgH} fit="fill" />
          {/* Lamplight from below, so every photo sits in the same warm room. */}
          <Rect x={0} y={0} width={width} height={height}>
            <LinearGradient start={vec(0, height * 0.55)} end={vec(0, height)} colors={['rgba(21,18,43,0)', 'rgba(21,18,43,0.45)']} />
          </Rect>
        </Group>
      ) : null}
      <Path path={outer} style="stroke" strokeWidth={1.5} end={trace} color={royal.gold}>
        <LinearGradient start={start} end={end} colors={[royal.goldDeep, royal.gold, royal.shine, royal.gold, royal.goldDeep]} positions={[0, 0.4, 0.5, 0.6, 1]} />
      </Path>
      <Path path={clip} style="stroke" strokeWidth={0.75} end={trace} color={royal.goldDeep} />
    </Canvas>
  );
}

/** An oil-lamp glow: a flame and a soft halo that breathe a little. */
export function Lamp({ size, time, seed = 0 }: { size: number; time: SharedValue<number>; seed?: number }) {
  const c = size / 2;
  const halo = useDerivedValue(() => c * (0.92 + 0.08 * Math.sin(time.value * 0.004 + seed) * Math.sin(time.value * 0.0017 + seed * 2)));
  const flame = useMemo(() => Skia.Path.MakeFromSVGString(
    `M${c} ${c - size * 0.16} C${c + size * 0.07} ${c - size * 0.04} ${c + size * 0.06} ${c + size * 0.05} ${c} ${c + size * 0.06} ` +
    `C${c - size * 0.06} ${c + size * 0.05} ${c - size * 0.07} ${c - size * 0.04} ${c} ${c - size * 0.16} Z`,
  )!, [c, size]);
  return (
    <Canvas style={{ width: size, height: size }}>
      <Circle cx={c} cy={c} r={halo}>
        <RadialGradient c={vec(c, c)} r={c} colors={[royal.flameGlow, 'rgba(255,170,70,0)']} />
      </Circle>
      <Path path={flame} color={royal.flame} />
    </Canvas>
  );
}

/** A faint colonnade behind the page, moving slower than the scroll. */
export function Colonnade({ width, height, scrollY }: { width: number; height: number; scrollY: SharedValue<number> }) {
  const bay = width / 3;
  const tall = height * 0.9;
  const path = useMemo(() => {
    const b = Skia.PathBuilder.Make();
    for (let i = -1; i < 4; i++) {
      const m = Skia.Matrix(); m.translate(i * bay + bay * 0.12, 0);
      b.addPath(archPath(bay * 0.76, tall), m);
    }
    return b.build();
  }, [bay, tall]);
  const transform = useDerivedValue(() => [{ translateY: height * 0.08 - ((scrollY.value * 0.18) % tall) }]);
  const transform2 = useDerivedValue(() => [{ translateY: height * 0.08 + tall - ((scrollY.value * 0.18) % tall) }]);
  return (
    <Canvas style={{ width, height }}>
      <Group transform={transform}><Path path={path} style="stroke" strokeWidth={1} color={royal.goldFaint} /></Group>
      <Group transform={transform2}><Path path={path} style="stroke" strokeWidth={1} color={royal.goldFaint} /></Group>
    </Canvas>
  );
}
