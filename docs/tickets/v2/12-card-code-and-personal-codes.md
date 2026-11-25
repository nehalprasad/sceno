# 12 · Card code plus one-time personal codes

**Decided by the user (2026-11-25),** ahead of Alankar's decision 05. Keep it behind the issuance seam in `functions/src/gatePass.ts`.

**Goal:** each Wedding has one reusable **card code** for the table card, QR and WhatsApp invite, plus **personal codes** that work **once** each.

**Build**
- **Data:** each pass gets a `kind`: `card` or `personal`.
  - A new Wedding gets exactly **one card pass**. "Issue more" creates personal passes.
  - Existing Weddings: the oldest pass becomes the card pass and the rest become personal. Do this in a one-off migration function or script, and make it safe to run twice.
- **Redeem** (`redeemGatePass`):
  - a card pass works any number of times;
  - a personal pass works once: a second, **different** Guest gets the message "This Pass code has already been used";
  - the same Guest redeeming again still just opens the Wedding.
  - Save who used a personal pass (`usedBy` and `usedAt`).
- **Website (`admin/`)**, Wedding page:
  - **Table card:** always the card code, with its QR, a "Joined: N" count and a **Change card code** button. Changing asks for confirmation, then turns the old card code and QR off.
  - **Personal codes:** a list with **Unused** or **Used**, showing the Guest's name when they have a Bio, a copy button and a share link for each, and **Issue more**.
- **App:** a new message for an already-used personal code, in English and Hindi.
- **Scripts:** `create-wedding.mjs` prints the card code. `seed.mjs` gives the demo Wedding a card code plus a few personal ones.

**Done when:**
- Backend tests (emulators) show:
  - a card code redeemed by several Guests;
  - a personal code used once, then refused for a second Guest;
  - the same Guest redeeming again;
  - Change card code turning the old one off;
  - the migration being safe to re-run.
- `tsc` passes in `admin/`, `functions/` and the app.
- The website is checked by page text or script. No screenshots.
