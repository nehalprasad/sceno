# 02 · Template engine and first template (Floral)

**Goal:** the app renders a Patrika from data at 60fps, and the first Template (Floral, pastel) looks premium.

**Build**
- Add `react-native-reanimated`, `@shopify/react-native-skia` and `expo-audio` with `npx expo install`. They need a development build.
- **Engine:** `src/patrika/` holds a registry of Templates. Each Template declares:
  - its id and name
  - its photo slots (id, aspect ratio, label)
  - its sections
- The engine gives each Template:
  - the Wedding data
  - the photo URLs
  - a scroll-driven animation value
  - the audio controls
- Each Template must include these sections: Hero (couple names and date), Couple photos, the Functions in order (date, time, venue, with directions opening Maps), a countdown to the first Function, and a closing.
- Fixed text ("Save the date", "Join us") goes through the existing i18n and follows the Guest's app language. Names and venues stay as typed.
- **Floral:** an original design made with `impeccable`, using Skia petals and a soft glow. Photos reveal as you scroll.
- Add a dev-only route that renders the Patrika from fixture data, for building and review.

**Done when:**
- The fixture renders on iOS and Android with no dropped frames when scrolling (Perf Monitor).
- The song plays from `startSec`.
- Lint and `tsc` pass.
