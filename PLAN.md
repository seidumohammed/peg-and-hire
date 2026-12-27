# Peg & Hire: equipment rental system

Status: approved on 26 December 2026. Stage 1 is live at https://peg-and-hire.onrender.com. Stage 2, the booking board, is built and tested.

Peg & Hire helps a small shop that hires out equipment. Staff see what is free, book it, hand it over, take it back and settle the deposit. Customers can ask for a booking on the shop's own page.

Any shop can sign up, and each one sees only its own data. The first version records payments made in the shop. It does not take card payments.

**First users:** tool hire and camera hire shops with one location, 1 to 10 staff and up to about 500 items. Each item in these shops is usually tracked on its own, by a number or serial. Party hire, where a shop counts 200 identical chairs, comes later.

## Decisions needed from you

| # | Question | My suggestion |
|---|---|---|
| 1 | Is this mainly a portfolio project, or meant to earn money? | Portfolio first. Free rivals make income hard (see below) |
| 2 | Which shops come first? | Tool and camera hire |
| 3 | Is the name Peg & Hire right? | Yes, after a trademark check |
| 4 | May I install Java 25 and a container tool on this computer? | Yes for Java 25. The container tool is useful but not required |

## Competitors

Prices were read on the companies' own pages on 26 December 2026.

| Product | Price | What stands out | Gap for a small shop |
|---|---|---|---|
| [Booqable](https://booqable.com/pricing/) | $29, $69 and $149 a month. Higher prices of $35, $87 and $187 are also shown, which appear to be for monthly billing | Unlimited items and orders, deposits, booking page, no commission | Barcodes and mobile point of sale cost extra. E-signatures start on the middle plan |
| [EZRentOut](https://ezo.io/ezrentout/pricing/) | $399 or $499 a month, billed yearly | Web shop, reports, work orders | Expensive for a small shop |
| [Rentman](https://rentman.io/pricing) | €39 a month for the platform, plus modules priced per full user | Strong for event crews, repairs and inspections | Built around event production. The total is hard to work out |
| [TWICE Commerce](https://www.twicecommerce.com/pricing) | €199 per location a month, billed yearly, with half off the first. 1.5% commission on payments | Online shop, deposits, preparation time between hires | Commission, and a yearly bill |
| [Quipli](https://quipli.com/pricing/) | From $6,000 a year per location | Full system for larger equipment | Too large and expensive |
| [Point of Rental](http://www.point-of-rental.com/pricing/) | Price on request | Long-established, for larger companies | No public price |
| [HireHop](https://www.hirehop.com/pricing) | Free for one user with limited functions, then about $64 a month and $32 for each extra user | Established hire system | The free plan is only for one person |
| [Louez](https://louez.io/en) | 4% per rental, or $59 a month | Open source, online payment, card deposits | 4% adds up, and the $59 plan stops at 100 bookings a month |
| [wmble](https://www.wmble.com/) | Free, with no stated limits | Deposits, late fees, booking page, unlimited users | How it makes money is not stated |

**What this means**

- **Price cannot be our advantage.** wmble already offers most of the basics for free. It would be a mistake to count on income from this product without talking to shops first.
- **Every rival covers the basics.** A calendar, bookings and deposits are expected, not special.
- **The opening is trust and clarity.** Three things to do better: explain every charge in one plain sentence, show what a late return will affect before it causes trouble, and prove that double bookings are impossible.

**Limits of this research:** I read pricing pages, not the products themselves. The main review site blocked access, so what I know of customer complaints comes from search summaries: price changes, slow item entry and weak search for Booqable, and complexity for EZRentOut. No shop owner has been interviewed. Before building past stage 3, speak to at least three.

## Who uses it

| Person | What they do |
|---|---|
| Owner | Everything, including prices, staff, reports and closing the account |
| Counter staff | Bookings, handovers, returns, payments and deposits |
| Workshop staff | Repairs and inspections. They cannot see money |
| Customer | Sees free dates on the shop's page and asks for a booking, without an account |

## What it must prove

| Claim | Proof |
|---|---|
| The same item is never booked twice | The database refuses it. A test sends 200 requests at once for the last item, and exactly one succeeds |
| Every charge is explained | Each invoice line shows the rule and dates behind it. Tests cover the exact limits |
| Deposits always add up | Taken = returned + kept + still held, checked by a command across all bookings |
| Shops cannot see each other's data | Tests that try to read another shop's records through every address, with the database as a second barrier |
| It is ready for a busy counter | Handover in under 30 seconds on a tablet, and fully usable by keyboard |

---

# System design

The full design, with ten diagrams, is in [docs/SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md). The same document as a web page is [docs/system-design.html](docs/system-design.html).

- **Structure:** one Spring Boot application with separate modules, and one PostgreSQL database.
- **Double booking:** the database refuses two overlapping periods for the same unit.
- **Late returns:** bookings at risk are shown, and another free unit is suggested.
- **Separate shops:** checked in the application and again in the database.
- **Emails:** saved together with the booking and sent afterwards.

## Price rules

| Rule | How it works |
|---|---|
| Rates | Each model has a day rate, and may have weekend and week rates |
| Choosing | The cheapest correct combination is used. If five days cost more than a week, the week rate applies |
| One day | 24 hours from collection, with a grace period set by the shop |
| Late fee | The day rate for each extra day started, up to a limit set by the shop |
| Tax | One rate for each shop, shown on its own line |

The server works out every price. The bill explains each line, for example: "9 days: 1 week at 80.00 + 2 days at 20.00 = 120.00". Later price changes never affect an existing booking.

---

# Technology

| Part | Choice | Reason |
|---|---|---|
| Language | Java 25 | Long-term support version. Spring Boot 4.2 supports Java 17 to 27 |
| Framework | Spring Boot 4.2 | Current version, with free support until 31 December 2027 |
| Modules | Spring Modulith 2.2 | Keeps the parts separate inside one application |
| Database | PostgreSQL 16 on Neon | Exclusion constraints and row-level security carry the main rules |
| Database changes | Flyway | Every change is a numbered file |
| Data access | Spring Data JPA, and plain SQL for the calendar and reports | JPA is common in Java jobs, and SQL is clearer for date ranges |
| Security | Spring Security with sessions stored in PostgreSQL | Safer in a browser than tokens kept in JavaScript |
| Website | React, TypeScript, Vite, TanStack Query and Table | Already familiar to you |
| Design parts | Our own small set on Radix, Tailwind CSS, Lucide icons | Radix handles keyboard and screen reader behaviour. The look is ours |
| Tests | JUnit, Playwright with axe | Tests run on a real PostgreSQL, because the main rules live there |
| Build | Maven Wrapper | No separate Maven installation |
| Delivery | Docker, GitHub Actions, Render | Same routine as your other projects |

Exact versions are in `server/pom.xml` and `web/package-lock.json`.

**On this computer:** Java 25 is installed beside Java 17. Docker is not installed. PostgreSQL 16 is used here, in the GitHub checks and on Neon, so all three behave the same. The checks start PostgreSQL as a service, so Testcontainers is not needed.

## Hosting cost

| Step | Server | Database | Monthly cost |
|---|---|---|---|
| While building | Render free: 512 MB, sleeps after 15 minutes, estimated 40 seconds to 2 minutes to wake | Neon free: 1 GB | $0 |
| Always on | Render $7 plan: still 512 MB | Neon free or pay for use | From $7 |
| Real customers | Render $25 plan: 2 GB | Neon pay for use | From $25, plus database use |

**Test first:** the $7 plan has no more memory than the free one, and there is no 1 GB plan between them. Memory and start time are therefore measured in stage 1, before anything depends on them. If the app does not fit in 512 MB, the choices are the $25 plan, a small private server or a different Java build.

---

# Design

**Idea:** the pegboard in a well-kept workshop, where a painted outline shows exactly which tool is missing.

**The memorable part:** the board. Each unit is a row and each hire is a tag hanging across its days. Empty space is what can be hired. Drag across it to start a booking.

| Use | Colour | On white | On the page background |
|---|---|---|---|
| Text | `#1D1F1C` | 16.6 to 1 | 14.9 to 1 |
| Quiet text | `#5A5D55` | 6.7 to 1 | 6.0 to 1 |
| Buttons and links | Green `#1F5A3C` | 8.1 to 1 | 7.3 to 1 |
| Field borders | `#7F8278` | 3.9 to 1 | 3.5 to 1 |
| Page background | `#F6F2EA` | | |

| State | Text on background | Contrast |
|---|---|---|
| Available | `#1F5A3C` on `#E2F0E6` | 6.9 to 1 |
| Booked | `#1F4E85` on `#E3ECF7` | 7.1 to 1 |
| Out | `#5B3A86` on `#EDE6F6` | 7.2 to 1 |
| Overdue | `#A3271F` on `#FBE5E2` | 6.1 to 1 |
| In repair | `#7A4A00` on `#FBEBCF` | 6.4 to 1 |

Contrast was calculated with the WCAG formula. All text passes 4.5 to 1 and borders pass 3 to 1. Each state also has a word and a shape. The font is IBM Plex Sans, with IBM Plex Mono for unit codes and amounts.

```
+------------------------------------------------------------------+
| Peg & Hire    Board   Bookings   Equipment   Workshop    Esi M.  |
+------------------------------------------------------------------+
| Today: 4 going out   3 coming back   1 overdue    [ New booking ]|
+------------------------------------------------------------------+
|                 Mon 4  Tue 5  Wed 6  Thu 7  Fri 8  Sat 9  Sun 10 |
| Hammer drill                                                     |
|   DRL-014       [ Out: Boateng      ]       [ Booked: Osei   ]   |
|   DRL-015              [ In repair          ]                    |
| Floor sander                                                     |
|   SND-003       [ ! Overdue: Hill   ] [ At risk: Mensah ]        |
+------------------------------------------------------------------+
```

On phones the board becomes a list for one day. Everything that can be done by dragging can also be done with a form and the keyboard.

---

# Stages

Each stage ends with passing tests, a browser check at desktop and phone size, and short notes for interviews.

| Stage | What gets built | Main skill shown |
|---|---|---|
| 1. Foundation | Sign-up, staff sign-in, shop separation, equipment and units, automated checks, first live version, memory and start time measured | Spring Boot, Spring Security, row-level security |
| 2. The board | Calendar, exclusion constraint, holds, bookings, customers, 200-request test | Database design, concurrency |
| 3. Prices | Rates, cheapest combination, quotes, explained charges | Business rules, thorough testing |
| 4. Counter | Handover, return, part returns, equipment and condition photos, payments, deposits, printed agreement | State changes, money |
| 5. Late and broken | Overdue items, bookings at risk, late fees, repairs, damage charges | Failure cases |
| 6. Customer page | Public page, booking requests, emails, reminders | Public security, background work |
| 7. Running a shop | Roles, reports, CSV import and export, rearranging units, counted items such as chairs | SQL reporting, algorithms |
| 8. Finish | Accessibility, security and speed checks, restore test, account closing, case study | Running a finished product |

**Stop and check after stage 3:** show it to at least three hire shops before building the rest.

## Not planned

Online card payments, deliveries and routes, several locations for one shop, accounting links, GPS tracking, storing ID documents, barcode scanning, a mobile app and offline use. Card payments come first if real shops ask for them. The provider must then suit the countries those shops are in.

## Name

**Peg & Hire** comes from the pegboard idea. On 26 December 2026 `pegandhire.com` was not registered, the GitHub name `pegandhire` was not taken, and one web search found no company with the name. This is not a trademark check.

Other names free in the same domain and GitHub check: Hireslip, Shelf and Hire, Back by Hire.

## Sources for technical facts

- [Spring Boot requirements](https://docs.spring.io/spring-boot/system-requirements.html) and [support dates](https://endoflife.date/spring-boot)
- [Spring Modulith 2.2 release](https://spring.io/blog/2026/11/19/spring-modulith-2-2-ga-2-1-3-and-2-0-10-released/)
- [PostgreSQL range types and exclusion constraints](https://www.postgresql.org/docs/current/rangetypes.html)
- [Neon extensions](https://neon.com/docs/extensions/pg-extensions) and [Neon pricing](https://neon.com/pricing)
- [Render pricing](https://render.com/pricing) and [Render free plan limits](https://render.com/docs/free)
