# link-go

A Cloudflare Workers URL shortener built on TanStack Start.

- Public `/$slug` redirects: KV cache → D1 fallback, async Analytics Engine click tracking
- Public landing page at `/`
- Cloudflare Access–protected `/admin`: link CRUD, click analytics dashboard
- Dark / light / auto theming
- Analytics via Rybbit

## Stack

| Layer               | Technology                                                            |
| ------------------- | --------------------------------------------------------------------- |
| Framework           | TanStack Start (React 19) + TanStack Router / Form (v1) / Table (v8)  |
| ORM                 | Drizzle ORM (`drizzle-orm/d1`)                                        |
| ID generation       | `uuidv7`                                                              |
| JWT verification    | `jose`                                                                |
| Cloudflare bindings | D1 (links DB), KV (redirect cache), Analytics Engine (click tracking) |
| UI primitives       | `@base-ui/react` + `base-vega` token style                            |
| Styling             | Tailwind v4                                                           |
| Analytics           | Rybbit (`@rybbit/js`)                                                 |
| Tooling             | oxlint / oxfmt, Vitest                                                |

## Environment — three contexts

### 1. `.env.local` (build-time / client / drizzle-kit)

Loaded by `dotenv-cli` during `pnpm dev` and `pnpm build`. Copy `.env.example` → `.env.local` and fill in:

```
VITE_APP_TITLE=link-go
VITE_RYBBIT_SITE_ID=           # Rybbit site ID (optional)
VITE_RYBBIT_HOST=https://app.rybbit.io/api

# drizzle-kit remote migrations / studio (required for db:generate, db:migrate:remote)
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_D1_DATABASE_ID=     # already pre-filled in .env.example
CLOUDFLARE_D1_TOKEN=           # an API token with D1 write access
```

### 2. `.dev.vars` (Miniflare / local Worker secrets)

Loaded by Wrangler into the Worker environment during `pnpm dev`. Copy `.dev.vars.example` → `.dev.vars` and fill in:

```
CLOUDFLARE_API_TOKEN=   # Account Analytics: Read — for the AE SQL API
```

Non-secret vars (`CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, `CLOUDFLARE_ACCOUNT_ID`) come from `wrangler.jsonc` `vars` and are available automatically; override here if needed for local dev.

### 3. Production

Non-secrets are in `wrangler.jsonc` under `vars`:

```jsonc
"vars": {
  "CF_ACCESS_TEAM_DOMAIN": "https://<team>.cloudflareaccess.com",
  "CF_ACCESS_AUD": "<application-audience-tag>",
  "CLOUDFLARE_ACCOUNT_ID": "<account-id>"
}
```

Secrets are set via:

```bash
wrangler secret put CLOUDFLARE_API_TOKEN
```

## Provisioning

### KV namespace

```bash
wrangler kv namespace create LINK_CACHE
```

Copy the returned `id` into `wrangler.jsonc` → `kv_namespaces[0].id`.

### Analytics Engine

Enable Analytics Engine in the Cloudflare dashboard (Workers & Pages → Analytics Engine). Create an API token with the **Account Analytics: Read** permission — this goes into `CLOUDFLARE_API_TOKEN`.

### Cloudflare Access (Zero Trust)

Access protects the admin UI and server functions. Server functions live at `/_serverFn/<id>` (outside the `/admin` prefix), so **two** self-hosted applications are required:

| Application      | Path patterns                |
| ---------------- | ---------------------------- |
| Admin UI         | `/admin`, `/admin/*`         |
| Server functions | `/_serverFn`, `/_serverFn/*` |

Leave `/`, `/$slug`, and `/cdn-cgi/*` public (no Access policy).

After creating the apps:

1. Copy your team domain (e.g. `https://your-team.cloudflareaccess.com`) → `CF_ACCESS_TEAM_DOMAIN` in `wrangler.jsonc` vars.
2. Copy the **Application Audience** tag from each app's overview → `CF_ACCESS_AUD` in `wrangler.jsonc` vars. Both apps should share the same audience tag if they are part of the same Zero Trust application group, or you can configure the server function app with the same audience.

> **Local dev bypass:** during `pnpm dev`, `__ACCESS_DEV_BYPASS__` is `true` (set by Vite), so `/admin` opens without authentication as `alisa@mewtant.io`. No Access setup is needed for local development.

## Migrations

```bash
# Generate a new migration from schema changes
pnpm db:generate

# Apply to local Miniflare D1 (dev)
pnpm db:migrate:local

# Apply to remote D1 (prod)
pnpm db:migrate:remote
```

> Do NOT use `pnpm db:push` — it mutates remote D1 directly without a migration record.
> `db:generate` imports `drizzle.config.ts` which validates the three drizzle env vars at import time; they must be set in `.env.local`.

## Develop

```bash
pnpm install
cp .env.example .env.local        # fill in values
cp .dev.vars.example .dev.vars    # fill in values
pnpm db:migrate:local             # apply migrations to local D1
pnpm dev                          # http://localhost:3000
```

`/admin` is accessible without authentication in local dev (Access bypass is active).

## Deploy

```bash
pnpm deploy   # runs pnpm build && wrangler deploy
```

Ensure all production env vars are set (`wrangler.jsonc` vars + `wrangler secret put`) before deploying.
