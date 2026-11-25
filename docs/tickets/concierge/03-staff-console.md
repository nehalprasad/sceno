# 03 · Staff web console: create wedding and QR

> **On hold:** see README. Rewrite from MVP Spec v2 before starting.

**Goal:** a private web page where staff set up a wedding in one sitting and print its QR.

**Context:** `web/` holds the hosted page (`firebase.json` hosting). Use the `impeccable` skill: the mode is **Operate**, a precise and calm tool following the incumbent maroon and ivory language from `DESIGN.md`.

**Build**
- Staff sign in (email and password, `staff` claim from ticket 02). Anyone else sees "Staff only".
- **New wedding** form:
  - the couple's names (which preview the slug and mail address live);
  - date or dates and city;
  - the parts, ticked from Haldi, Mehendi, Sangeet, Wedding and Reception, each with a time and a venue (Google place search, as in the app);
  - the admins' phone numbers.
  - Submitting calls `createWeddingForCouple`.
- **Wedding page** after creating:
  - a large QR of `https://sceno.app/<slug>` with Download PNG, Print table card (A6) and Copy link;
  - the redeem code shown TestFlight-style: large, monospace, in groups of 4;
  - the admins and whether they've joined.
- **List** of all weddings: search by name, plus each wedding's status (not started, live, album published).

**Done when:**
- The console runs in the browser against the emulators.
- A staff user can create a wedding and print its QR.
- Scanning that QR on the simulator opens the wedding's join page.
- Screenshots of the form, wedding page and list are shared with the user.
