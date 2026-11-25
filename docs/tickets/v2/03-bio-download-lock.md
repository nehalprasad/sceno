# 03 · Downloads locked until Bio

**Goal:** any Guest can upload, but downloading needs a completed Bio.

**Confirmed:** downloads only after the Guest fills in their Bio. **Not decided:** what the Bio holds and what "download" covers (decision 07), and where photos live (decision 03). So the Bio is **name only** for now, behind one form and one `completeBio` function that decision 07 will extend.

**Build**
- A `bio` field on the member: `null` until the Guest completes it. A `completeBio` callable writes it; the client never writes it directly.
- Every download action (`DownloadSheet`, `downloadAll`, `zipPart`, the photo screen's Save and Share) checks the Bio first. If there isn't one, it opens a short **Bio** sheet; after saving, the download continues.
- Enforce it on the server for the current storage (`storage.rules`): originals are readable only by admins and members with a Bio. Keep the check in one helper, because decision 03 may move photos to Drive.
- English and Hindi copy uses "Bio", per `GLOSSARY.md`.

**Done when:** a rules or backend test shows a Guest without a Bio can't read an original, while a Guest with a Bio and an admin can, and `tsc` passes. No screenshots.

**Left for decision 03 (found while building):** the app stores and shares `getDownloadURL` token URLs (`url`, `thumbUrl`, `mediumUrl`), and token URLs skip `storage.rules`. So the rule locks SDK reads only; a Guest without a Bio who reads a photo doc can still fetch its token URL. Closing that means serving originals through the SDK, a signed-URL callable, or Drive, which is decision 03's call. Uploaders can always read their own originals, so uploading still works.
