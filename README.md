# Guild

Guild is a private TSDCEM student platform. Phase 1 includes membership,
the themed shell and presence. [Architecture](ARCHITECTURE.md) ·
[Phase handoff](docs/plans/active/current.md) · [ADR-0015](docs/adr/0015-operations-simplicity.md)

## First run on Windows

1. Install Node 20.19+ and pnpm 10.34.10. Install [PostgreSQL 16 for Windows](https://www.postgresql.org/download/windows/)
   with the server and command-line tools. Keep port 5432. No Docker or Redis
   is needed through Phase 7.
2. Copy `.env.example` to `.env.local` if missing. Fill only DATABASE_URL
   and TEST_DATABASE_URL. Create separate guild_dev and guild_test databases,
   with credentials allowed to create their respective schemas. Percent-encode
   passwords. Do not use a production connection.
3. From the repo root run the commands below. In PowerShell with restricted
   script execution use `pnpm.cmd` in place of `pnpm`.

```powershell
pnpm run setup
pnpm dev
```

Use **pnpm run setup**. Bare [pnpm setup](https://pnpm.io/cli/setup) configures
the package manager itself. The project script installs locked dependencies,
generates Prisma Client, migrates guild_dev and guild_test and runs
the development seed. It is safe to repeat. Stop the dev processes before
updating on Windows. Open http://localhost:3000 and use port 4000 for sockets.
Ctrl+C stops both watchers.

Setup writes random local secrets and role passwords to ignored `.env.campus`.
Keep that file private and retain it across setup runs. The optional SHADOW_DATABASE_URL is for a dedicated disposable migration database. Existing seeded accounts
keep their passwords. The default addresses use the local parts
`local.admin_it_YEAR`, `local.maintainer_it_YEAR`, `local.collegerep_it_YEAR` and `local.collegerepsecond_it_YEAR`
at the configured domain. Replace YEAR with the admission year at first setup
(July UTC rollover). Use only synthetic credentials. Optional overrides belong
in .env.local before setup. The seed never upgrades an existing student's role.

If the installer is blocked, use a dedicated development project on
[Neon](https://neon.com/) with two direct, TLS-enabled URLs and distinct
schema parameters. Keep production separate. Expect slower tests over the network.

## Daily work

| Command | Purpose |
| --- | --- |
| pnpm dev | Watch web and realtime with the development connection |
| pnpm test:unit | Run checks independent of PostgreSQL |
| pnpm test:integration | Run only real PostgreSQL suites, each with rollback. Use `*.integration.test.ts` for new database tests. |
| pnpm run setup --dry-run | Validate the two schema URLs and preview setup without writing data. |
| pnpm test | Run guardrail fixtures, unit tests and real PostgreSQL integration tests. Each database test rolls back. |
| pnpm test:e2e | Run Playwright against pnpm dev on 3217 and 4217 with the test schema. Stop any other dev watcher first. |
| pnpm seed | Reuse existing development accounts and add missing ones |
| pnpm job:leaderboards | Refresh current development rankings and grant eligible lifetime badges |
| pnpm prisma migrate dev --name change | Author a migration using the root environment |
| pnpm typecheck / pnpm lint / pnpm check:invariants / pnpm smoke | Check a change before review |

When neither database URL is configured, the integration tier prints a skip message and exits successfully. The combined command still runs unit tests. A development URL alone cannot authorize integration writes. Set TEST_DATABASE_URL to the dedicated test schema.

Playwright uses installed Windows Chrome or Playwright Chromium. Install the latter
with `pnpm exec playwright install chromium` if needed. Browser fixtures persist
in guild_test so the browser can use them across requests.

Follow the [migration checklist](docs/guidelines/migrations.md). In GitHub enable
Dependabot alerts and security updates, require the verify job on main and
require review for merges. Weekly version PRs cover patches. Review minor and major
changes manually. Dependabot security updates may arrive outside the weekly schedule.

## Railway deployment

Create web and realtime services from this GitHub repository, both rooted at
the repository root and tracking main. Configure the service-specific Railway
config file paths `/apps/web/railway.json` and `/apps/realtime/railway.json`.
Enable automatic deployment after CI. Each service watches its own source and
shared build inputs. A shared lockfile change rebuilds both. Add managed Postgres 16.
The web pre-deploy step runs migrations. A failed step blocks the new release.
Use the [Railway deployment configuration reference](https://docs.railway.com/config-as-code/reference)
and check the effective build, watch paths and pre-deploy command in the dashboard.

Set variables in Railway, never in a committed file.

| Service | Variables |
| --- | --- |
| Web | DATABASE_URL from managed PostgreSQL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, INTERNAL_SERVICE_TOKEN, ALLOWED_EMAIL_DOMAIN, AUTH_OTP_ENABLED=false, WEB_URL and PORT=3000 |
| Realtime | Matching JWT_ACCESS_SECRET, JWT_REFRESH_SECRET and INTERNAL_SERVICE_TOKEN, WEB_URL set to the public web origin, PORT=4000 |

Gaming uses a single realtime instance. Production must route browser Socket.IO connections through the web origin (or a deployment that securely shares the access cookie); set REALTIME_PUBLIC_URL for the browser-facing endpoint. The default local port is 4000. The test server uses 4217. Run `pnpm job:leaderboards --test` to refresh isolated test rankings; `pnpm job:leaderboards` refreshes development rankings.
| Optional | TRUST_PROXY=true only for a trusted ingress that overwrites X-Real-IP and blocks direct traffic. Otherwise a single local auth quota applies. FEATURE_* switches default off. |
| Later | REDIS_URL for Phase 8. S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY when media is enabled. |

Use different random values of at least 32 characters for the three secrets.
Keep TEST_DATABASE_URL, seed credentials and local secret files off Railway.
Provision the production College through a reviewed data migration before
enabling registration. Never run the local seed in production.

Add the college domain to web and point the requested CNAME at Railway's target.
Verify the managed TLS certificate. Proxy Socket.IO on the same origin before
using authenticated browser sockets. Keep one instance per service until Redis.
Check current prices before launch. ADR-0015's monthly figure is a budget estimate.

When a second developer joins, enable [PR environments](https://docs.railway.com/environments)
with a staging base. Give each PR an isolated schema and restricted role on the
staging Postgres instance, separate secrets and no access to live student records.
Review untrusted changes before provisioning. Ensure the preview and its schema
are cleaned up after merge or close. Follow the migration guide for rollbacks.
## Feed images

Local development supports images with PostgreSQL alone. For production, set
S3_BUCKET_URL to the HTTPS bucket root, S3_REGION, S3_ACCESS_KEY_ID and
S3_SECRET_ACCESS_KEY on web. Keep the bucket private. Only the feed/ prefix
needs read and write access. See [ADR-0019](docs/adr/0019-feed-media.md).
Images must be JPEG, PNG or WebP up to 5 MiB. The server strips metadata and
re-encodes the image before storing it.
