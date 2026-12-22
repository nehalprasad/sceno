import { Platform, useWindowDimensions } from 'react-native';
import { WEB_COLUMN } from '@/theme';

/** The app's own width and height: the window on phones, the phone-width column on a wide browser. */
export function useAppSize() {
  const w = useWindowDimensions();
  return Platform.OS === 'web' ? { ...w, width: Math.min(w.width, WEB_COLUMN) } : w;
}
