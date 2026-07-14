# link-go

A Cloudflare Workers URL shortener, built as a pnpm monorepo of two workers sharing one D1 database and KV namespace.

- **Redirect worker** (`alink.moe`) — public `/$slug` redirects (KV cache → D1 fallback), async Analytics Engine click tracking, and a static landing page. The public path fails soft: invalid slugs, lookup errors, and malformed stored URLs all answer 404 — never 500.
- **Console worker** (`console.alink.moe`) — Cloudflare Access–protected admin: link CRUD with UTM params, expiry, and enable/disable, plus click analytics — an overview dashboard and a per-link page with a daily clicks chart.
- Dark / light / auto color scheme (Mantine-native).

## Architecture

```
link-go/
├─ packages/
│  └─ core/          @link-go/core — shared logic, Drizzle schema + migrations
├─ apps/
│  ├─ redirect/      @link-go/redirect — Hono worker @ alink.moe
│  └─ console/       @link-go/console — TanStack Start worker @ console.alink.moe
└─ drizzle.config.ts root drizzle-kit config (schema + migrations live in core)
```

`@link-go/core` owns everything both workers depend on: the Drizzle schema, the
SQL migrations, slug resolution + KV cache codec, redirect-URL building, and the
Analytics Engine query/datapoint helpers. The two apps import it via
`workspace:*` and stay thin.

Both workers bind the **same** resources:

| Binding      | Resource                       | Used by            |
| ------------ | ------------------------------ | ------------------ |
| `link_go_db` | D1 database `link-go-db`       | redirect + console |
| `LINK_CACHE` | KV namespace                   | redirect + console |
| `ANALYTICS`  | Analytics Engine `link_clicks` | redirect (write)   |

The console reads click analytics over the Analytics Engine **SQL API** (HTTP),
so it needs an API token rather than the `ANALYTICS` binding.

## Stack

| Layer            | Technology                                                 |
| ---------------- | ---------------------------------------------------------- |
| Redirect worker  | Hono                                                       |
| Console worker   | TanStack Start (React 19) + TanStack Router / Form / Table |
| ORM              | Drizzle ORM (`drizzle-orm/d1`)                             |
| ID generation    | `uuidv7` (UUIDv7 text primary keys)                        |
| JWT verification | `jose` (Cloudflare Access)                                 |
| Cloudflare       | D1, KV, Analytics Engine, Workers custom domains           |
| UI               | Mantine v9 (core / hooks / notifications) + lucide-react   |
| Styling          | Mantine theme + CSS variables, `postcss-preset-mantine`    |
| Tooling          | oxlint / oxfmt, Vitest, Wrangler (pinned 4.101.0)          |
| Runtime          | Node ≥ 26, pnpm workspace                                  |

## Environment

### Console — runtime vars & secrets

Non-secrets live in `apps/console/wrangler.jsonc` under `vars`:

```jsonc
"vars": {
  "CF_ACCESS_TEAM_DOMAIN": "https://<team>.cloudflareaccess.com",
  "CF_ACCESS_AUD": "<application-audience-tag>",
  "CLOUDFLARE_ACCOUNT_ID": "<account-id>",
  "APP_HOST": "alink.moe"
}
```

The Analytics Engine SQL API token is a secret:

```bash
cd apps/console
wrangler secret put CLOUDFLARE_API_TOKEN   # Account Analytics: Read
```

For local console dev, the same values are read from `process.env`, so put them
in `apps/console/.env.local` (loaded by `dotenv-cli`):

```
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_API_TOKEN=        # Account Analytics: Read — enables the dashboard
```

The dashboard fails **soft**: with no token (or before AE is provisioned) it
renders zeros instead of erroring.

### Redirect — vars

The redirect worker needs no secrets. `APP_HOST` is set in
`apps/redirect/wrangler.jsonc`; Analytics Engine writes go through the
`ANALYTICS` binding (best-effort — a missing binding never breaks a redirect).

### drizzle-kit — migrations / studio

`drizzle.config.ts` (driver `d1-http`) validates three vars at import time. Set
them in the environment when running `db:generate` / studio:

```
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_D1_DATABASE_ID=
CLOUDFLARE_D1_TOKEN=          # API token with D1 write access
```

## Provisioning

### D1

```bash
wrangler d1 create link-go-db
```

Copy the `database_id` into both `apps/*/wrangler.jsonc` `d1_databases[0]`.

### KV namespace

```bash
wrangler kv namespace create LINK_CACHE
```

Copy the returned `id` into the `kv_namespaces` block of **both** workers — they
must point at the same namespace.

### Analytics Engine

Enable Analytics Engine in the dashboard (Workers & Pages → Analytics Engine).
The redirect worker writes to the `link_clicks` dataset via the `ANALYTICS`
binding. For the console dashboard, create an API token with **Account
Analytics: Read** → `CLOUDFLARE_API_TOKEN`.

### Cloudflare Access (Zero Trust)

Access protects the console worker. Because the console lives on its own
subdomain, a **single** self-hosted application covering `console.alink.moe` is
enough — no per-path application juggling.

1. Create a self-hosted Access application for `console.alink.moe`.
2. Copy your team domain → `CF_ACCESS_TEAM_DOMAIN` in the console `vars`.
3. Copy the **Application Audience** tag → `CF_ACCESS_AUD`.

Leave the redirect worker (`alink.moe`, including `/$slug`) public — no Access policy.

> **Local dev bypass:** Vite sets `__ACCESS_DEV_BYPASS__` to `true` during
> `vite dev`, so the console opens without authentication as a dev identity. No
> Access setup is needed for local development.

## Migrations

The schema lives in `packages/core/src/schema.ts`; migrations are generated into
`packages/core/migrations`. Run from the repo root:

```bash
pnpm db:generate          # generate a migration from schema changes
pnpm db:migrate:local     # apply to local Miniflare D1 (dev)
pnpm db:migrate:remote    # apply to remote D1 (prod)
```

## Develop

```bash
pnpm install
# fill in apps/console/.env.local (see Environment)
pnpm db:migrate:local     # apply migrations to local D1
pnpm dev                  # console :3000, redirect :3001 (run in parallel)
```

`pnpm dev` runs every workspace's `dev` in parallel. Both workers persist local
D1/KV state to a shared `.wrangler/state`, so the console writes and the
redirect worker serves the same local data. The console is accessible without
authentication in local dev (Access bypass is active).

## Test & lint

```bash
pnpm test     # vitest across all workspaces
pnpm lint     # oxlint
pnpm format   # oxfmt
```

## Deploy

Pushes to `main` deploy automatically via GitHub Actions
(`.github/workflows/deploy.yaml`: lint → typecheck → test → build → deploy both
workers). To deploy by hand:

```bash
pnpm run deploy   # deploys @link-go/redirect, then @link-go/console
                  # NOTE: `run` is required — bare `pnpm deploy` is pnpm's
                  # built-in deploy subcommand, not this script
```

Ensure production config is in place first: `vars` in each `wrangler.jsonc`, the
console's `CLOUDFLARE_API_TOKEN` secret, provisioned D1/KV/AE, the Access
application, and the two custom domains (`alink.moe`, `console.alink.moe`).
