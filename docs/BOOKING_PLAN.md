# Plan: real bookings without being a travel agency

Status: **Parts 1 and 2 built** (Dec 2026). Part 2: the `own` mode, "Mark as booked", "Add a booking", the
Booked/Pending badge, price paid in budgets, today's bookings on Live Trip. Differences from §4: per-type detail fields
became one free-text "Details" line; adding a booking by hand does not add an itinerary stop; there is no "Mark as
cancelled" (Remove, with Undo, covers it).

Part 1: `data/bookingPartners.ts` (Booking.com, Agoda, MakeMyTrip, ixigo, IRCTC, redBus, BookMyShow, District; every
prefilled link format tried by hand on the real site; Agoda, IRCTC and District take no search in the address, so they
open their own page and the sheet lists what to type), `features/bookings/handoff.ts`, `BookElsewhere.tsx`. Plain links
for now; affiliate ids go in `VITE_PARTNER_LINKS` once the programmes approve the app. Not done: an entry point in the
itinerary's activity details (saved activities on the Bookings page have one).

**Affiliate status (to do by the owner):** join an Indian network (Cuelinks or EarnKaro: MakeMyTrip, redBus,
BookMyShow, possibly IRCTC) and Agoda / Booking.com directly; no programme was found for District or ixigo. Then set
`VITE_PARTNER_LINKS`, e.g. `{"booking":"{url}&aid=123","redbus":"https://linksredirect.com/?cid=1&url={encodedUrl}"}`
(the network's own redirect format replaces the example), in the Vercel scopes and `.env.development.local`.

Today nothing in the app books anything. Searches show sample data (fictional hotels, Mumbai ⇄ Goa flights, a sample
train and bus timetable) and "Save to trip" stores a note marked "Saved to trip — not booked". This plan makes booking
real **without** the app selling tickets or taking payments:

1. **Book on the provider's site.** Every result, and every saved item, gets a "Book on …" button that opens a real
   booking site with the route, dates and travellers filled in where that site allows it. The traveller books and pays there.
2. **Record the booking.** Back in the app, the traveller marks the item as booked and adds their PNR or confirmation
   number, or adds a booking they made anywhere else. The trip then knows what is really booked.

Selling tickets inside the app (supplier contracts, IRCTC agency, payments, refunds, GST) is "level 3" and stays out of
scope; see §7.

## 1. Principles

- **Never pretend.** A booking is "Booked" only when the traveller says so and gives the details. The app never shows a
  booking as confirmed on its own. Demo results stay labelled.
- **The traveller leaves the app knowingly.** Each hand-off says where they are going ("You'll book and pay on
  redBus") and, if we earn a commission, says that too.
- **Nothing private goes in a link.** A booking link carries only what a search needs: places, dates, number of
  travellers. Never names, email or trip ids.
- **Works offline once booked.** Confirmation numbers live on the device with the trip (they already sync and are never
  published), so they are there at the airport with no signal.

## 2. Partners (owner's decision, needs sign-ups)

Each partner is one entry in a table, so adding or dropping one is data, not code. These are **candidates to check**,
not choices; their link formats and affiliate terms must be confirmed when signing up:

| Kind | Candidates | Prefill |
|---|---|---|
| Hotels | Booking.com affiliate, Agoda partners, MakeMyTrip affiliate | city/area, check-in, check-out, guests (usual for hotel sites) |
| Flights | a flight search site (e.g. Skyscanner, ixigo, MakeMyTrip), or the airline's own site | from, to, date, travellers where supported |
| Trains | IRCTC (the only seller of Indian rail tickets; no public prefill) or an authorised agent app | usually none: we show the train number, stations and date to copy |
| Buses | redBus, AbhiBus | from, to, date where supported |
| Activities | the venue's own site, or a tour marketplace | none / the place name |

If a partner offers no documented link format, the button opens its home or search page and the sheet shows what to
type (with a Copy button). Affiliate ids are public values (`VITE_BOOKING_PARTNERS_*`, read only in `config/env.ts`).
With none set, plain links are used, which still work.

**Decisions for the owner:** which partners per kind; whether to join affiliate programmes; whether the sample search
results stay (recommended: keep them as "Sample prices" for planning and budgets, with "Book on …" as the real action).

## 3. Part 1: "Book on …"

**Data:** `src/data/bookingPartners.ts`: `{ id, name, kinds, home, link?(query) }`, where `link` builds the address
from a typed query (`HotelHandoff`, `FlightHandoff`, `TransitHandoff`, `ActivityHandoff`) and adds the affiliate
parameter. Pure, so every partner's link is unit-tested against its documented format.

**Logic:** `features/bookings/handoff.ts`: `handoffOptions(kind, query)` returns the partners for that kind, each with
a URL (prefilled or home) and "what to type" lines for when it isn't prefilled. Queries come from what the screen
already knows: the hotel search's URL state, the flight and train search parameters, a saved booking's details, an
itinerary stop's place.

**UI:** one `BookElsewhereSheet` (bottom sheet on phones, dialog on larger screens):

- Title "Book this on another site". Lists the partners with name and logo text. A note: "You'll book and pay on the
  site you pick. Come back and add your confirmation number." Plus "We may earn a commission" when an affiliate id is set.
- Opening a partner opens a new tab (`noopener`). The app remembers "opened on X for this item" on the device only,
  so it can ask once, the next time the trip is opened: "Did you book the Goa flight on ixigo? Add your PNR".
- Entry points: hotel card and hotel details ("Check prices and book"), each flight / train / bus result and the
  "No flights found" state ("Search real flights"), every saved booking card, and the stop details of an activity.

**Words:** "Book on redBus" / "Check prices on Booking.com". Never "Book now" on demo results: their prices are samples.

## 4. Part 2: recording real bookings

**Model:** `bookingModeSchema` gets a third value, **`own`**: a booking the traveller made elsewhere and reported.

- `own` may be `confirmed` (the traveller says so), `pending` (waitlisted train, hotel on request) or `cancelled`.
  `demo` still can never be confirmed. `live` stays reserved for a real in-app provider.
- New optional fields: `bookedWith` (partner name, or free text such as "Airline website"), `confirmationNumber`
  (already exists), `pricePaid` (`Money`, so the budget uses what was paid, not the sample price), and per type a few
  details: trains/buses `pnr`, coach/seat or berth, booking status text ("CNF", "WL 12"); flights `pnr`, flight number,
  terminal; hotels room type and check-in/check-out times.
- No Firestore rules change (trip sub-collections aren't field-checked), no seed change. The push reminder copy
  (`api/_lib/push/rules.ts`) already ignores only cancelled bookings, so check-in reminders will cover own bookings.
- Published pages already leave confirmation numbers and booking links out (`sanitizedTripSnapshotSchema`); add a
  test that `pnr`, `pricePaid` and `bookedWith` stay out too.

**Two ways in:**

1. **"Mark as booked"** on a saved item: a sheet asks "Booked with" (the partner it was opened on preselected),
   confirmation/PNR, price paid (optional), and the per-type details. Saving turns the same record into `mode: 'own'`,
   so its place in the itinerary, checklist and reminders is kept.
2. **"Add a booking"** on the Bookings page, for something booked before using the app or without a search: choose
   the kind, then a short form (title, when, from/to or hotel name and address, booked with, confirmation). Uses
   `Select`, `DateField`, `TimeField`. A flight or train adds a `transport` stop to the itinerary at that time,
   a hotel adds lodging, the same way saving does today.

**Display:**

- A **"Booked"** badge (success tone) with "Booked with ixigo · PNR ABC123", the number in a monospace, copyable
  block. "Added by you" under it so it's clear the app didn't confirm it.
- Waitlisted / pending: warning-tone badge with the traveller's own text ("WL 12").
- `DemoBadge` ("Saved to trip — not booked") stays exactly as it is for demo items.
- Live Trip: the next transport or hotel shows its PNR/confirmation on the "Happening now" card, offline.
- Actions on an own booking: Edit, Mark as cancelled (with Undo), Remove. Cancelling never touches the provider; the
  sheet says "Cancel it with the airline or site too".

**Checklist and progress:** "Flight booked", "Hotel booked", "Activities booked" tick on **own, confirmed** bookings;
a demo save keeps its current wording ("Saved to trip"). Planning progress counts own bookings as done.

## 5. Privacy and legal text

- `/privacy`: booking links send the chosen site the places, dates and number of travellers; confirmation numbers and
  prices you enter are stored with your trip, synced to your account and never published.
- `/terms`: bookings are made with the other site under its terms; the app is not a party to them and can't change
  or cancel them. Affiliate disclosure if commissions are used.
- `legal.test.tsx` gets checks for both.

## 6. Build order and checks

1. Model: `own` mode, new fields, schema tests (demo still can't be confirmed; own can), publish-snapshot test.
2. "Mark as booked" + "Add a booking" + the Booked badge, checklist and progress. **Useful on its own**, even before
   any partner is chosen.
3. Partner table, `handoff.ts` with link tests, `BookElsewhereSheet`, entry points, the "did you book it?" prompt.
4. Live Trip card shows the confirmation; reminders checked against own bookings.
5. Privacy/terms text, design-system entries (`*.docs.tsx` for the new sheet and badge), CLAUDE.md notes.
6. Typecheck, lint, tests; e2e: save a demo flight → open "Book on …" (new tab asserted, not followed) → mark booked
   with a PNR → checklist ticks → offline the PNR still shows. Browser check at 390 / 820 / 1440.

Steps 1–2 need no decisions; step 3 needs the partner list (§2).

## 7. Later, and what level 3 would take

- **Read confirmation emails:** forward or paste a booking email and fill the form from it (PNR, times, hotel).
  Parsing would run on the server with the AI proxy; still the traveller confirms before saving.
- **Selling inside the app (level 3):** contracts with flight/hotel/bus suppliers or wholesalers, IRCTC authorised-agent
  status for trains, a payment gateway, GST invoicing, refunds and support. The `BookingService` interface already has
  the `live` result for this; each supplier would be a server-side adapter behind it. A business decision first.
