import { useEffect } from 'react';
import { Redirect, Stack } from 'expo-router';
import { useSession } from '@/lib/session';
import { startUploadQueue } from '@/lib/uploadQueue';
import { colors } from '@/theme';

/** The Guest app: Home (the whole Wedding), with Profile and Upload pushed on top. No tab bar. */
export default function GuestLayout() {
  const { user, celebrationId } = useSession();
  useEffect(() => { if (user) startUploadQueue(); }, [user]); // resumes uploads saved before the app closed
  if (!user || !celebrationId) return <Redirect href="/welcome" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ivory } }} />;
}
