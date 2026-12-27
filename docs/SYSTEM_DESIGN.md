# Peg & Hire: system design

**Status:** approved. **Version:** 0.2. **Date:** 26 December 2026. Stage 1 is built: accounts, staff, shop separation and equipment. The rest describes later stages.

This document explains how the system works and why it is built this way. [PLAN.md](../PLAN.md) covers the product, competitors, costs, screens and build stages.

The architecture diagrams follow the C4 model, which starts with the whole system and zooms in one level at a time. Colours keep one meaning in the architecture diagrams: green is our software, blue is stored data, purple is people and grey is outside our control.

## 1. Purpose and scope

Peg & Hire helps small shops that hire out tools or cameras. Staff see what is free, book it, hand it over, take it back and settle the bill. Customers can ask for a booking on the shop's page.

**Included:** many separate shops, a unit calendar, bookings, prices, payments recorded by hand, deposits, late returns, repairs, emails and reports.

**Not included:** online card payments, deliveries, several locations for one shop, accounting links, a mobile app and offline use.

## 2. Requirements

### What the system must do

| ID | Requirement | Stage |
|---|---|---|
| F1 | A shop signs up and manages its staff and equipment | 1, 7 |
| F2 | Staff see which units are free, booked, out, late or in repair | 2 |
| F3 | Staff book one or more items without double booking | 2 |
| F4 | The system works out and explains every charge | 3 |
| F5 | Staff hand over and take back items, in parts if needed | 4 |
| F6 | Staff record payments, and take, return or keep deposits | 4 |
| F7 | Late items show which future bookings are at risk | 5 |
| F8 | Customers see free dates and ask for a booking | 6 |
| F9 | Emails are sent for requests, confirmations and reminders | 6 |

### How well it must do it

These are targets for a paid server that stays awake. They have not been measured.

| ID | Quality | Target | How it is checked |
|---|---|---|---|
| Q1 | Correctness | No two overlapping periods for one unit, ever | 200 requests at once for the last item |
| Q2 | Speed | 95% of calendar requests under 300 ms and bookings under 500 ms | Load test at 20 requests a second |
| Q3 | Availability | 99.5% each month | Outside health check |
| Q4 | Separation | No shop can read or change another shop's data | Automated tests on every address |
| Q5 | Recovery | Lose at most 1 hour of data, and be back within 4 hours | Restore practice |
| Q6 | Accessibility | WCAG 2.2 AA, with every task possible by keyboard | Automated and manual checks |

## 3. Assumptions and size

| Item | Estimate | Working |
|---|---|---|
| Shops | 100 | Design size, not a forecast |
| Units | 50,000 | 100 shops with 500 units each |
| New bookings | 5,000 a day | 100 shops with 50 each |
| Busy moment | About 20 requests a second | Opening and closing hours, with most requests reading the board |
| Booking data | About 5.5 GB a year | 1.8 million bookings at 3 KB each with related rows |
| Photos | About 150 KB each | After resizing, on top of the booking data |

**What this tells us:** the load is small. One application and one database are enough. The difficulty is correctness, not traffic, so the design spends its effort there.

## 4. System context

Who uses the system, and what it depends on outside itself.

![System context](diagrams/01-context.svg)

There is only one outside dependency besides hosting: the email service. If it stops, shops can still work.

## 5. Containers

The parts that run separately and how they talk to each other.

![Containers](diagrams/02-containers.svg)

- The staff app and customer page come from the same address as the API. This keeps sign-in cookies simple and safe.
- They are built as two separate front ends, so customers never download the staff screens.
- The application keeps nothing important in its own memory or disk. Any copy can be stopped and replaced.

## 6. Components

The modules inside the application. An arrow means "may use". Any link not drawn here is forbidden, with two exceptions: the web layer may call every module, and every module may ask `accounts` for the current shop and person. Automated tests check this.

![Components](diagrams/03-components.svg)

| Module | Owns these tables | Main promise |
|---|---|---|
| accounts | shop, staff_member, activity, sessions | The current shop and person are always known |
| catalogue | equipment_model, unit, rate, photos | Names and prices have one source |
| availability | unit_calendar | A unit is never taken twice |
| pricing | none | The same input always gives the same price |
| bookings | customer, booking, booking_line, handover | Every change of state is complete or does not happen |
| money | charge, payment, deposit_entry | Lines are added, never edited |
| workshop | repair | An item in repair cannot be hired |
| messages | outbox | An email is never silently lost |
| reports | none | Reading never changes anything |

When the workshop records damage, staff add the charge through `bookings`. The workshop never sees money.

## 7. Data design

![Data model](diagrams/04-data-model.svg)

The end with three prongs means "many". For example, one shop has many staff members.

To keep the diagram readable, it leaves out two things:

- Every table holds `shop_id`, even where it is not shown, and links include it. `shop_id` is drawn only on tables linked directly to `shop`.
- `handover.unit_id` also points to `unit`, and `activity` to `staff_member`.

### Main database rules

| Rule | How it is enforced |
|---|---|
| Two periods for one unit cannot overlap | Exclusion constraint on `unit_id` and `period` |
| A unit can be out only once at a time | Unique index on `unit_id` where `back_at` is empty |
| A unit code is unique within its shop | Unique index on `shop_id` and `code` |
| A calendar row belongs to a booking or a repair, never both | Check constraint, added with repairs |
| A hold has an end time and no customer. A booking has a number and a customer | Check constraint |
| A record cannot link to another shop's record | Links include `shop_id` |
| Payments, charges and deposit entries are not edited | The application's database user has no right to update or delete them |

### Data formats

- **Money** is a whole number of the smallest unit, such as cents. Each shop has one currency.
- **Time** is stored in UTC and shown in the shop's time zone.
- **Periods** include the start but not the end. A hire that ends at 10:00 does not clash with one that starts at 10:00.
- **Copies:** a booking line keeps the item's name and price from the day it was booked.

### Main indexes

| Question | Index |
|---|---|
| Is this unit free in this period? | Created by the exclusion constraint |
| Which bookings start or end today? | `shop_id, starts_at` and `shop_id, ends_at` |
| What is out now? | `shop_id` where `back_at` is empty |
| Which emails are waiting? | `next_try_at` where `sent_at` is empty |

## 8. Key flows

### Two people book the last item

![Booking race](diagrams/05-booking-race.svg)

1. The model's row is locked, so only one booking at a time chooses from its units. Other models are not affected.
2. A booking with several models locks them in a fixed order, so two bookings cannot block each other forever.
3. The exclusion constraint is the final protection. It works even if the code has a mistake.
4. If the database refuses because of a clash, the application tries again up to three times before answering "Just taken".
5. A hold is a booking with the state `HELD`, kept for 15 minutes. Expired holds are removed inside the same transaction, because a constraint cannot look at the clock.

### A customer request becomes a booking

![Request and email](diagrams/06-request-email.svg)

This is the **transactional outbox** pattern. The email is saved together with the booking and sent afterwards, so the two can never disagree. An email may rarely be sent twice, for example if the application stops just after sending it.

### Booking states

![Booking states](diagrams/07-booking-states.svg)

One function makes each change. It checks the person, locks the booking, checks the current state, saves the change and writes the activity record. Any change not drawn is refused.

A unit's own state is never stored. It is worked out from its handovers, repairs and calendar, so it cannot disagree with them.

### A late return

![Late return](diagrams/08-late-return.svg)

- An item is late when its return time has passed. The page compares times, so no background job is needed.
- The system suggests another free unit of the same model. If there is none, staff see the customer's phone number and the days affected.
- The late fee is shown as it grows, but it becomes a charge only when the item returns.

## 9. API design

The API uses REST with JSON. It is described with OpenAPI, and the TypeScript types are generated from that description.

| Action | Method and address | Who |
|---|---|---|
| Read the board | `GET /api/board?from=&days=` | Staff |
| Find free units | `GET /api/availability?from=&to=` | Staff |
| Keep items, or give them back | `PUT` or `DELETE /api/holds/{id}` | Counter, owner |
| Work out a price | `POST /api/quotes` | Staff |
| Turn a hold into a booking | `POST /api/bookings` | Counter, owner |
| Change a booking | `PUT /api/bookings/{id}` | Counter, owner |
| Confirm a request, or cancel | `POST /api/bookings/{id}/confirm` or `/cancel` | Counter, owner |
| Hand over or take back | `POST /api/bookings/{id}/handovers` or `/returns` | Counter, owner |
| Payment or deposit | `POST /api/bookings/{id}/payments` or `/deposit-entries` | Counter, owner |
| Open or close a repair | `POST /api/repairs` or `/api/repairs/{id}/close` | Workshop, owner |
| See a shop's equipment | `GET /api/public/{shop}/models` | Anyone |
| Ask for a booking | `POST /api/public/{shop}/requests` | Anyone, limited |

| Rule | Detail |
|---|---|
| Pressing twice | The browser chooses the number of a hold. Sending the same hold twice gives one booking. Payments will carry an `Idempotency-Key` |
| Two people editing | A change carries the booking's version. An old version gets `409`, and the page shows what changed |
| Errors | The standard problem format (RFC 9457), with a plain sentence for the user |
| Long lists | Pages of 50, using a position marker instead of page numbers |

## 10. Security

![Security layers](diagrams/10-security.svg)

| Threat | Protection |
|---|---|
| Someone pretends to be staff | Slow password hashing, limited attempts, sessions that can be ended at once |
| Another site sends a request for a signed-in user | Same-site cookies and a CSRF token |
| A shop changes an address to read another shop's booking | Shop filter in the application, row security in the database, and "not found" as the answer |
| Staff do more than their role allows | The server checks the role for each action. Hidden buttons are never the protection |
| Someone denies an action | Every change records who, what and when |
| Automated requests on the customer page | Limits by address and by shop. Staff confirm each request |
| A harmful upload | Images only, checked by content, resized, with location data removed |
| Secrets in the code | Kept in the host's settings, and GitHub checks each push for them |

**Row security in practice.** At the start of each transaction the application tells PostgreSQL which shop is active. The setting ends with the transaction, so it cannot leak to the next request on the same connection.

Three tasks happen before a shop is known, or for all shops: sign-in, finding a shop by its page address, and sending waiting emails. Each has its own narrow permission instead of a way around the rules.

**Personal data.** Only name, phone and email are kept for customers. Identity documents are never stored. An owner can remove a customer's details, while the anonymous booking stays for the accounts.

## 11. Reliability

| Failure | What the user sees | How the system recovers |
|---|---|---|
| The application stops during a booking | "Not saved, please try again" | The transaction is undone. The repeat key makes trying again safe |
| The database cannot be reached | A clear message, and typed text stays | Short time limits, then a new connection |
| The email service is down | Nothing changes for staff | Retries after 1, 5 and 30 minutes, then every few hours for 2 days, then shown to the owner |
| A release is faulty | Short interruption | The previous image is started again |
| A database change is faulty | Short interruption | Changes only add things first. Old columns are removed in a later release |
| Data is deleted by mistake | Up to 1 hour of work may need repeating | Point-in-time restore. A weekly export is the second copy |

**Confirmed in stage 1:** the free Neon plan can restore to any moment in the last 6 hours. A mistake noticed later needs the weekly export, so up to 7 days could be lost. A paid plan with a longer window is needed before real shops depend on it.

## 12. Deployment and release

![Deployment](diagrams/09-deployment.svg)

1. Every push runs the tests, including tests on a real PostgreSQL.
2. If all pass, one Docker image is built and stored. The image that was tested is the one that runs.
3. A person starts each deployment.
4. The container applies database changes, starts, and receives visitors only after its health check passes.

| Environment | Purpose | Data |
|---|---|---|
| Local | Daily work | Made-up |
| Test | Automatic, created for each run and then removed | Made-up |
| Live | Real shops | Real, never copied to the other two |

**Limits of the free plans:** Render's free server has 512 MB, sleeps after 15 minutes and takes about a minute to wake. Our own start took 39 to 51 seconds in tests with the same processor limit. Neon's free database allows 100 compute hours a month and rests after 5 minutes. Targets Q2 and Q3 cannot be met on these plans.

## 13. Watching the system

| Signal | Question it answers | Alert when |
|---|---|---|
| Speed and errors for each address | Is it working for staff? | Over 1% errors for 5 minutes |
| Bookings refused by the constraint | Has the lock in the code failed? | More than zero |
| Oldest waiting email | Are customers being told? | Over 30 minutes |
| Deposit check | Does all the money add up? | Any difference |
| Memory and database connections | Is there room left? | Over 85% |

Logs are structured and carry a request number, so one request can be followed from start to finish. Names, phones, emails and passwords are never logged.

## 14. Growth

Each step is taken only when measurements show the need.

| Step | Sign that it is needed | Change |
|---|---|---|
| 1 | Memory or processor over 85% | Larger server |
| 2 | One server is not enough, or releases must not interrupt | Two copies of the application. Sessions and jobs are already shared through the database |
| 3 | Photos fill the database | Move photos to file storage |
| 4 | Reports slow down the counter | Read-only copy of the database for reports |
| 5 | The calendar table is very large | Move old periods to an archive |

## 15. Decisions

Each row records what was chosen, what was not, and the price we pay.

| # | Decision | Instead of | Why | Cost |
|---|---|---|---|---|
| D1 | One application with modules | Microservices | A booking changes stock, prices and money in one transaction | All parts are released together |
| D2 | The database prevents overlaps | Checks in Java only | It holds even when code is wrong or two copies run | Tied to PostgreSQL |
| D3 | Lock the model row first | Rely on the constraint alone | Clear answers and fewer failed attempts | Bookings for one model wait for each other briefly |
| D4 | One database for all shops, with row security | One database for each shop | Cheaper and simpler to update | A mistake in the rules affects everyone, so it is tested heavily |
| D5 | Sessions in the database | Tokens kept in the browser | Can be ended at once, and scripts cannot read the cookie | One more read for each request |
| D6 | Email queue in PostgreSQL | RabbitMQ or Kafka | Saved together with the booking, with nothing extra to run | Not suited to very high volumes |
| D7 | Plain SQL for the calendar | JPA everywhere | Date ranges are clearer and faster in SQL | Two ways to reach data |
| D8 | React front end | Pages made on the server | The board needs dragging and quick updates | More code in the browser |
| D9 | Staff join by a link the owner copies | Emailed invitations | Works before email is set up in stage 6 | The owner must send the link themselves |

## 16. Risks and open questions

| Risk or question | Plan |
|---|---|
| Java may not fit in 512 MB | Answered in stage 1: the real image used 203 MB after the browser tests. Measured again as features are added |
| Free rivals already offer the basics | Speak to at least three shops after stage 3 |
| Automatic unit choice can leave gaps | Staff move bookings by hand first, and stage 7 adds rearranging |
| A clock change makes a day 23 or 25 hours long | Decide in stage 3 and test both days |
| How long is customer data kept? | Decide before real customers use it |

## 17. Words used

| Word | Meaning |
|---|---|
| Model | A type of equipment a customer chooses, such as "18V hammer drill" |
| Unit | One physical item, such as DRL-014. The screens say "item", because it is easier to understand |
| Hold | A unit kept for 15 minutes while a booking is being made |
| Handover | The moment an item leaves the shop, and later returns |
| Transaction | A group of changes that is saved completely or not at all |
| Exclusion constraint | A database rule that refuses rows that overlap |
| Row security | A database rule that hides rows belonging to other shops |
| Idempotency key | A unique number that makes repeating a request safe |
