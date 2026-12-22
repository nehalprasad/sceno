// Web entry. Skia binds to CanvasKit (WebAssembly) when it is first imported, and the Patrika templates
// draw with Skia, so CanvasKit must be loaded before any screen code runs. The .wasm file is copied into
// public/ by `npm install` (the postinstall script) and served from the site root.
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

LoadSkiaWeb({ locateFile: (file) => `/${file}` })
  .catch((e) => console.warn('Skia did not load; the Patrika will not draw.', e))
  // Metro runs a module only when it is first required, so this keeps every screen waiting for CanvasKit.
  .then(() => require('expo-router/entry'));
