# 01 · Patrika model, Staff role and rules

**Goal:** a Wedding can hold one draft Patrika and one published Patrika. Only Staff can write them, and every Guest of that Wedding can read the published one.

**Build**
- Add these terms to `GLOSSARY.md`:
  - **Patrika:** the Wedding's animated invitation.
  - **Template:** one Patrika design, with its own photo slots.
  - **Staff:** Sceno's team, who set up Weddings.
- Add the Staff identity: a custom claim `staff: true`, set by `scripts/make-staff.mjs <email>`. If concierge ticket 02 has already landed, reuse its claim.
- The Patrika document lives under the Wedding and stores:
  - `templateId`
  - `song` (storage path, `startSec`)
  - `photos` (a map of slot id to storage path and crop)
  - `status` (`draft` or `published`)
  - `publishedAt`, `version`
- Couple names, Functions, dates and venues are **read from the Wedding**, never copied into the Patrika.
- Write rules for Firestore and Storage:
  - Staff read and write.
  - Members of the Wedding read the published Patrika.
  - A draft is readable by Staff only, plus a preview token (see 03).

**Done when:**
- The backend tests cover four cases, all passing against the emulators:
  - Staff writes.
  - A Representative or Guest write is rejected.
  - A Guest reads the published Patrika.
  - A Guest reading the draft is rejected.
- `tsc` passes in the app and in `functions/`.
