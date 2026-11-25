# 02 · Gate pass: anonymous sign-in with a Pass code

**Goal:** a Guest enters a Wedding with a Pass code and no phone or OTP, then can upload straight away.

**Confirmed:** Firebase anonymous sign-in plus a Gate pass, like a TestFlight redeem code, with any Guest able to upload. **Not decided:**
- decision 05: one pass per Guest or per family, who issues them, expiry and revoking;
- decision 04: how the app finds the Wedding;
- decision 06: roles.

Build the redeem mechanism only, with issuance behind one function, so decision 05 only changes that function.

**Build**
- Add a `gatePasses/{passCode}` collection in which each pass points at one Wedding.
  - Only the functions write to it.
  - For now, `issueGatePasses(weddingId, count)` (admin or Representative only) creates passes; this is the seam decision 05 will change.
- Add a `redeemGatePass(passCode)` callable. Signed in anonymously, it checks the pass and adds the caller as a member with `role: guest` and `bio: null`, then returns the Wedding id.
- The join screen (`src/app/join/[code].tsx`):
  - the Pass code comes prefilled from the link (`?p=`), or is typed into an 8-character box, TestFlight-style;
  - **Enter** signs in anonymously, redeems, and lands the Guest on Home;
  - a bad code shows an inline message.
- Uploading works for anonymous members; check this against `firestore.rules` and `storage.rules`.
- Phone and OTP sign-in stays for admins.

**Done when:** `npm run test:backend` against the emulators covers a valid redeem, a bad code, a repeat redeem, and an anonymous Guest uploading. Verify by test and logs, not screenshots.
