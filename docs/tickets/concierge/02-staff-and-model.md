# 02 · Staff role and concierge wedding model

> **On hold:** see README. Rewrite from MVP Spec v2 before starting.

**Goal:** staff can create and own weddings on behalf of couples, all in the one Firebase project.

**Context:** today any signed-in user calls `createCelebration` (`functions/src/index.ts`) and becomes the admin. Roles live in `celebrations/{cid}/members/{uid}.role`, and access is enforced in `firestore.rules`.

**Build**
- A **staff** identity: a Firebase Auth custom claim `staff: true`, set by a script `scripts/make-staff.mjs <email>`. Staff sign in with email and password on our domain.
- A `createWeddingForCouple` callable (staff only) that takes:
  - the couple's names, dates, city and parts;
  - the admins (phone numbers);
  - and returns the celebration id, its join code and its redeem code.
- Each wedding is saved with:
  - a readable **slug** (`ishan-weds-pinki`), using the existing `claimJoinCode`;
  - `concierge: true`;
  - the admins as **pending admins**. When someone signs in with one of those phone numbers they become an admin; there's no admin sign-up.
- Turn off self-serve creation: in the app, "Create an event" becomes "Contact us". In `createCelebration`, reject callers who aren't staff.
- Rules: staff can read and write every celebration. Everything else stays the same.

**Done when:**
- The backend tests (`npm run test:backend`) cover staff create, a non-staff create being rejected, and a pending admin being claimed on sign-in.
- All of those tests pass against the emulators.
- `tsc` passes in the app and in `functions/`.
