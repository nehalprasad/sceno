# 10 · Photos and Guests on the website

**Goal:** support can moderate photos and manage Guests from the website, so the app needs no admin screens.

**Context:** the app has these today, to be removed in ticket 11:
- `src/app/admin/moderate.tsx`, which hides or deletes photos;
- `deleted.tsx`, which restores photos within 30 days;
- `guests.tsx`, which lists Guests and changes roles.

**Build**, in `admin/` on the Wedding page, as tabs or sections:
- **Photos:** a grid by function. Select photos, then **Hide** or **Delete**. Delete keeps them in **Deleted** for 30 days, with **Restore**. Use the existing backend rules and state fields; no new storage.
- **Deleted:** hidden and deleted photos, with days left, Restore and Delete forever (with confirmation).
- **Guests:** joined Guests with their name (Bio, if any), uploads and joined date, plus **Remove from Wedding**.
- **Hold uploads for approval:** the on/off setting, plus a "Waiting" list with Approve or Reject.
- Representatives get rule access to these for Weddings they created. Cover it with rules tests.

**Done when:**
- Rules and backend tests pass.
- Each action works against the emulators, checked by script or page text.
- `tsc` passes.
- No screenshots.
