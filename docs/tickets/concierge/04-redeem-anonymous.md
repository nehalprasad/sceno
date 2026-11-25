# 04 · Redeem invite and anonymous sign-in

> **On hold:** see README. Rewrite from MVP Spec v2 before starting.

**Goal:** a guest goes from scanning the QR to uploading their first photo with nothing to fill in.

**Context:**
- The join page is `src/app/join/[code].tsx`, and it currently asks the guest to sign in by phone.
- `joinCelebration` adds a member.
- Codes resolve through `joinCodes/{code}` and `invitePreviews`.
- Use the `impeccable` skill for the redeem screen. Its mode is **Experience**: the wedding is the hero.

**Build**
- The QR opens `sceno.app/<slug>?r=<redeem code>`, which deep-links into the app or the store.
- The **redeem screen** shows the couple, the date and the city, and a single **Join** button. The code is prefilled from the link. Without one, the guest types it into a TestFlight-style code box: 8 characters, uppercase, auto-advancing.
- Join → `signInAnonymously` → a `redeemInvite` callable checks the code and adds the guest as a member with `role: guest` and `profileComplete: false` → the guest lands on the timeline.
- The guest can **upload** straight away. The rules already let members create photos; confirm anonymous members pass.
- A wrong or expired code shows inline, calm, with a "Scan again" option.
- The phone and WhatsApp login stays only for admins and for profile completion (ticket 06).

**Done when:** on the simulator, the guest scans or opens the link, taps Join, sees the timeline and uploads a photo, with no OTP or name screen in between. The backend tests cover a valid redeem, a bad code, and redeeming the same code twice.
