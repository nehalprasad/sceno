# 11 · Remove admin from the app

**Decided by the user (2026-11-25):** the Couple has no admin in the app; they are Guests like everyone else. Do this after 09 and 10, so nothing is lost.

**Build**
- Delete `src/app/admin/` (dashboard, part editor, invite, moderate, deleted, guests) and every route or link to it.
- Remove the Admin pill from the Home header. Remove admin-only branches in the app: photo screen Hide/Delete, `isAdmin` checks, and admin copy in `src/i18n`.
- Admin phone and OTP sign-in in the app: keep the code path only if Representatives still need it. Otherwise remove "Sign in" from Welcome and leave only the Gate pass. Ask the user before removing it.
- **Backend:**
  - Members can only be `guest`. Stop creating `admin` and `coadmin` members, and drop pending-admin claiming.
  - Keep Representative-only writes. Update `firestore.rules` and the tests to match.
  - The website's "Admins" field becomes **Couple's phone numbers** (contact only), or goes. Ask the user.

**Done when:**
- A grep finds no admin screens or routes in `src/app`.
- The rules tests show a member can't moderate and a Representative can.
- `tsc` passes in all three projects.
- No screenshots.

**Settled with the user (2026-12-22):**
- **Sign in** stays on Welcome, for people coming back on a new phone and for saving photos.
- The website's "Admins" field is now **Couple's phone numbers**, for contact only.
- Members can be `guest` or `family`. The Representative marks Family in the Guests tab, so private Functions still work.
