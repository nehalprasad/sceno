/**
 * Web: React Native Web's Alert.alert does nothing, so every confirm in the app would silently fail.
 * This replaces it with an in-app dialog that keeps the same API (title, message, buttons with
 * cancel / destructive styles), so screens call Alert.alert as they do on phones. Render once in the root layout.
 */
import { useSyncExternalStore } from 'react';
import { Alert, AlertButton, Modal, Pressable, StyleSheet, View } from 'react-native';
import { Button, Txt } from '@/components/ui';
import { useLang } from '@/i18n';
import { colors } from '@/theme';

type Req = { title: string; message?: string; buttons?: readonly AlertButton[] };
let queue: Req[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

(Alert as { alert: typeof Alert.alert }).alert = (title, message, buttons) => {
  queue = [...queue, { title: title ?? '', message: message ?? undefined, buttons: buttons ?? undefined }];
  emit();
};

export function AlertHost() {
  const { t } = useLang();
  const cur = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => queue[0]);
  if (!cur) return null;
  const buttons: readonly AlertButton[] = cur.buttons?.length ? cur.buttons : [{ text: t('common.ok') }];
  const cancel = buttons.find((b) => b.style === 'cancel');
  // Cancel goes last, like a sheet: the action people came for sits on top.
  const ordered = [...buttons.filter((b) => b !== cancel), ...(cancel ? [cancel] : [])];
  const done = (b?: AlertButton) => { queue = queue.slice(1); emit(); b?.onPress?.(); };
  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => done(cancel)}>
      <View style={styles.wrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => { if (cancel || buttons.length === 1) done(cancel ?? buttons[0]); }} accessibilityLabel={t('common.cancel')} />
        <View style={styles.card} accessibilityRole="alert">
          <Txt font="display" size={24} color={colors.maroon} accessibilityRole="header">{cur.title}</Txt>
          {cur.message ? <Txt size={15} color={colors.muted}>{cur.message}</Txt> : null}
          <View style={{ gap: 10, marginTop: 6 }}>
            {ordered.map((b, i) => (
              <Button key={`${b.text}-${i}`} label={b.text ?? t('common.ok')} height={48}
                variant={b.style === 'cancel' ? 'quiet' : b.style === 'destructive' ? 'primary' : 'ink'} onPress={() => done(b)} />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: 'rgba(42,26,20,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 420, backgroundColor: colors.ivory, borderRadius: 24, padding: 24, gap: 10 },
});
