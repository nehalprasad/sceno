import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { httpsCallable } from 'firebase/functions';
import { Button, Txt } from '@/components/ui';
import { useLang } from '@/i18n';
import { buildPatrikaData, PatrikaView, templateMeta, type PatrikaData } from '@/patrika';
import type { FunctionInput, SlotPhoto, WeddingInput } from '@/patrika/data';
import { firebaseEnabled, fb } from '@/services/firebase';
import { colors } from '@/theme';

interface PreviewResponse {
  templateId: string;
  wedding: WeddingInput;
  functions: FunctionInput[];
  photos: Record<string, SlotPhoto>;
  song: { url: string; startSec: number } | null;
}

/** Media URLs from the Storage emulator name the Mac's loopback; a phone reaches it at EXPO_PUBLIC_EMULATOR_HOST. */
const reachable = (url: string) => {
  const host = process.env.EXPO_PUBLIC_EMULATOR_HOST;
  return host ? url.replace(/^http:\/\/(?:127\.0\.0\.1|localhost|0\.0\.0\.0)(?=:\d+\/)/, `http://${host}`) : url;
};

type State =
  | { kind: 'loading' }
  | { kind: 'error'; gone: boolean }
  | { kind: 'ready'; templateId: string; data: PatrikaData; song: PreviewResponse['song'] };

async function openPreview(token: string): Promise<State> {
  try {
    const r = (await httpsCallable<{ token: string }, PreviewResponse>(fb().fns, 'openPatrikaPreview')({ token })).data;
    const photoUrls = Object.fromEntries(Object.entries(r.photos).map(([k, p]) => [k, { ...p, url: reachable(p.url) }]));
    const data = buildPatrikaData({ wedding: r.wedding, functions: r.functions, slots: templateMeta(r.templateId).slots, photoUrls });
    return { kind: 'ready', templateId: r.templateId, data, song: r.song ? { ...r.song, url: reachable(r.song.url) } : null };
  } catch (e) {
    return { kind: 'error', gone: /not-found|preview_gone/.test(String((e as { code?: string }).code ?? e)) };
  }
}

/**
 * A draft Patrika opened from the preview QR on the Staff website (sceno://patrika/preview/<token>).
 * The token is short-lived and only opens the draft; nothing is published and no sign-in is needed.
 */
export default function PatrikaPreview() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { t } = useLang();
  const [state, setState] = useState<State>({ kind: 'loading' });

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!firebaseEnabled) return;
    let alive = true;
    openPreview(String(token)).then((next) => { if (alive) setState(next); });
    return () => { alive = false; };
  }, [token, attempt]);

  if (!firebaseEnabled) return <View style={styles.center}><Txt size={17} style={styles.msg}>{t('patrika.previewGone')}</Txt></View>;
  if (state.kind === 'ready') return <PatrikaView templateId={state.templateId} data={state.data} song={state.song} />;
  return (
    <View style={styles.center}>
      {state.kind === 'loading' ? (
        <>
          <ActivityIndicator color={colors.maroon} />
          <Txt style={styles.msg}>{t('patrika.previewLoading')}</Txt>
        </>
      ) : (
        <>
          <Txt size={17} style={styles.msg}>{t(state.gone ? 'patrika.previewGone' : 'patrika.previewFailed')}</Txt>
          {state.gone ? null : <Button label={t('patrika.tryAgain')} onPress={() => { setState({ kind: 'loading' }); setAttempt((n) => n + 1); }} />}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32, backgroundColor: colors.ivory },
  msg: { textAlign: 'center' },
});
