# Peg & Hire

A web application for small shops that hire out tools and cameras. Staff see what is free and book it. Later stages add prices, handing over, returns and the bill.

**Built so far (stage 2 of 8):** shop sign-up, staff accounts with three roles, full separation between shops, equipment, and a booking board where the same item can never be booked twice. Prices are next.

**Made with:** Java 25, Spring Boot 4.2, PostgreSQL 16, React 19, TypeScript and Tailwind CSS.

| Document | What it covers |
|---|---|
| [PLAN.md](PLAN.md) | Product, competitors, costs, screens and stages |
| [docs/SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md) | How the system works, with diagrams |
| [docs/notes/stage-1.md](docs/notes/stage-1.md) | Problems met in stage 1 and how they were solved |
| [docs/notes/stage-2.md](docs/notes/stage-2.md) | How double bookings are prevented, with test results |

## Run it on Windows

You need a Java 25 folder in `~/.jdks`, Node 22, the PostgreSQL 16 programs and Git Bash. The database is private to this project, uses port 5442 and creates its own passwords outside this folder.

```bash
scripts/db.sh start
npm --prefix web ci
npm --prefix web run build
scripts/mvn.sh package -DskipTests
scripts/run.sh
```

Then open http://localhost:8120. While changing the website, run `npm --prefix web run dev` as well and use http://localhost:5710.

## Checks

| Command | What it checks |
|---|---|
| `scripts/mvn.sh test` | Accounts, equipment, bookings, 200 people booking at once, shop separation and module rules, on a real PostgreSQL |
| `npm --prefix web test` | Money, dates and times |
| `npm --prefix web run e2e` | Main tasks in Chrome at computer and phone size, with accessibility checks. `scripts/run.sh` must be running |

After changing the API, run `npm --prefix web run types` with the server running. The website then fails to build if it no longer matches the server.

GitHub runs all of these for every push. It also starts the real Docker image with 512 MB and a tenth of a processor, and records its start time and memory.

## Settings for a live server

| Name | Meaning |
|---|---|
| `DATABASE_URL` | `jdbc:postgresql://host/database?sslmode=require` |
| `DATABASE_PASSWORD` | Password of `peg_app`, the limited user the website connects as |
| `OWNER_PASSWORD` | Password of `peg_owner`, which only applies database changes |
| `VISITOR_ADDRESS_HEADER` | Header in which the host puts the visitor's address. `CF-Connecting-IP` on Render. Without it, limits count the wrong address |
| `SIGN_UPS_PER_HOUR` | Sign-ups allowed from one internet address. Leave empty for 20 |

`server/db/init.sql` creates the two users. Never let the website connect as the owner. On Neon, create them with SQL and not on the Roles page, because users made there can skip row security.

On Render, choose Docker, the Frankfurt region and the health check path `/actuator/health/readiness`. That path does not touch the database, so Neon can sleep.
