# 01 · Glossary and weddings-only

**Goal:** the repo speaks the v2 vocabulary, and the app serves only weddings.

**Confirmed:** Sceno is a premium, weddings-only app. The terms are Wedding, Couple, Representative, Wedding account, Gate pass, Pass code, Guest and Bio.

**Build**
1. Run `mattpocock-skills:domain-modeling` to write `GLOSSARY.md` at the repo root. Each of the eight terms gets its meaning, plus the old names it replaces: celebration and event → Wedding; part → function (Haldi, Mehendi and so on); invite or join code → Pass code; profile → Bio. "Wedding account" is never shortened to "account".
2. Make the app weddings-only:
   - remove the non-wedding kinds (birthday, party, corporate, trip, other) from `createCelebration` and the create screen;
   - make wedding copy the default everywhere (welcome, store text in `app.json`, invite messages).
3. User-facing English and Hindi copy uses the glossary terms. Code identifiers (`celebration`, `subEvent`) stay as they are; renaming them waits for spec v2.

**Done when:**
- `GLOSSARY.md` is committed.
- A search for birthday, party, corporate and trip finds no user-facing copy or kind left.
- `npx tsc --noEmit -p .` passes and `npm --prefix functions run build` succeeds.
