# Sceno Representative website

Where a Representative signs in, creates a Wedding and gets its Gate passes, QR code and table card (ticket v2/05).
Vite + TypeScript + the Firebase web SDK. Creating a Wedding runs `shared/wedding.mjs`, the same code as `scripts/create-wedding.mjs`.

## Staff and the Patrika (ticket 03)

Staff (`node scripts/make-staff.mjs staff@sceno.test sceno-staff-1`) can sign in too. They set up a Wedding with the same form
(each Function can carry a Maps pin), then open **Patrika** on the Wedding page: pick a Template, upload the song and set its
start point, fill and crop each photo slot, preview the draft on a phone with a 30-minute QR (`createPatrikaPreview`, opened in the
app at `sceno://patrika/preview/<token>` through `openPatrikaPreview`), then publish and share the Card code.
A running Functions emulator must be restarted to pick up new functions.

## Run locally (emulators)

```bash
npm run emulators                                   # from the repo root, if not running
node scripts/make-representative.mjs rep@sceno.test sceno-rep-1
npm --prefix admin install
npm --prefix admin run dev                          # http://localhost:5175
```

With no `VITE_FIREBASE_API_KEY` set, the site talks to the emulators (project `demo-sceno`).
Anyone without the `representative` claim who signs in sees "Representatives only".

```bash
npm --prefix admin test        # rules shown on the site (vitest)
node --test shared/*.test.mjs   # Wedding form → createCelebration request
npm --prefix admin run typecheck
```

## Deploy (not done yet)

Copy `.env.example` to `.env.production` and fill in the web app config, then map the Hosting targets once
(`web` is the Guest join page in `web/`, `admin` is this site):

```bash
firebase target:apply hosting web <guest-site-id> --project <project>
firebase target:apply hosting admin <admin-site-id> --project <project>
firebase deploy --only functions:createCelebration,functions:listGatePasses --project <project>
firebase deploy --only hosting:admin --project <project>
```

Representatives sign in with email and password, so turn on the Email/Password provider in Firebase Auth,
then make each one with `GCLOUD_PROJECT=<project> node scripts/make-representative.mjs <email>` and set their password in the console.

## Wedding account (decision 03)

Settled 2026-12-20: each Wedding gets its own Google account on Sceno's Workspace domain and every photo is copied
into its Drive. The card (`src/weddingAccount.ts`) shows the address and how many photos are copied, and makes the
temporary password the Couple sign in with. Setup: docs/FIREBASE.md, "Wedding accounts".

## Photos and Guests (ticket v2/10)

Tabs on each Wedding's page, for Weddings the signed-in Representative set up (`isRep` in `firestore.rules`):

- **Photos:** by Function; select, then Hide or Delete.
- **Waiting:** turn **Hold uploads for approval** on or off, and Approve or Reject what is held.
- **Deleted:** hidden and deleted photos, with days left; Restore, or Delete forever. Delete forever asks for the
  Representative's password; the server only does it within 5 minutes of it being typed (`freshPassword` in `functions/src/reverify.ts`).
- **Guests:** who has joined, a **Family** tick for those who may see Functions kept for family only, and Remove from Wedding. A removed Guest can come back with a Pass code they still have.

Deploy the rules, indexes and functions together with the site: `firebase deploy --only firestore,functions,hosting:admin`.

## The Couple (ticket v2/11)

The app has no admins: the Couple are Guests and join with a Pass code. The form's **Couple's phone numbers** are only for contacting
them. They sit in `celebrations/{id}/private/contact`, which only the Wedding's Representative can read.

## Waiting on decisions

- **09, onboarding flow:** the steps follow the clean demo; the final flow may reorder them.
