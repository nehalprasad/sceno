# 03 · Staff Patrika form in admin

**Goal:** Ashwin (Staff) sets up a whole Wedding and its Patrika in one sitting.

**Build** (in `admin/`, a Vite app, with Staff sign-in)
- Wedding steps:
  - couple names
  - Functions, with dates, times and venue (a Maps pin)
  - Representatives, by phone number
- Patrika steps:
  1. Pick a Template from the registry list, with a static preview image per Template.
  2. Upload the song and set its start point by playing it back.
  3. Fill each of the Template's photo slots, cropping each one to the slot's aspect ratio.
- **Preview on phone:** a QR code opens the draft in the app using a short-lived preview token, without publishing.
- **Publish:** sets `status: published` and bumps `version`, then shows the Card code, the link and the QR code to share.

**Done when:**
- A Wedding created end to end in the emulators can be previewed on a phone, then published.
- The tests cover the form's model.
- `tsc` passes.
