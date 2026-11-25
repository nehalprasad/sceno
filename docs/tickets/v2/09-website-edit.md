# 09 · Edit a Wedding on the website

**Decided by the user (2026-11-25):** Sceno support (Representatives) manage everything on the website. The Couple edits nothing in the app.

**Goal:** a Representative can change everything about a Wedding they set up.

**Build**
- On the Wedding page in `admin/`, add **Edit**, which opens the New Wedding form already filled in:
  - Couple's names, Wedding dates (range calendar) and city;
  - functions, with each one's date, time and venue;
  - admins.
  - **Save** updates the Wedding.
- **Backend:**
  - An `updateWedding` callable, for Representatives on Weddings they created (`createdBy`). It shares validation with `shared/wedding.mjs` (`weddingRequest`).
  - It updates the celebration and its functions (`subEvents`): add new ticked functions, update changed ones, and remove unticked ones **only if they have no photos**. If they do, refuse with a clear message.
  - Gate passes and photos are kept.
- **Guards:**
  - A function outside the new Wedding dates is refused, with the function named.
  - Changing dates when functions already have times asks first.
- `invitePreviews` stay in sync (the existing `onCelebrationWritten` trigger).

**Done when:**
- Backend tests (emulators) cover the edits: dates, a function's time, adding a function, removing an empty one, being refused for one with photos, and a non-owner Representative being refused.
- The website's Edit works, checked by script or page text.
- `tsc` passes in `admin/`, `functions/` and the app.
- No screenshots.
