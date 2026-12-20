import type { ComponentType } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import type { TemplateMeta } from './catalog';
import type { PatrikaData } from './data';

/** The song, as a Template sees it. The engine owns the player; starting at `startSec` is its job. */
export interface PatrikaAudio {
  hasSong: boolean;
  playing: boolean;
  muted: boolean;
  setMuted: (muted: boolean) => void;
}

/** What the engine hands every Template. */
export interface TemplateProps {
  data: PatrikaData;
  /** Content offset of the Patrika's scroll, in px, updated on the UI thread. */
  scrollY: SharedValue<number>;
  audio: PatrikaAudio;
  /** Screen size the Patrika fills. */
  viewport: { width: number; height: number };
  /** True when the Guest asked the OS to reduce motion. */
  reduceMotion: boolean;
}

/** A Template: its meta (slots, sections) plus how it draws.
 * `Backdrop` sits fixed behind the scroll; `Content` scrolls and must render every section in `meta.sections`. */
export interface PatrikaTemplate {
  meta: TemplateMeta;
  Backdrop?: ComponentType<TemplateProps>;
  Content: ComponentType<TemplateProps>;
  /** Screen colour under everything, shown before the first frame draws. */
  ground: string;
  /** Colours for the engine's own controls (the mute button). */
  chrome: { ink: string; surface: string };
  /** Phone status bar text over `ground`: 'light' on a dark ground, 'dark' on a light one. */
  statusBar: 'light' | 'dark';
}
