# 06 · Download gate: admins and completed profiles

> **On hold:** see README. Rewrite from MVP Spec v2 before starting.

**Goal:** only admins and guests who completed their profile can download; everyone else can still view and upload.

**Context:**
- The downloads are `src/components/DownloadSheet.tsx`, `src/lib/downloadAll.ts`, `zipPart.ts` and the photo screen's Save and Share.
- The storage rules are `storage.rules`.
- After ticket 04, guests are anonymous Firebase users.

**Build**
- **The gate is enforced on the server**: the full-quality originals can be read only by admins and members with `profileComplete: true`. Everyone else gets the display-size versions only (`functions/src/thumbs.ts`).
- **Complete profile** sheet, opened by any download action (impeccable, mode **Operate**):
  - The guest enters their name and phone, then the OTP (or the existing WhatsApp login).
  - The anonymous account is *linked* (`linkWithCredential`), so the uid and the uploads stay theirs.
  - Then set `profileComplete: true` (a callable, not the client).
- The download actions stay visible but locked, with one line saying why.

**Done when:**
- A rules test proves an anonymous guest can't read an original but a completed guest and an admin can.
- On the simulator, completing the profile unlocks downloads and the guest's earlier uploads are still theirs.
