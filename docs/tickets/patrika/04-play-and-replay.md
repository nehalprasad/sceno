# 04 · Play after join, Skip, Mute and the replay button

**Goal:** a Guest sees the Patrika once, right after joining, and can replay it any time.

**Build**
- After joining (`src/app/join/[code].tsx`), open the Patrika full screen if one is published and this Guest hasn't seen this `version`. Store the last seen version per Wedding on the device.
- Add **Skip** and **Mute** controls. At the end, or on Skip, transition smoothly into `(guest)/home`.
- Add a top-corner Patrika button on Home that replays it with the music.
- Republishing (a new `version`) plays it once more for every Guest.

**Done when:**
- Joining plays the Patrika once. Reopening the app goes straight to Home.
- The replay button works.
- With no Patrika published, a Guest goes straight to Home.
- Lint and `tsc` pass.
