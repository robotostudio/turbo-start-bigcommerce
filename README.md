# Turbo Start BigCommerce

A headless commerce starter: BigCommerce, Sanity, and Next.js 16 in a Turborepo monorepo. Visual editing, generated types, and a page builder your content team can actually use.

**[Live demo →](https://bigcommerce.robotostudio.com)** — the storefront in this repo, running against a BigCommerce sandbox and the seeded Sanity dataset.

Built by [Roboto Studio](https://robotostudio.com).

[![Node.js](https://img.shields.io/badge/node-%3E%3D24-brightgreen)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-11.24-orange)](https://pnpm.io/)
[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org/)
[![Sanity](https://img.shields.io/badge/Sanity-v5-red)](https://www.sanity.io/)
[![BigCommerce](https://img.shields.io/badge/BigCommerce-GraphQL%20Storefront-blue)](https://developer.bigcommerce.com/docs/storefront/graphql)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

## Features

- **Turborepo monorepo** with shared packages and one `pnpm dev` to run everything
- **Next.js 16 App Router** with React Server Components, the React Compiler, Turbopack, and dynamic OG images
- **Sanity Studio v6** with visual editing, live preview, a page builder, and auto-redirects when a slug changes
- **BigCommerce GraphQL Storefront API** for products, categories, cart, and search
- **Types end to end** — generated Sanity types, Zod-validated env, strict TypeScript
- **Tailwind CSS v4** with CSS-first config, OKLCH tokens, dark mode, and Shadcn components
- **SEO** — dynamic metadata, OG images, sitemap, JSON-LD

It also builds with no store and no CMS attached. Every content fetch degrades to its empty state and warns rather than failing, so you can clone this and run `pnpm build` before you have signed up for anything.

## Architecture

### Data flow

```
BigCommerce (products, categories, cart)
    ↕ GraphQL Storefront API
Next.js 16 (App Router, RSC)
    ↕ GROQ queries via sanityFetch()
Sanity CMS (pages, blog, navigation, SEO)
```

### Monorepo structure

```
apps/
  web/              → Next.js 16 frontend
  studio/           → Sanity Studio v6

packages/
  env/              → T3 env validation (Zod)
  sanity/           → Client, GROQ queries, live preview, generated types
  ui/               → Shadcn + Tailwind v4 primitives
  logger/           → Structured logger
  typescript-config/ → Shared TypeScript presets
```

## Prerequisites

- [Node.js](https://nodejs.org/) >= 24
- [pnpm](https://pnpm.io/) 11.24+
- A [Sanity](https://www.sanity.io/) account (free)
- A [BigCommerce](https://developer.bigcommerce.com/docs/start/sandbox) store. A free partner sandbox is enough for everything here except faceted search, which is plan-gated.

## Getting started

### 1. Clone and install

```bash
git clone https://github.com/robotostudio/turbo-start-bigcommerce.git
cd turbo-start-bigcommerce
pnpm install
```

### 2. Copy the environment files

```bash
cp apps/web/.env.example apps/web/.env.local
cp apps/studio/.env.example apps/studio/.env
```

The examples ship with dummy values that pass validation, so `pnpm build` works right now. Nothing will have content in it. Replace the values as you connect each service.

One thing to know: env validation treats a blank `KEY=` as an error, not as "unset". Delete a line rather than emptying it, or the default never fires.

### 3. Set up Sanity

1. Create a project at [sanity.io/manage](https://www.sanity.io/manage)
2. Note the project ID and the dataset name (`production` by default)
3. Under **API > Tokens**, create a read token and a write token
4. Put those four values in `apps/web/.env.local`, and the same project ID and dataset in `apps/studio/.env`

### 4. Set up BigCommerce

1. Create a store, or a free [partner sandbox](https://developer.bigcommerce.com/docs/start/sandbox)
2. In the control panel: **Settings > API accounts > Create API account**, type **V2/V3 API token**
3. Give it the `store_storefront_api` scope ("Create GraphQL Storefront API bearer tokens"), then copy the access token and the store hash out of the credentials file it hands you

That API account is only for minting. What the app actually reads is a **private** storefront token, which you mint once with the account above:

```bash
curl -X POST "https://api.bigcommerce.com/stores/{STORE_HASH}/v3/storefront/api-token-private" \
  -H "X-Auth-Token: {YOUR_API_ACCOUNT_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "channel_ids": [1],
    "expires_at": '"$(($(date +%s) + 31536000))"',
    "allowed_cors_origins": []
  }'
```

The `expires_at` above is a year out. BigCommerce documents no maximum and would happily mint an immortal token, but a dated secret you re-mint annually beats one that lives forever in a repo people fork. There is no refresh endpoint — when it expires you run the same command again. `channel_ids` is required for a private token; `1` is the default channel and matches `BIGCOMMERCE_CHANNEL_ID`.

Use a private token, not a vanilla one. Vanilla tokens (`POST /v3/storefront/api-token`) are the ones every pre-2026 tutorial shows, and BigCommerce is retiring them for server-to-server use with a hard stop on **2027-03-31**. Their CORS allowlist also caps at two origins, and this app needs three: localhost, production, and preview deployments. Private tokens are rejected outright if the request comes from a browser, which is the right shape here — every GraphQL call in this starter runs on the server.

The GraphQL schema is committed at `apps/web/src/lib/bigcommerce/schema.graphql`, so a fresh clone typechecks with no store and no credentials. Once you have your own store, `pnpm bigcommerce:schema` introspects it and rewrites that file plus the generated `graphql-env.d.ts` beside it. Nothing runs it for you: it is not wired into `dev` or `build`, so run it when the store changes shape and commit what it writes. `pnpm bigcommerce:smoke` prints the connected store's name, which is the quickest way to find out whether your token works.

### 5. Seed the demo content

```bash
pnpm seed --yes   # the whole thing
pnpm verify       # check it before you run the app
```

`pnpm seed` prints the store hash and the dataset it is about to write to, then stops. `--yes` is what makes it run, because the second of its four steps deletes every document in that dataset and the only thing standing between a typo and somebody's content is reading those two lines.

The four steps are these, and you can still run them one at a time:

```bash
pnpm seed:bigcommerce   # catalog into BigCommerce
pnpm seed:sanity        # content into Sanity — destructive, wipes the dataset
pnpm sync:bigcommerce   # catalog back out of BigCommerce, into Sanity
pnpm seed:refs --write  # point the seeded content at this store's catalog
```

The order is load-bearing in both directions. `seed:sanity` wipes the dataset, so a sync before it is thrown away; `seed:refs` needs the documents the sync writes, so it can only go last.

The last two steps are what make the demo content work on a store that is not the one it was captured from. `reference-dataset.ndjson` carries no product or category documents — it holds weak references to the ones the sync writes, and it names them by slug rather than by id, because BigCommerce mints ids per store and a product that is 183 here is 47 on your sandbox. `pnpm seed:refs` swaps each slug for the id your store handed out. Skip it and the navbar, the promo banner and the homepage's featured products render as nothing at all, with no error to say why.

`pnpm seed:bigcommerce` reads nothing live. No second storefront account, no source store to copy from. The catalog is a committed fixture — 12 products, 61 variants, 11 categories — and all 132 of its images resolve from BigCommerce's own CDN.

[apps/studio/seed/README.md](apps/studio/seed/README.md) has the full contract: what each file holds, why the references are weak, and how to regenerate either one.

`pnpm sync:bigcommerce` is a sweep you run, not something that keeps itself in step. It compares the whole catalog against what Sanity holds and writes the difference, which is the right shape for seeding and for a nightly job, and the wrong shape for reacting to a single edit. The piece that would react — a BigCommerce webhook receiver — is designed but not built, and the design is written down in [docs/sync-design.md](docs/sync-design.md): which four scopes matter, why the `hash` field is not a signature, how a delete has to soft-delete or it takes an editor's work with it. Read that before building it rather than starting over. [Known limits](#known-limits) covers what the gap between sweeps costs in the meantime.

### 6. Start developing

```bash
pnpm dev
```

The app runs on [localhost:3000](http://localhost:3000), the Studio on [localhost:3333](http://localhost:3333).

## Environment variables

### Web (`apps/web/.env.local`)

| Variable | Required | Description |
|----------|----------|-------------|
| `NEXT_PUBLIC_SANITY_PROJECT_ID` | Yes | Sanity project ID |
| `NEXT_PUBLIC_SANITY_DATASET` | Yes | Dataset name, e.g. `production` |
| `NEXT_PUBLIC_SANITY_API_VERSION` | Yes | API version date |
| `NEXT_PUBLIC_SANITY_STUDIO_URL` | Yes | Studio URL, absolute. `http://localhost:3333` in dev |
| `SANITY_API_READ_TOKEN` | Yes | Sanity token with read access |
| `SANITY_API_WRITE_TOKEN` | Yes | Sanity token with write access |
| `BIGCOMMERCE_STORE_HASH` | Yes | Store hash from the API path |
| `BIGCOMMERCE_STOREFRONT_TOKEN` | Yes | Private storefront token, minted as above |
| `BIGCOMMERCE_CHANNEL_ID` | No | Storefront channel, defaults to `1` |
| `BIGCOMMERCE_API_URL` | No | Endpoint override. Derived from the hash and channel if unset |
| `BIGCOMMERCE_PRERENDER_LIMIT` | No | How many catalog paths to prerender at build, defaults to `100`. The rest render on demand |
| `NEXT_PUBLIC_STORE_CURRENCY` | No | ISO 4217 code, defaults to `GBP` |
| `NEXT_PUBLIC_SITE_URL` | Off Vercel | Canonical origin, no trailing slash (e.g. `https://example.com`). On Vercel it is inferred; anywhere else, canonicals, OG urls and the sitemap fall back to `localhost:3000` without it. It also wins over the generated `*.vercel.app` domain |
| `SANITY_REVALIDATE_SECRET` | Yes | Shared with the Sanity webhook that publishes content changes. Without it nothing invalidates the cache and published edits never reach the site, so a build without it fails validation. See [Wiring up content revalidation](#wiring-up-content-revalidation) |
| `BIGCOMMERCE_ADMIN_TOKEN` | Yes | Admin API token, `Information & Settings` scope. Reads `/v3/hooks`; the storefront token cannot. Same value as `packages/sanity-sync/.env` |
| `BIGCOMMERCE_WEBHOOK_DESTINATION` | Yes | The URL the catalog webhooks are registered against. Compared character for character. See [Watching the catalog webhooks](#watching-the-catalog-webhooks) |
| `CRON_SECRET` | Yes | Vercel sends it as a bearer token on every cron run. `openssl rand -hex 24` |
| `HOOK_HEALTH_ALERT_WEBHOOK_URL` | No | Slack-style incoming webhook, takes `{"text": "..."}`. Without it a dead hook is a red cron run and a log line, nothing more |

### Studio (`apps/studio/.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `SANITY_STUDIO_PROJECT_ID` | Yes | Same project ID as web |
| `SANITY_STUDIO_DATASET` | Yes | Same dataset as web |
| `SANITY_STUDIO_TITLE` | No | Display title |
| `SANITY_STUDIO_PRESENTATION_URL` | Prod | Frontend URL for live preview. Falls back to `localhost:3000` in dev |
| `SANITY_STUDIO_PRODUCTION_HOSTNAME` | Deploy | Hostname for the deployed Studio |
| `SANITY_STUDIO_API_VERSION` | No | Sanity API version |
| `SANITY_API_WRITE_TOKEN` | No | Match the web value. Not needed to build |
| `BIGCOMMERCE_STORE_HASH` | Seeds | Same hash as web. Only for the seed and sync scripts |
| `BIGCOMMERCE_ADMIN_TOKEN` | Seeds | API account token with catalog write scopes, only for the seed and sync scripts |

## Commands

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start everything (web on :3000, studio on :3333) |
| `pnpm dev:web` | Next.js only |
| `pnpm dev:studio` | Sanity Studio only |
| `pnpm build` | Build both apps |
| `pnpm lint` | Lint with Biome |
| `pnpm format` | Format with Biome |
| `pnpm check-types` | Typecheck every package |
| `pnpm test` | Run the Vitest suite |
| `pnpm check-refs` | Scan for conversion leftovers and live-system identifiers |
| `pnpm seed --yes` | All four seed steps in order. Prints its targets and stops without `--yes` |
| `pnpm verify` | Check credentials, the channel, and that the catalog and the content agree |
| `pnpm seed:bigcommerce` | Load the committed catalog fixture into your store |
| `pnpm seed:sanity` | Import the demo content. Wipes the target dataset first |
| `pnpm sync:bigcommerce` | Mirror the catalog into Sanity. Run it after both seeds |
| `pnpm seed:refs` | Repoint the seeded content at this store's catalog ids. Dry run without `--write` |
| `pnpm bigcommerce:schema` | Re-introspect your own store and rewrite the committed GraphQL schema |
| `pnpm bigcommerce:smoke` | Print the connected BigCommerce store's name |

## CI

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`. It copies the example env files, then runs lint, typecheck, build, tests, and `check-refs`. No secrets involved, which is the point: if the examples drift out of sync with the env schema, the build fails and says so.

`check-refs` has two lists. Live-system identifiers fail hard: nothing that belongs to a real project (a project ID, a store hash, a deploy hostname) may appear as a literal, and no script may fall back to one. A half-configured contributor should get an error, not silent access to somebody else's production data.

The second list catches leftovers from the platform this starter was ported off. Those still warn rather than fail while the last of them are cleared. The planning and research documents are exempt by pathspec: they are the record of how the port was decided, and rewriting history to satisfy a grep would be the wrong trade. The gate goes strict once shipping code is clear.

## Deployment

### Next.js on Vercel

1. Push to GitHub
2. Create a Vercel project pointed at the repo
3. Set the root directory to `apps/web`
4. Add the web environment variables
5. Deploy

### Wiring up content revalidation

**Do this before you call a deployment finished.** Without it, editors publish into a void: the Content
Lake takes the change instantly and the deployed site keeps serving the old page indefinitely.

`sanityFetch` caches every Sanity read with `revalidate: false` in production and tags it `sanity`, so
nothing expires on a timer — a named tag has to be invalidated. `/api/revalidate` does that, and a Sanity
webhook is what calls it. This is not a freshness optimisation you can defer. With no webhook wired,
Sanity content on a statically generated route is never refreshed rather than slowly refreshed, and
`export const revalidate` will not save you: it re-runs the render without touching the Data Cache the
read comes from.

Catalog data behaves differently, which is what makes a half-stale page so confusing. BigCommerce reads
are POSTs and Next never serves a POST from the fetch cache, so products and categories refresh on their
own schedule. A hidden product can therefore disappear from the site within one regeneration window
while a page edit published minutes earlier is still nowhere to be seen. Same page, two caches, one of
which nobody invalidated. [CONTRIBUTING.md](CONTRIBUTING.md#build-from-a-cold-cache) has the build-time
half of this and the command that gives you a genuinely clean build.

1. Generate a secret and add it to the deployment as `SANITY_REVALIDATE_SECRET`:

   ```bash
   openssl rand -hex 24
   ```

2. In [sanity.io/manage](https://sanity.io/manage) → your project → **API** → **Webhooks**, create one:

   | Field | Value |
   |-------|-------|
   | URL | `https://your-site.com/api/revalidate` |
   | Dataset | the one the site reads, e.g. `production` |
   | Trigger on | Create, Update, Delete |
   | Filter | `!(_id in path("drafts.**"))` |
   | Projection | `{_id, _type}` |
   | HTTP method | `POST` |
   | API version | `v2025-05-08` |
   | Secret | the value from step 1 |

   The filter keeps drafts from firing the hook — they cannot affect a published page, and every
   keystroke in the Studio saves a draft. The projection is only used for the log line; the route
   revalidates the same tag whatever the payload says, so keep it small.

3. Publish something and reload the page. It should change on the first request.

The route rejects anything without a valid signature, so a mismatched secret shows up as `401`s in the
Sanity webhook log rather than as silent staleness. An absent one never gets that far: the secret is
required like the Sanity tokens, so a build without it fails env validation wherever it runs.

One deliberate limitation: the `sanity` tag is invalidated wholesale, because Sanity's sync tags are
content hashes rather than document ids and a webhook payload cannot be mapped to them. One publish
therefore refreshes all Sanity-backed content, not just the document that changed. For per-route
precision, give the route's own `sanityFetch` call an extra tag and invalidate that instead.

### Watching the catalog webhooks

BigCommerce retries a failing endpoint for about 48 hours of cumulative failure, then switches the hook
off and emails whoever owns the API account. From that moment the catalog stops reaching Sanity and
nothing raises an error: the receiver is never called, so it cannot log, and the site serves whatever the
last delivery wrote. `/api/bigcommerce/hook-health` is what notices. A daily cron, declared in
`apps/web/vercel.json`, lists the store's hooks and compares them against the nine scopes the sync needs.

Two things it catches: a hook that exists but has been deactivated, and a hook that has gone missing.
Both look identical from the app, which is to say they look like nothing at all.

Set `BIGCOMMERCE_WEBHOOK_DESTINATION` to the exact URL the hooks were registered against. Hooks are
matched on that URL, not on scope alone, because a developer's tunnel registers the same nine scopes
against the same store; without the match, a tunnel that happens to be running would stand in for
production and the check would pass while production was dark.

The route answers `200` when all nine are live and `500` otherwise, so the run turns red in the Vercel
dashboard. That is a row somebody has to go and look at, which is why `HOOK_HEALTH_ALERT_WEBHOOK_URL`
exists — set it to a Slack incoming webhook and the alert arrives somewhere a person already is.

It alerts and does not re-arm. Flipping `is_active` back on is one PUT away, and it hides the problem:
a hook that a real outage killed will fail its way back to deactivated over the next 48 hours, and by
then it looks like it healed itself. A hook that has been deleted cannot be re-armed at all — recreating
it means re-supplying the shared secret it authenticates with, which is registration, not repair.

Daily is the cadence, so a day is also the worst case for how long a dead hook goes unnoticed. No poll
can do better than notice after the fact: `is_active` only flips at the end of the retry ladder, and
until then the hook looks fine. If a tighter window is worth the invocations, change the `schedule` in
`apps/web/vercel.json`. Vercel's Hobby plan allows one cron run a day.

### Sanity Studio

```bash
cd apps/studio
npx sanity deploy
```

There is no deploy workflow in this repo. The one inherited from upstream fired on every branch and needed five secrets that no fork has, so it went. Add your own if you want automatic Studio deploys.

## Customization

### Adding a page builder block

1. Create a schema in `apps/studio/schemaTypes/blocks/`
2. Register it in `apps/studio/schemaTypes/blocks/index.ts`
3. Add a GROQ fragment in `packages/sanity/src/query.ts` and include it in `pageBuilderFragment`
4. Regenerate types: `pnpm --filter studio type`
5. Create the React component in `apps/web/src/components/sections/`
6. Register it in `BLOCK_COMPONENTS` in `apps/web/src/components/pagebuilder.tsx`
7. Add the type to `PageBuilderBlockTypes` in `apps/web/src/types.ts`
8. If the block carries structured data, add a case to `apps/web/src/components/page-builder-json-ld.tsx` rather than emitting a `<script type="application/ld+json">` from the block itself — the page builder is a client component, and a hard-coded script `id` collides when an editor uses the block twice

### Extending Sanity schemas

Document types live in `apps/studio/schemaTypes/documents/`, objects in `apps/studio/schemaTypes/objects/`. Register new types in `apps/studio/schemaTypes/index.ts`, then run `pnpm --filter studio type`.

### Adding Shadcn components

`npx shadcn add <name>` into `packages/ui`, then import via `@workspace/ui/components/<name>`. Unused primitives were stripped from this fork, so expect to add a few back.

## Known limits

Three things behave in ways that look like bugs and are not. The first was measured against a live store; the other two are read off this codebase's own behaviour and BigCommerce's documented settings, and are called out because nothing in the code will warn you about either.

### Faceted search is on the plan, not in the code

On a store without BigCommerce's Product Filtering feature, `searchProducts.filters` comes back as an **empty list with HTTP 200 and no `errors` key**, while products load normally. A free partner sandbox is one such store, and so is any plan below the tier that includes filtering.

The empty list is the whole problem: it is byte-identical to "this query matched no facets". Nothing in the payload distinguishes a capability the store does not have from a search that legitimately had nothing to narrow by. The one thing that does is `site.settings.search.productFilteringEnabled`, which the storefront reads and branches on:

| `productFilteringEnabled` | Facets returned | What renders |
|---|---|---|
| `false` | `[]` | "Filters are unavailable for this store." |
| `true` | `[]` | "No filters match these products." |
| `true` | some | The facet controls |

Two further things are worth knowing before you conclude the code is broken. The store's own admin will happily show facets configured and enabled while this flag still reads `false` — the flag tracks the plan, not the configuration. And `hideOutOfStock`, `rating` and `productAttributes` are **accepted and silently ignored** on a plan without filtering: same request, same response, same product count. `price` is the exception — it still narrows server-side with the flag off, measured on the sandbox at 5 results down to 4 for a `maxPrice` of 200 — which is why it is the one filter this storefront can demonstrate on a free plan.

### A deleted product stays linkable until the next sweep

Deleting a product in BigCommerce does not reach Sanity on its own. `pnpm sync:bigcommerce` soft-deletes it — flags `store.isDeleted` on the synced document, which every storefront query filters on — but only when you run the sweep. Until then, a page-builder block still references a live-looking document and the link it renders 404s.

That window is as long as the gap between your sweeps, which for a fork that never schedules one is forever. A nightly sweep bounds it to a day; the [webhook receiver](docs/sync-design.md) would bound it to seconds. Neither is wired here.

The sweep never hard-deletes, and that is deliberate: a synced document carries editor-owned fields alongside the `store` subtree, and removing the document takes an editor's copy and images with it.

### Renaming a product depends on a BigCommerce setting nobody looks at

Product and category URLs resolve through `site.route(...)` with `redirectBehavior: FOLLOW`, so a renamed slug keeps working because BigCommerce creates a 301 for the old path and this storefront follows it.

That is a store setting. A merchant who turns automatic redirects off gets no 301, `site.route` resolves nothing, and every existing link to the old slug 404s — including ones already indexed and ones sitting in a Sanity block. Nothing in this codebase can detect or compensate for it. If renames matter, confirm the setting is on before shipping.

## Hiding a product

Setting `is_visible: false` on a BigCommerce product takes it out of the storefront catalog. Two things it does not do are worth knowing before a client asks.

Everything below was measured against a live store on 8 August 2026 — one product, hidden and then restored, `is_visible` only. Channel assignment is a separate switch and was not touched.

### Hiding does not stop a product being bought

A cart that already holds the product keeps it. The line stays priced, `createCartRedirectUrls` still mints a checkout URL, that URL still redirects into BigCommerce's checkout, and the cart still reads back at its full total. Hiding takes a product out of the catalog. It does not invalidate carts that already hold it, at any layer.

That is BigCommerce's behaviour, not this starter's, and this storefront deliberately does not add a check of its own. See [Checkout does not re-check the catalog](#checkout-does-not-re-check-the-catalog).

### Hiding takes about half a minute to take effect

BigCommerce caches storefront GraphQL responses per query document, and each cached document expires on its own schedule. So a hidden product keeps appearing for a while, and different parts of the site stop showing it at different moments:

| Read | Hidden product gone after |
|------|---------------------------|
| A query the edge has never served before | ~10s |
| `site.route(path:)` — the PDP, and picked featured cards | ~20s |
| `site.product(entityId:)` and `site.products(entityIds:)` | ~30s |

Hide a product, reload, and it can still be on your storefront for up to about half a minute. One observation on one store rather than a documented SLA, but it is the right order of magnitude to expect, and it is long enough to convince you the hide did not work.

### What each surface does once it has caught up

| Surface | Behaviour |
|---------|-----------|
| `/products/[...slug]` | 404s |
| Featured Products with products picked | the product drops out and the row gets shorter |
| Featured Products with none picked | the newest-products fallback substitutes and the row stays full |
| A cart that already holds it | keeps it, priced, and checks out |

Anything the browser refetches after hydration corrects itself a beat after page load. The category grid and the Featured Products row both do. Anything only rendered on the server stays stale for its revalidate window, and ISR hands the stale copy to the first visitor after expiry too, so that window is a floor rather than a ceiling.

### Hiding a product silently reshuffles the featured row

Which way it goes depends on something the block does not show the editor.

- **Products picked in the Studio.** Each handle is resolved on its own, and one that no longer resolves drops out. Pick four, hide one, get a three-card row.
- **No products picked.** The block falls back to the newest four products, that read re-runs against the live catalog, and whatever is next gets promoted. Pick none, hide one, get four cards containing a product nobody chose.

Neither is wrong, and neither is guessable from the published page. For dropped picks there are two places to look: the block shows a notice in preview, and the server log has a `FeaturedCards` warning naming each handle that resolved to nothing. The fallback says nothing, because nobody picked those products. Server and client agree in both cases; they call the same `featuredCards()`.

The fallback row can also show three cards for a few seconds before settling back to four. It resolves in two reads — the newest four ids, then a detail read per id — so if the detail read expires from BigCommerce's cache before the id list does, the list still names the hidden product and the detail for it comes back empty. Seen once across three attempts. If you catch it, wait and reload rather than chasing it.

### Checkout does not re-check the catalog

The storefront does not re-resolve cart lines against the catalog before minting the checkout redirect, and does not refuse a cart holding a product that has since been hidden. That is a decision rather than an oversight.

BigCommerce accepts the order. Refusing it would be a policy this storefront invents rather than one it enforces, and which orders a merchant wants is the merchant's call to make. A starter is the wrong place to make it for them.

The cost, since it is the obvious next question, is small. Cart lines carry `productEntityId`, so one batched `site.products(entityIds: [...])` covers a whole cart in a single request. It is cheap, and it is not authoritative: an entityId read still returns a hidden product for around 30 seconds after the merchant hides it, so the check narrows the window rather than closing it.

If you want the refusal, add it to `redirectToCheckout()` in `apps/web/src/app/cart/actions.ts`. Read the entityIds off the cart, batch one catalog query, and return `{ ok: false, message }` when one comes back missing. The checkout button already renders whatever message that action returns.

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Env validation fails on a variable you did set | You probably wrote `KEY=` with no value. Blank is not the same as unset. Delete the line. |
| "Module not found" | Run `pnpm install` from the root. Check the path aliases in `tsconfig.json`. |
| Sanity types out of date | `pnpm --filter studio type` |
| Build warns "Content Lake unreachable" | Your Sanity credentials are wrong or missing. The build finishes anyway with empty content, which is deliberate. |
| Visual editing does nothing | Allow third-party cookies. Check `SANITY_STUDIO_PRESENTATION_URL`. |
| Products not loading | Run `pnpm bigcommerce:smoke`. If it can't name your store, `BIGCOMMERCE_STORE_HASH` or `BIGCOMMERCE_STOREFRONT_TOKEN` is wrong, or the token has expired. |
| GraphQL rejects the token | You minted a vanilla storefront token instead of a private one, or minted it for a different channel than `BIGCOMMERCE_CHANNEL_ID`. |
| Navbar and homepage link to nothing | The last two seed steps did not run. `pnpm verify` says which one. |
| Seed script fails | `BIGCOMMERCE_ADMIN_TOKEN` is missing a catalog write scope. |
| Text looks corrupted — hundreds of invisible characters inside an eight-character nav label | That is Sanity's stega watermark, not damaged content. Leave preview mode using the bar at the bottom of the page. A browser profile can sit in preview mode from a session days ago and quietly watermark everything you test in it, so check that before you go looking at the data. |
| A published edit never appears on the deployed site | The revalidation webhook is not wired. See [Wiring up content revalidation](#wiring-up-content-revalidation) — without it the page is never refreshed, not slowly refreshed. |
| A build shipped stale content and every check passed | Next's Data Cache lives in `.next` and outlives `turbo run build --force`. Build from a cold cache: `rm -rf apps/web/.next && pnpm build`. |
| You rebuilt, the page is unchanged — or 500s with `ChunkLoadError` | The old server is still on the port, serving the build you deleted. `pkill -f "next start"` misses it: the process renames itself to `next-server (<version>)`. Kill it by port instead — `kill $(lsof -nP -iTCP:3000 -sTCP:LISTEN -t)`, unquoted so more than one PID still works — and check the new server's log for `EADDRINUSE`. |
| You hid a product and it is still on the site | Give it about half a minute. BigCommerce caches storefront GraphQL per query document and each one expires on its own schedule, so surfaces stop showing it at different moments. See [Hiding a product](#hiding-a-product). |
| You hid a product and the featured row still shows four, one of them a product you never picked | Working as built. A block with no products picked falls back to the newest four and promotes whatever is next. A block with products picked gets a shorter row instead. See [Hiding a product silently reshuffles the featured row](#hiding-a-product-silently-reshuffles-the-featured-row). |
| Redirects not applying | They are fetched from Sanity at build time. Redeploy after adding one. |
| Tailwind styles missing | Check `@import "tailwindcss"` is in your CSS entry point and the `@workspace/ui` transpile config. |

## Tech stack

| Technology | Version | Purpose |
|------------|---------|---------|
| [Next.js](https://nextjs.org/) | 16 | React framework (App Router, RSC, Turbopack) |
| [React](https://react.dev/) | 19 | UI library |
| [Sanity](https://www.sanity.io/) | 5 | Headless CMS with visual editing |
| [BigCommerce Storefront API](https://developer.bigcommerce.com/docs/storefront/graphql) | GraphQL | Commerce engine |
| [Turborepo](https://turbo.build/) | 2 | Monorepo build orchestration |
| [Tailwind CSS](https://tailwindcss.com/) | 4 | CSS framework |
| [Shadcn UI](https://ui.shadcn.com/) | — | Component primitives |
| [Biome](https://biomejs.dev/) | 2 | Linter and formatter |
| [Vitest](https://vitest.dev/) | 4 | Test runner |
| [TypeScript](https://www.typescriptlang.org/) | 5 | Type safety |
| [Zod](https://zod.dev/) | 4 | Runtime env validation |
| [pnpm](https://pnpm.io/) | 10 | Package manager |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) &copy; [Roboto Studio](https://robotostudio.com)
