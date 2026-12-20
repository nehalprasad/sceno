import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { GestureDetector, useExclusiveGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const MAX = 5;
const DOUBLE_TAP = 2.5;

/** Keeps a zoomed photo from being dragged past the frame's edge. */
function clamp(v: number, scale: number, size: number) {
  'worklet';
  const max = (size * (scale - 1)) / 2;
  return Math.min(max, Math.max(-max, v));
}

/**
 * A whole photo (never cropped) that zooms: pinch around the fingers, double-tap to zoom in at that spot or back
 * out, and drag to move around once zoomed. `onZoomChange` lets a pager stop swiping while the photo is zoomed.
 * `full` is the original: loaded only once zoomed, so the detail stays sharp without slowing down swiping.
 */
export function ZoomableImage({ uri, full, placeholder, width, height, onZoomChange }: {
  uri: string; full?: string; placeholder?: string; width: number; height: number; onZoomChange?: (zoomed: boolean) => void;
}) {
  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  // Where a pinch or drag started.
  const s0 = useSharedValue(1);
  const x0 = useSharedValue(0);
  const y0 = useSharedValue(0);
  const fx = useSharedValue(0);
  const fy = useSharedValue(0);
  const [zoomed, setZoomed] = useState(false);
  const report = (z: boolean) => { setZoomed(z); onZoomChange?.(z); };

  const settle = () => {
    'worklet';
    if (scale.value < 1.02) {
      scale.value = withTiming(1); tx.value = withTiming(0); ty.value = withTiming(0);
      scheduleOnRN(report, false);
    } else {
      tx.value = withTiming(clamp(tx.value, scale.value, width));
      ty.value = withTiming(clamp(ty.value, scale.value, height));
      scheduleOnRN(report, true);
    }
  };

  const pinch = usePinchGesture({
    onActivate: (e) => {
      'worklet';
      s0.value = scale.value; x0.value = tx.value; y0.value = ty.value;
      fx.value = e.focalX - width / 2; fy.value = e.focalY - height / 2;
    },
    onUpdate: (e) => {
      'worklet';
      const s = Math.min(MAX, Math.max(0.8, s0.value * e.scale));
      // Keep the point between the fingers in place while the scale changes.
      tx.value = fx.value - (fx.value - x0.value) * (s / s0.value);
      ty.value = fy.value - (fy.value - y0.value) * (s / s0.value);
      scale.value = s;
    },
    onDeactivate: () => { 'worklet'; settle(); },
  });

  // Only while zoomed, so an unzoomed photo still swipes to the next one.
  const pan = usePanGesture({
    enabled: zoomed,
    onActivate: () => { 'worklet'; x0.value = tx.value; y0.value = ty.value; },
    onUpdate: (e) => {
      'worklet';
      tx.value = clamp(x0.value + e.translationX, scale.value, width);
      ty.value = clamp(y0.value + e.translationY, scale.value, height);
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: (e) => {
      'worklet';
      if (scale.value > 1.02) {
        scale.value = withTiming(1); tx.value = withTiming(0); ty.value = withTiming(0);
        scheduleOnRN(report, false);
      } else {
        scale.value = withTiming(DOUBLE_TAP);
        tx.value = withTiming(clamp(-(e.x - width / 2) * (DOUBLE_TAP - 1), DOUBLE_TAP, width));
        ty.value = withTiming(clamp(-(e.y - height / 2) * (DOUBLE_TAP - 1), DOUBLE_TAP, height));
        scheduleOnRN(report, true);
      }
    },
  });

  const pinchAndPan = useSimultaneousGestures(pinch, pan);
  const gesture = useExclusiveGestures(doubleTap, pinchAndPan);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }] }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[{ width, height }, styles.clip]} collapsable={false}>
        <Animated.View style={[StyleSheet.absoluteFill, style]}>
          <Image source={{ uri: zoomed && full ? full : uri }} placeholder={zoomed && full ? { uri } : placeholder ? { uri: placeholder } : undefined} placeholderContentFit="contain"
            style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ clip: { overflow: 'hidden' } });
