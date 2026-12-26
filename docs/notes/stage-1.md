# Stage 1 notes

Short notes for interviews. Each one is a real problem from this stage.

## Keeping shops apart

Every query includes the shop. PostgreSQL row security is a second guard: if a query forgets the shop, the database still returns only that shop's rows. The website connects as a user that owns no tables, because owners normally skip row security. A test runs a query with no shop filter and proves that nothing leaks.

The shop is set at the start of each transaction and ends with it, so the next user of the same connection cannot inherit it.

## The application used up every database connection

**Seen:** in the first full test run, requests waited 15 seconds and failed. All 8 connections were in use.

**Cause:** starting a transaction asked who was signed in. That loaded the session, which started a transaction, which asked again.

**Fix:** a filter now sets the shop once for each request. Starting a transaction only reads it.

**Lesson:** code that runs inside every transaction must never start one.

## Two shops, one name, the same moment

**Seen:** a server error when two shops with the same name signed up together.

**Cause:** both checked that the web address was free before either had saved it.

**Fix:** the second sign-up waits for the first, using a PostgreSQL advisory lock on the name. A test signs up six shops at once.

## The first save took over five seconds

**Seen:** a browser test failed only on a freshly started server.

**How it was found:** thread dumps showed no locks. Java was still loading the saving code and preparing its queries.

**Fix:** the server runs each saved query once before it reports that it is ready.

## Limits that counted the wrong address

**Seen:** all tests passed, but on the live site two sign-ups from one computer were counted under two addresses, and neither was that computer's.

**Cause:** Render is behind Cloudflare. The usual header led to a Cloudflare server and not to the visitor.

**Fix:** the header is now a setting, and on Render it is the one Cloudflare writes itself. A test proves that a faked address in the usual header changes nothing.

**Lesson:** anything that depends on the visitor's address must be checked on the real host.

## Start time and memory

A free Render server has 512 MB and a tenth of a processor. Processor time therefore matters more than the start time on a laptop.

| Measured on a laptop, three starts each | Without cache | With Java 25 start-up cache |
|---|---|---|
| Start time | 7.1 to 12.4 s | 3.3 to 3.8 s |
| Processor time | 11.0 to 15.6 s | 7.4 to 8.4 s |

The GitHub check on 26 December 2026 then ran the real Docker image with a limit of 512 MB:

| Processor | Ready after | Memory in use |
|---|---|---|
| A tenth of one | 39 s, then 51 s in a second run | 190 MB |
| Two | 3 s | 193 MB, and 203 MB after the browser tests |

The database was beside the server in this check. The live one is reached over the internet and may be asleep, so a live start can take longer.

The cache is prepared while the Docker image is built. No database exists then, so a separate `training` profile starts the application without one.
