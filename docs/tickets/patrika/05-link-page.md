# 05 · Link page and carrying the code through install

**Goal:** the shared link always ends with the Guest joined, with the code already filled in.

**Build**
- **App installed:** the link opens `join/[code]` (via `+native-intent.tsx` and universal/app links).
- **No app:** a small branded web page (`web/`, on Firebase Hosting) shows the couple's names and the date from `invitePreviews`, plus "Download Sceno" store buttons. It doesn't play the Patrika.
- **Carry the code:** copy it to the clipboard on tap and use the Android install referrer. On first launch the app offers "Join <couple>'s Wedding?" with the code filled in.

**Done when:**
- On iOS and Android, with the app installed and without it, the link leads to the Join screen with the code filled in.
- The page meets `impeccable`'s quality bar at phone width.
