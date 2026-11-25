# 08 · Gate pass by scan or QR image, like UPI apps

**Goal:** a Guest can join by **scanning** the Gate pass QR, by **uploading a photo or screenshot** of it (as UPI apps do), or by typing the Pass code.

**Context:**
- The QR on the table card and invite is `joinLink()` in `shared/wedding.mjs`: `https://sceno.app/join/<joinCode>?p=<passCode>`.
- `src/app/scan.tsx` (an expo-camera scanner) exists but nothing links to it. Its `inviteCode()` (`src/lib/invite.ts`) drops `?p=`.
- The Pass code entry is `src/app/join/[code].tsx`, reached from Welcome → "I have a Gate pass".

**Build**
- **One parser:** `parseGatePass(text)` in `src/lib/gatePass.ts` returns `{ joinCode?, passCode? }`. It accepts the https link, the `sceno://` link, a WhatsApp message containing the link, or a bare 8-character code. Cover it with unit tests (`tdd`).
- **Pass code screen**, under the code box, two buttons:
  - **Scan QR:** opens the camera scanner, which on success redeems straight away.
  - **Upload QR image:** opens the photo library (`expo-image-picker`) and reads the QR with `scanFromURLAsync` from `expo-camera`, with no new library.
  - Typing the code stays.
- **Welcome:** "I have a Gate pass" offers the same three ways.
- **Result:** a QR that holds a Pass code fills it in and redeems (anonymous sign-in, as in ticket 02). A QR with only a Wedding opens that Wedding's code entry.
- **Messages:** if no QR is found in an image, say "No Sceno QR in this photo". A non-Sceno QR gets a calm inline message. Camera permission denied: say so and keep Upload and typing.
- **Copy** in English and Hindi, using `GLOSSARY.md` terms.

**Done when:**
- The parser tests pass and `tsc` passes.
- On the simulator, uploading an image of a real table card QR from the Representative website joins the Wedding. Verify by logs or text, not screenshots.
