# 06 · Two pages: Home and Profile

**Goal:** the Guest app is two pages. **Home** is the whole Wedding (each function's plan together with its photos), and **Profile** opens from a corner button. There are no tabs and no event switching.

**Context:**
- Today there are five tabs in `src/app/(tabs)/`: home, itinerary, album, upload and profile.
- Home has a "Switch event" link to `my-events`.
- Sceno v2 is one Wedding per Guest (`GLOSSARY.md`).
- Use the `impeccable` skill, in **Experience** mode: the photos lead.

**Build**
- **Remove the tab bar.** The app has two routes, Home and Profile.
- **Home header** (keep today's fixed header):
  - the date row with the language and share buttons and the Admin pill (admins only);
  - the Couple's names;
  - a **Profile** avatar button in the top-right corner, opening Profile.
  - Remove "Switch event" and every link to `my-events`.
- **Home body:** one scrolling list of functions in time order (Haldi, Mehendi, ...). Each function is a section that combines the itinerary and the album:
  - **Plan:** the function's name, time and countdown (as Itinerary does today), the venue with **Directions**, the dress code, the note, and **Add to calendar** (keeping "In your calendar ✓");
  - **Photos:** that function's photos as a grid under the plan, tapping through to the photo screen, with an empty state before it starts;
  - the live function is highlighted at the top.
- **Upload:** a floating button on Home that opens the existing upload flow, with photos filed into functions by capture time as today.
- **Profile:** unchanged content, reached only from the corner button, with a back button.
- **Delete** the screens and routes that no longer have a role: the itinerary, album and upload tabs as tabs, and `my-events`. Keep the upload screen as a pushed page if the floating button needs it.
- **Name placeholder fix** (`src/components/SignInForm.tsx`): "As your family knows you" is cut off. Shorten the placeholder to a short example such as "Priya Sharma", and keep the hint as small text under the label (as `src/app/join/[code].tsx` did for the Pass code).

**Done when:**
- The app opens on Home with no tab bar.
- Every function shows its plan and its photos together.
- Profile opens from the corner and comes back.
- No "Switch event" or `my-events` route remains (grep).
- The name placeholder fits.
- English and Hindi copy is done, and `tsc` passes.
- No screenshots unless the user asks.
