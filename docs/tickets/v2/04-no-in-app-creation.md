# 04 · No Wedding creation in the app

**Goal:** only a Representative can create a Wedding; the app is for Guests and the Couple.

**Confirmed:** a Representative sets up each Wedding on a web tool, and the Couple does no setup. **Not decided:** the web onboarding flow (decision 09) and roles (decision 06). So, until the web tool exists, a Representative creates Weddings with a script.

**Build**
- **Welcome screen:** remove "Create an event". It now offers:
  - **I have a Gate pass**, which opens the Pass code entry from ticket 02;
  - **Contact us** (WhatsApp link plus email; both are config values), for couples who want Sceno;
  - **Sign in**, for admins, as today.
- **Delete** the in-app create flow (`src/app/admin/create.tsx` and the links to it).
- **Representative identity:**
  - a Firebase Auth custom claim `representative: true`;
  - `scripts/make-representative.mjs <email>` sets it.
- `createCelebration` rejects anyone who isn't a Representative.
- `scripts/create-wedding.mjs`: a Representative creates a Wedding from the command line, with the Couple's names, the date, the city, the functions, and the admins' phone numbers. It works against the emulator or a real project, and prints the Wedding id and its Gate pass codes (from `issueGatePasses`).
- The copy uses `GLOSSARY.md` terms, in English and Hindi.

**Done when:**
- Backend tests (against the emulators) show that a non-Representative create is rejected and a Representative create works.
- `create-wedding.mjs` creates a Wedding in the emulator and prints its Pass codes.
- No create-event route or copy remains in the app.
- `tsc` passes.
- No screenshots.
