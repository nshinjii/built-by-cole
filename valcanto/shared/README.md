# Shared rules

Both backends (Python and Rust) load `seed.json` and `ai.json` from this folder
and follow the rules below exactly, so the app behaves the same on either.
`tests/test_contract.py` checks them.

## Time
- "now" is the server's local time; "today" is its date.
- Dates are `YYYY-MM-DD`, date-times `YYYY-MM-DDTHH:MM`.
- Seed: booking start = today + `day`, at `time`. Client `created` = today - `created_days_ago`.
  Message/activity `at` = now - `minutes_ago`. Campaign `sent_at` and post `date` = today - `days_ago`.

## Plans
| id | name | price | clients | ai |
|---|---|---|---|---|
| free | Free | 0 | 50 | 25 |
| starter | Starter | 19 | 500 | 300 |
| pro | Pro | 49 | null | 2000 |
| business | Business | 99 | null | null |
`null` means unlimited. AI usage counts per calendar month (`YYYY-MM`).
- Adding a client at the limit: 403 `Your {Name} plan includes {n} clients. Upgrade to add more.`
- AI call at the limit: 403 `You've used all {n} AI drafts on the {Name} plan this month. Upgrade for more.`

## Enriched booking
`{id, client_id, client_name, staff_id, staff_name, service_id, service_name, start, duration, price, status}`.
Statuses: booked, done, no_show, cancelled. Two non-cancelled bookings for the same
staff member clash when `[start, start+duration)` overlap: 409 `{Staff first name} is already booked at that time.`

## Client summary
Client fields + `visits` (done bookings), `last_visit` (date of latest done booking or null),
`total_spend` (sum of done prices), `next_booking` (start of earliest booked booking dated today or later, or null).
Lists are sorted by name.

## Dashboard
- `revenue_week`: done prices with date in [today-6, today].
- `revenue_series`: 14 items `{date, amount}` for today-13 .. today.
- `bookings_today`: non-cancelled bookings today. `today`: those, enriched, by start.
- `rebook_rate`: of clients with a done visit in [today-60, today], the share (floor %) with a `next_booking`. 0 when none.
- `new_clients_month`: clients created in the current month.
- Overdue: last visit more than 42 days ago and no `next_booking`. `overdue` = top 6 by `days_since` desc
  as `{id, name, days_since, last_visit, phone}`; `overdue_count` = all of them.
- `suggestions` in this order, each only when it applies:
  1. `inbox`: unread conversations n>0. Title `Reply to {n} message(s)`. Body `{A} and {B} are waiting. VALCANTO has replies ready.` (first two unread client first names, newest first; with one name, `{A} is waiting.`). action `inbox`.
  2. `winback`: overdue_count>0. Title `Win back {n} client(s)`. Body `They're past their usual visit. Send them a "We miss you" offer?` action `campaign:winback`.
  3. `quiet`: quietest day over today+1..today+7 (fewest non-cancelled bookings, earliest on ties). Title `Fill {Weekday}'s empty chairs`. Body `Only {k} booking(s) so far. A quiet-day offer usually fills 4 to 6 slots.` (with k = 0 the first sentence is `Nothing booked yet.`) action `campaign:quiet_day`.
  4. `birthdays`: clients whose birthday (MM-DD) falls in today .. today+6, n>0. Title `{n} birthday(s) this week`. Body `Turn on Birthday treat to send 20% off automatically.` action `automations`.
- `activity`: latest 8 entries, newest first, `{at, text}`.

## AI: filling templates
After filling a template's placeholders, every `..` becomes `.` (one pass, left to right).

## AI: replies
1. Text = last message from the client in the conversation (lower-cased).
2. Intent = first intent in `ai.json` order with a keyword that is a substring; else `default`.
3. Template = `templates[intent][tone][variant % len]` (tone from the business profile).
4. Placeholders: `{first_name}` client's first word; `{business}`; `{staff}` first name of the
   client's preferred staff (else the first staff member); `{booking_link}`; `{phone}`;
   `{next_slot}` (below); `{price_list}`: services whose normalised name (lower-case, `&` → `and`)
   appears in the normalised text, else the first three services, written `{Name} is £{price}`
   joined with `, `; `{hours}`: first weekday name (Monday..Sunday) in the text → `on {Day} from {open} to {close}`,
   else `today from {open} to {close}`.
- Next slot: start from now rounded up to the next 15 minutes. For day offsets 0..13, walk the
  day's opening window in 15-minute steps (from the rounded now on day 0), length 30 minutes,
  and take the first time with no clash for that staff member. Write `today at HH:MM`,
  `tomorrow at HH:MM` or `{Weekday} at HH:MM`; `later this week` if none.

## AI: campaigns
Goals and audiences: `all`, `overdue`, `vip` (tag VIP), `new` (created in the last 30 days).
Message = `templates[variant % len]` with `{business}`, `{booking_link}`, `{offer}`, `{day}` (quietest
day name, as above) filled in; `{first_name}` stays as a merge tag. Name = goal name with `{day}`.
Reply `{name, message, audience_count}`.

## AI: social content
Caption = `templates[variant % len]` with `{topic}` (trimmed, 1–120 chars), `{business}`, `{city}`
(first word of the last comma part of the address), `{phone}`, `{booking_link}`; first character upper-cased.
Hashtags = base tags, `#{slug}` (topic lower-cased, a-z0-9 only, max 24, skipped if empty),
`#{city lower}barber`, platform tag. Ideas = 3 ideas from index `(variant*3) % len`, wrapping.
