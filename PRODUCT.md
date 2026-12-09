# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users
Guests and families at Indian weddings. They join a Wedding with a code, see the plan of Functions, and share photos. Many are older relatives. Sceno's own Staff set up each Wedding on the admin website.

## Product Purpose
One app per Wedding for its Guests: the Patrika (the animated invitation), the plan of Functions with venues and directions, and a shared photo album.

## Operating Context
- Guests open a link or scan a card, join with the Card code, watch the Patrika once, then land on Home.
- Staff build each Patrika in `admin/` from a Template, a song and photos.
- Expo / React Native app for iOS and Android; Firebase backend.

## Capabilities and Constraints
- App languages: English and Hindi. Fixed text follows the Guest's app language; names and venues stay as typed.
- Templates are original designs, never copies of other invitation sites.
- Vocabulary in `GLOSSARY.md` (Wedding, Function, Guest, Patrika, Template, Staff).

## Product Principles
- Readable by older relatives first.
- Smooth on budget Android phones.
- Works the same in Hindi as in English.

## Accessibility & Inclusion
- Older relatives: large, legible type and calm motion; respect Reduce Motion.
- Devanagari text must render well wherever fixed text appears.
- Budget Android devices must scroll without dropped frames.
