# 07 · Wedding mail address on our domain

**Goal:** every wedding has a working `<slug>@<domain>` address that reaches us, with no mailbox per wedding.

**Context:** ticket 02 saves `contactEmail` on each wedding. Mail is set up in the DNS provider's dashboard, which only the user can do.

**Build**
- Use the `mattpocock-skills:wizard` skill to walk the user through a **catch-all** route for the domain in its email-routing settings (e.g. Cloudflare Email Routing). Every `*@<domain>` forwards to our inbox, so new weddings need no per-wedding setup.
- In the staff console, show `contactEmail` on the wedding page with a copy button.
- Outgoing mail (invites, album ready), if any, sends *from* that address through the existing mail setup. List what's needed (a sending provider and its SPF/DKIM records) as a follow-up, and don't build it in this ticket.

**Done when:** a test mail to a new wedding's address arrives in our inbox, and the address shows on the console's wedding page.
