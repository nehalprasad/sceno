# Patrika tickets

A **Patrika** is a Wedding's animated invitation. It's a native, scroll-driven page in the app with the couple's song, photos and Functions. It plays once after a Guest joins, then settles on Home. A top-corner button replays it.

**Flow:** Staff (Sceno's own team) fill in a one-time web form in `admin/` with the Wedding, its Functions and venues, the Representatives, and a template, song and photos. They preview it on a phone and publish it, then share the Card code. A Guest opens the link (if the app isn't installed, a download page carries the code through), joins with the code already filled in, watches the Patrika, then lands on Home.

Run **one ticket per session**, in order. Every ticket with UI uses the `impeccable` skill, and templates are original designs. Use the v2 vocabulary in `GLOSSARY.md`. The paused concierge tickets don't block this set, but ticket 01 adds the minimum Staff role this set needs.

| # | Ticket | Depends on |
|---|---|---|
| 01 | [Patrika model, Staff role and rules](01-model.md) | none |
| 02 | [Template engine and first template (Floral)](02-engine-floral.md) | 01 |
| 03 | [Staff Patrika form in admin](03-staff-form.md) | 01, 02 |
| 04 | [Play after join, Skip, Mute and the replay button](04-play-and-replay.md) | 02 |
| 05 | [Link page and carrying the code through install](05-link-page.md) | 01 |
| 06 | [Second template (Royal)](06-royal.md) | 02 |

**Out of v1:** RSVP, a music library, and Representatives editing the Patrika.
