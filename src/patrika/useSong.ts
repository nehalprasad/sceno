import { useEffect, useRef, useState } from 'react';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import type { PatrikaAudio } from './types';

/** Plays the Patrika's song once from `startSec`. Released when the Patrika unmounts. */
export function useSong(url: string | null, startSec: number): PatrikaAudio & { fadeOut: (ms: number) => void } {
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);
  const [muted, setMutedState] = useState(false);
  const started = useRef(false);

  useEffect(() => { setAudioModeAsync({ playsInSilentMode: true }).catch(() => {}); }, []);

  // Seek before the first play so the opening bars before `startSec` are never heard.
  useEffect(() => {
    if (!url || started.current || !status.isLoaded) return;
    started.current = true;
    // If the seek fails, stay silent rather than play the opening bars.
    player.seekTo(Math.max(0, startSec)).then(() => player.play(), () => {});
  }, [url, status.isLoaded, startSec, player]);

  const fade = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (fade.current) clearInterval(fade.current); }, []);

  return {
    /** Lowers the volume to nothing over `ms`, so leaving the Patrika never cuts the song mid-bar. */
    fadeOut: (ms) => {
      if (fade.current || !status.playing) return;
      const steps = Math.max(1, Math.round(ms / 50));
      let i = 0;
      fade.current = setInterval(() => {
        i += 1;
        player.volume = Math.max(0, 1 - i / steps);
        if (i >= steps && fade.current) { clearInterval(fade.current); fade.current = null; player.pause(); }
      }, 50);
    },
    hasSong: !!url && status.isLoaded,
    playing: status.playing,
    muted,
    setMuted: (m) => {
      // expo-audio exposes mute as a property on the native player; there is no setter method.
      // eslint-disable-next-line react-hooks/immutability
      player.muted = m;
      setMutedState(m);
    },
  };
}
