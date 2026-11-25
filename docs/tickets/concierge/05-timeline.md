# 05 · Single-page timeline

> **On hold:** see README. Rewrite from MVP Spec v2 before starting.

**Goal:** the guest's home is one scrolling timeline of the whole wedding.

**Context:**
- Home (`src/app/(tabs)/home.tsx`) shows one carousel per part.
- The Album tab and *The Wedding Story* (spec feature 7) already sort photos in time order.
- Use the `impeccable` skill. Its mode is **Experience**: the photos lead, and the interface stays out of the way.

**Build**
- One vertical feed, in time order. Each part opens with a **sticky header** showing its name, its time and its theme colour, and the day headers ("Day 1 · Tue 2 Dec") sit above those.
- The live part is pinned at the top with its countdown. Upcoming parts show as compact cards ("Tomorrow, 4:00 PM · Venue") until they have photos.
- An **Upload** button floats on the timeline and drops photos into the right part by their capture time, using the existing upload queue.
- Collapse the tabs to what the concierge flow needs: Timeline and Profile, plus Admin for admins. Remove the screens that no longer have a role.

**Done when:** on the simulator, the seeded wedding reads top to bottom as one story, the headers stay pinned while scrolling, uploads appear in the right part, and both English and Hindi are checked. Screenshots are shared with the user.
