import { useCallback, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Sheet } from '@/components/kit';
import { Button, Txt } from '@/components/ui';
import { useLang } from '@/i18n';
import { bio } from '@/services';
import { colors, radius } from '@/theme';

/**
 * Downloads need a Bio (GLOSSARY.md). `withBio(go)` runs `go` at once if the Guest may download,
 * otherwise opens the Bio sheet and runs `go` after it is saved. Render `sheet` once per screen.
 * Decision 07 (what the Bio holds) changes only this form and completeBio.
 */
export function useBioGate(cid: string) {
  const { t } = useLang();
  const pending = useRef<(() => void) | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const withBio = useCallback(async (go: () => void) => {
    if (await bio.canDownload(cid).catch(() => false)) return go();
    pending.current = go; setErr(''); setOpen(true);
  }, [cid]);

  const save = async () => {
    if (!name.trim()) return setErr(t('bio.errName'));
    setBusy(true);
    try {
      await bio.complete(cid, name.trim());
      setOpen(false);
      const go = pending.current; pending.current = null; go?.();
    } catch { setErr(t('common.somethingWrong')); }
    setBusy(false);
  };
  const close = () => { pending.current = null; setOpen(false); };

  const sheet = (
    <Sheet visible={open} onClose={busy ? () => {} : close}>
      <View style={{ gap: 14 }}>
        <Txt font="display" size={28} color={colors.maroon} accessibilityRole="header">{t('bio.title')}</Txt>
        <Txt size={14} color={colors.muted}>{t('bio.sub')}</Txt>
        <View style={{ gap: 6 }}>
          <Txt font="bodySemi" size={14} nativeID="bioName">{t('bio.name')}</Txt>
          <TextInput accessibilityLabelledBy="bioName" value={name} onChangeText={setName} placeholder={t('bio.namePh')}
            placeholderTextColor={colors.muted} autoComplete="name" textContentType="name" returnKeyType="done" onSubmitEditing={save}
            style={[styles.input, err ? { borderColor: colors.danger } : null]} />
          {err ? <Txt size={13} color={colors.danger}>{err}</Txt> : null}
        </View>
        <Button label={t('bio.save')} icon="download" variant="ink" height={48} loading={busy} onPress={save} />
      </View>
    </Sheet>
  );
  return { withBio, sheet };
}

const styles = StyleSheet.create({
  input: { height: 52, borderRadius: radius.field, borderWidth: 1, borderColor: colors.field, backgroundColor: colors.paper, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
});
