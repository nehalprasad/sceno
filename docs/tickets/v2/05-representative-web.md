# 05 · Representative website (working)

**Goal:** a real website where a Representative signs in, creates a Wedding and gets its Gate passes, QR code and table card. It's connected to the Sceno Firebase backend and served by Firebase Hosting.

**Model:** the look and flow of the clean demo at https://claude.ai/artifact/3Zuay8HJpxrQcv3Spt3Xj2 (read it with the Artifact tool). The source is `prototype/web-onboarding/index.html` on branch `v2-web-prototype`.

**Confirmed:** Representatives onboard Weddings on the web. Ticket 04 added the `representative` claim, the Representative-only `createCelebration`, `scripts/create-wedding.mjs` and `issueGatePasses`. **Not decided:**
- 03, where photos live;
- 06, roles;
- 09, the final onboarding flow.

So the Google "Connect the Wedding account" step is a disabled "Coming soon" card behind one component, ready for 03.

**Build**
- **A new web app in `admin/`:**
  - Vite + TypeScript with the Firebase web SDK;
  - the maroon and ivory look, using `GLOSSARY.md` terms;
  - its own Firebase Hosting target `admin` (`firebase.json`), so `web/` (the Guest invite page) is untouched.
- **Sign in:** email and password through Firebase Auth. Only accounts with the `representative` claim get in; everyone else sees "Representatives only".
- **Weddings list:** the Weddings this Representative created, with the Couple, dates, city and status.
- **New Wedding:**
  - the Couple's names, dates and city;
  - the functions (Haldi, Mehendi, Sangeet, Wedding, Reception), each with a time and a venue;
  - the admins' phone numbers.
  - Saving calls the same backend path as `create-wedding.mjs`. Share the logic; don't copy it.
- **Wedding page:**
  - the real Gate pass codes from `issueGatePasses`, shown TestFlight-style, with "Issue more";
  - a real QR code of the join link with the Pass code filled in;
  - a printable table card (print CSS);
  - the admins and whether each has joined, from the members data.
- Use the `impeccable` skill for the UI, in **Operate** mode.

**Done when:**
- `npm --prefix admin run dev` runs against the emulators.
- A Representative (made with `make-representative.mjs`) can sign in, create a Wedding and see real Pass codes, and the new Wedding shows up in Firestore.
- A non-Representative is refused.
- `tsc` passes, and `firebase deploy --only hosting:admin` is documented but **not** run.
- No screenshots unless the user asks.
