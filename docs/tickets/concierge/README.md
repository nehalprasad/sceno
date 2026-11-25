# Concierge flow tickets

> **ON HOLD (2026-11-25).** Superseded by Alankar's *Sceno Wedding v2* plan (weddings only; photos in each Wedding account's Google Drive; Gate pass and Bio vocabulary). Don't start any ticket until MVP Spec v2 and its decisions (03 to 09) are settled; then rewrite these tickets from that spec. Expected to survive mostly: 04 (anonymous join with a Gate pass) and the Bio part of 06. Ticket 07 was removed: a per-wedding Google account replaces the domain mail address.

Sceno moves from self-serve sign-up to a **concierge** model: a couple contacts us, staff set up the wedding, and guests join by redeeming a QR invite with no sign-up.

One Firebase project for every wedding. Run one ticket per session, in order: each builds on the one before it. Every ticket that touches UI uses the `impeccable` skill, which needs `PRODUCT.md` from ticket 01 first.

| # | Ticket | Depends on |
|---|---|---|
| 01 | [Product brief (PRODUCT.md)](01-product-brief.md) | none |
| 02 | [Staff role and concierge wedding model](02-staff-and-model.md) | none |
| 03 | [Staff web console: create wedding and QR](03-staff-console.md) | 01, 02 |
| 04 | [Redeem invite and anonymous sign-in](04-redeem-anonymous.md) | 02 |
| 05 | [Single-page timeline](05-timeline.md) | 01, 04 |
| 06 | [Download gate: admins and completed profiles](06-download-gate.md) | 04, 05 |

Before starting ticket 03, merge the `design-match` branch: it rewrites the same screens.
