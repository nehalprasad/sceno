# 07 · One Pass code per Wedding

> **NOT DOING (2026-11-25):** the user stopped this. Pass codes stay as they are until Alankar's decision 05.

**Goal:** every Guest of a Wedding uses the same Pass code: one code, one QR, on every table card and invite.

**Decided by the user (2026-11-25),** ahead of Alankar's decision 05. Keep it behind the existing issuance seam (`issueGatePasses` in `functions/src/gatePass.ts`) so decision 05 can change it back.

**Build**
- **Backend:**
  - Each Wedding has exactly **one active Pass code**, unlimited uses. Creating a Wedding (`shared/wedding.mjs` → `createCelebration`, plus `issueGatePasses`) makes it.
  - A new **`changePassCode(weddingId)`** callable (admin or Representative only) creates a new code and turns the old one off; redeeming an old code fails with the usual "bad code" message.
  - `redeemGatePass` is unchanged for Guests; anyone with the code can redeem it any number of times. Keep the redemptions count.
- **Representative website (`admin/`):**
  - The Wedding page shows **one big Pass code** (TestFlight-style) next to the QR, with **Copy** and **Change code**. Change code asks for confirmation first, warning that the old code and QR stop working.
  - The table card uses that code.
  - Remove the "Pass codes to issue now" field from New Wedding, and the code list and "Issue more" from the Wedding page.
- **Scripts:** `create-wedding.mjs` prints the one code. `seed.mjs` gives the demo Wedding (Aarav & Meera) one code.
- **App:** nothing changes for Guests. Admins' share or invite text uses the Wedding's one code if it shows one.

**Done when:**
- Backend tests against the emulators show:
  - one code per new Wedding;
  - the same code redeemed by several Guests;
  - Change code turning the old code off;
  - a non-admin being refused.
- `tsc` passes in the app, `admin/` and `functions/`.
- The website shows one code, checked by page text or a script, not screenshots.
