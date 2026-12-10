# BISZMUN

## !!!! IMPORTANT !!!! DO NOT UNDER ANY CIRCUMSTANCE PUBLIC THIS REPOSITORY. CONTAINS FACIAL COPYRIGHTED PHOTOS

### Edit Nov 9, 2026: Images are safely removed and now this repo can be public

Two independent Next.js apps in a Bun workspace:

| Workspace | Purpose | Local address |
| --- | --- | --- |
| `apps/showcase` | Conference homepage and participant wiki | http://localhost:3372 |
| `apps/platform` | My BISZMUN participant platform | http://localhost:3373 |
| `packages/design` | Shared CSS, font files, emblem assets, and design reference | — |

Each app owns its components and behavior. Only design definitions and assets
are shared; neither app imports components from the other.

Install dependencies:

Both apps use the registered Bun link for `@basis/schema`.
Run `bun link` in the schema checkout once and build its `dist` output there
with `bun run build`. No particular checkout path is required. Each app resolves
the installed link to configure Turbopack's additional root automatically.

```bash
bun install
```

Start both development servers with one command:

```bash
npm run dev
```

Stopping this command stops both apps. To run one app instead, use
`npm run dev:showcase` or `npm run dev:platform`. Both apps use fixed ports;
free the required port before starting them. Development and production scripts
bind to `localhost` only. The launcher prints a warning if `--hostname` is
overridden with a network address (including `0.0.0.0` or `::`).

Bun users can use `bun run dev`, `bun run dev:showcase`, and
`bun run dev:platform`. Root scripts enter the app directory before running its
script, so Bun's command rewriting cannot relaunch the root script. The same
applies to `bun run build`, `bun run typecheck`, and `bun run start`.

Check types, build both apps, and run both production servers:

```bash
npm run typecheck
npm run build
npm start
```

Individual builds are available with `npm run build --workspace=apps/showcase`
and `npm run build --workspace=apps/platform`. Each app keeps its own `.next`
output. Install dependencies with Bun; `bun.lock` is the dependency lockfile.

Configuration belongs in the relevant app's `.env` or `.env.local`; copy its `.env.example`
as a starting point. Showcase reads `YAML_SOURCE_EVENTS`, falling back to its own
`EVENTS.yml`. `NEXT_PUBLIC_PLATFORM_URL` defaults to port 3373 in development and
`https://my.biszmun.org` in production. Public URL settings are included at build time.

The platform signs in directly through Basis Auth from the guest menu. There is no standalone login page. Its backend requires Node.js 24 or newer.

The root URL redirects to `/overview`. Signed-in users get a dashboard with
Overview (`/overview`), Registration (`/forms/registration`), and Application
(`/forms/application`). Overview shows a development notice; each form tab lists
its open forms in deadline order. `/applications` redirects permanently (301) to
`/forms/registration`.
Both pages remain visible to guests; sign-in is available in the header. The
header provides notifications, the Basis profile picture, and a sign-out
dropdown. On small screens, sidebar links become a horizontal navigation row.

## Platform authentication

Set the issuer, client ID, client secret, resource and scopes in
`apps/platform/.env`. The issuer is `https://auth.bisz.dev`, the resource is
`urn:basis:api:mun`, and scopes are `openid profile email offline_access mun.access`.
The checked-in `.env.example` lists the configuration without credentials.

Register the exact callback URI for each environment:

- Local: `http://localhost:3373/api/auth/callback` (`APP_URL=http://localhost:3373`).
- Production: `https://my.biszmun.org/api/auth/callback` (`APP_URL=https://my.biszmun.org`).

| Endpoint | Behavior |
| --- | --- |
| `GET /api/auth/login` | Create a short-lived, browser-bound state/nonce/PKCE transaction and redirect to Basis Auth. |
| `GET /api/auth/callback` | Consume the transaction, exchange the code using `client_secret_basic`, validate provider tokens, set the app session cookie, and redirect to `/overview`. |
| `GET /api/auth/session` | Return `{ status, code, authenticated, user, expiresAt }`; tokens are never included. Unauthenticated requests return canonical `401 invalid_token`. |
| `POST /api/auth/refresh` | Rotate provider tokens and return current session information. |
| `GET /api/auth/picture` | Serve the signed-in user's Basis photo through the app origin; supports legacy inline photos and the issuer's picture endpoint. |
| `POST /api/auth/logout` | Delete the local session, attempt refresh-token revocation, clear cookies, and return `authenticated: false`; the frontend refreshes the current route in place. |

Refresh and logout require an `Origin` header equal to `APP_URL`'s origin.
Same-origin browser requests supply it automatically. Authentication responses
are not cached. Callback request logging is suppressed so codes do not enter
the development access log.

The app issues an HTTP-only, SameSite=Lax JWT cookie with a fixed 60-minute
lifetime. HTTPS uses Secure, host-only cookies. Provider JWTs retain their actual
expiry; expiring tokens refresh on the server without extending the app session.
Backchannel registration and callbacks are deferred. Global provider logout is
therefore observed when a token expires or a refresh grant is rejected.

Backend storage uses one PostgreSQL database for both apps. Set `DATABASE_URL`
in each app's `.env`; locally it is `postgresql://mun:mun@localhost:5432/mun`.
Run `npm run db:migrate` before starting the apps on a new database. The schema
is idempotent and uses ordinary PostgreSQL tables and binary image columns.
There is no runtime SQLite or JSON-file data store. Form definitions use the
explicit RAM cache described below; persistent backend data remains in PostgreSQL.

Provider tokens and pending PKCE values stay encrypted with AES-256-GCM;
session identifiers are hashed. Keep `AUTH_SESSION_SECRET` stable and private,
and use the same database and key across platform processes. Refresh ownership
is claimed atomically in PostgreSQL so concurrent requests cannot reuse a
consumed refresh token. Discovery/JWKS documents and validated remote showcase
assets are also held in PostgreSQL rather than process memory.

The profile endpoint verifies the local one-hour app session without a provider
refresh or token-validation round trip. It stores Basis image bytes in PostgreSQL,
reuses them for an hour (or until the supplied image link changes), and serializes
concurrent downloads. An existing image can still be served if a later provider
fetch fails. Signed-out requests cannot access these images. Frontend appearance
preferences remain client-side and are unchanged by the backend migration.

Run backend tests from `apps/platform` with `bun run test`. They use a local
mock OIDC provider and an isolated PostgreSQL schema, covering token validation,
callback replay, refresh races, encryption, cookies, CSRF, logout, and image
storage. Set `TEST_DATABASE_URL` to use a different test database; otherwise they
use the local `mun` database and remove their temporary schema when finished.

Both apps write server errors to stderr as JSON lines with `event: "server_error"`.
Handled 5XX responses include the HTTP status, request method and path, error code,
and original stack and causes. Uncaught rendering and request errors also include
the Next.js route context and error digest when available. Request query strings,
headers, cookies, and bodies are omitted. These logs appear in the terminal running
`npm run dev` or `npm start`, including in production.


Application definitions now come entirely from a UUID-keyed JSON catalog; the
old PostgreSQL application registry is removed by `npm run db:migrate`. Draft answers and submission status are stored in PostgreSQL. The catalog shape is:

```ts
Record<UUID, {
  title: string;
  brief: string;
  description: string; // Markdown rendered on the detail page
  type: "registration" | "application"; // Former category 1 / 2, respectively
  eligibility: null | "member"; // Omitted/null: everyone; member: Basis login required
  resubmit: boolean;   // Defaults to false; true allows undo and re-edit while open
  review: "standard" | "rolling"; // Defaults to standard; rolling shows a review alert
  alert?: string | null; // Optional message above the rolling-review alert; empty hides it
  open: number;       // Unix seconds, inclusive
  close: number;      // Unix seconds, exclusive
  questions: Question[]; // stable id/title; text, number, multiple, radio, or multiselect
}>
```

Questions may include optional plain-text `description` (directly below the title)
and `extra` (after the input). Both are associated with the input for assistive
technology. Existing questions without these fields continue to work.

Text questions can set `component: "Textarea"` for long answers. Text and repeated
inputs support optional positive-integer `maxLength`, with an inside-right
remaining-character counter and server-side validation. Word count suggestions in the chair
application remain guidance, not enforced character limits. `multiple` stores
repeatable text entries with Add new and per-row trash controls. `radio` and
`multiselect` require string `options`; multiselect can set `maxSelections`.
Array answers use PostgreSQL `text[]`, and removed fields keep their saved answers.

Text questions can set `component: "MappedInput"` and optional `placeTypes` (up to
five Google Places primary types). Form 1's School Name uses `school`,
`primary_school`, and `secondary_school`. The focused field opens a suggestions
popup with 300ms debouncing, keyboard selection, and Google Maps attribution.
Selections are saved as text through the existing draft flow; manual entry also works.
Set the server-only `GOOGLE_PLACES_API_KEY` in `apps/platform/.env` to a key with
Places API (New) enabled. The same-origin `/api/forms/<uuid>/places/<fieldId>`
POST endpoint accepts `{ "query": "..." }`, requires an editable owned draft,
and derives filters from the form JSON. Search results are not cached or stored.

Additional form and question fields are preserved. The server RAM cache holds
the last valid catalog and checks every minute whether its ten-minute refresh
interval has elapsed. Refreshes run in the background while requests keep using
the existing catalog. Failed or invalid refreshes are logged and retried after
one minute; a successful refresh replaces the catalog, including removals.
The server loads and validates the catalog during startup before accepting requests;
startup failures are logged and prevent the server from becoming ready. Production
builds skip this preload. Concurrent loads are coalesced.
The cache is per server process and is cleared by a restart. No form JSON is
written to PostgreSQL or a local JSON file.
Remote catalog requests have a ten-second deadline, including response-body reads.
Failures retain the source URL without its query string and the original cause in server logs.
Development bypasses the RAM cache entirely and loads the configured local or
assets source on every lookup. Next development HMR fetch caching is disabled.

Settings and forms have independent source switches in `apps/platform/.env`:

| Setting | Local mode (default) | Remote mode |
| --- | --- | --- |
| `SETTINGS_SYNC` | Read platform `SETTINGS.yml` | Fetch `YAML_SOURCE_SETTINGS` |
| `FORMS_SYNC` | Read root `forms.snapshot.json` | Fetch `JSON_SOURCE_FORMS` |

Both remote URLs must use HTTPS on `assets.bisz.dev`. Settings follow the
showcase EVENTS behavior: validated data in PostgreSQL, five-minute checks,
conditional requests, last-known-good data, and local fallback. `SETTINGS.yml`'s
`forms` section maps `registration` and `application` to labels and `form`/`star` icons.
Remote form catalogs and settings must use these string keys as well.

The local demos are **Form 1** (registration, deadline December 15, 2026) and **Chair
Application** (application, deadline December 31, 2026), using the original opening instant.
Application dates are authored in UTC; deadlines are displayed in English using
the browser's timezone. Existing instants are
preserved: the demo opening is October 31, 2026 at 16:00 UTC, and deadlines are
December 15 and December 31 at 15:59 UTC.
Only currently open forms appear in the list, with the soonest deadline first.
Form 1 demonstrates `resubmit: true`; Chair Application uses `resubmit: false`.
The local catalog is the root `forms.snapshot.json`; edit it directly and reload
the page in development. UUID constants remain in `app/lib/applications/demo.ts`. Cards open a detail page
with a safely rendered Markdown description, deadline, and draft status.

Browser detail and fill URLs use `/forms/<uuid>` and `/forms/<uuid>/fill` for both
types. Old `/applications/<uuid>` links (including fill links) redirect with 301;
legacy POST actions and API requests use 308 to preserve the request body.

### Guest drafts

- `/forms/<uuid>` shows details and Start/Resume, or View draft when closed.
- `POST /forms/<uuid>/start` creates or reuses an In progress draft and
  returns **302** to `/forms/<uuid>/fill`. GET does not create a new draft.
- The fill page shows saved times in the browser timezone without a timezone
  suffix. Failed saves replace that status with a red "Unable to save…" message.
  Async action buttons disable and show a spinner while pending; labels stay
  unchanged and reduced-motion preferences are respected.
- The fill page hydrates the guest's saved answers, autosaves after an 800ms
  typing pause, and offers Save draft. Back/internal links and other form navigations wait for pending saves;
  failed saves keep the entered values available for retry. Browser unload warns
  while there are unsaved changes. No draft answers are written to localStorage.
- The editor places Submit alongside Save draft and uses the same confirmation
  modal as the application overview. Zod validates fields in the browser, with
  red field highlights and sans-serif error messages. Pending changes must save
  successfully before the submission API is called. The backend validates again.
  `POST /api/forms/<uuid>/submit` accepts JSON `{ "confirm": true }`, validates the current
  required fields, and marks the application submitted with a UTC timestamp.
  It returns the canonical JSON response with `draft`, without a redirect. The
  modal shows errors in place and refreshes page state on success through the
  shared loading controller. Submitted answers are read-only; repeated submissions preserve the timestamp.
- `POST /forms/<uuid>/undo` reopens a submission only when `resubmit: true`
  and the form is still open. Both actions require the app Origin and use the
  same user-first/browser-fallback ownership checks as draft saving.
- `GET /api/forms/<uuid>/draft` returns the draft, answers, and read-only state.
- `PATCH /api/forms/<uuid>/draft` accepts `{ answers: [{ fieldId, type, value }] }`
  and returns `savedAt`. Values are text, finite numbers, or null for clearing;
  required fields may remain incomplete in drafts. Writes require the app Origin.

Guest cookies contain random 32-byte tokens; PostgreSQL stores only their hashes.
They are HttpOnly, SameSite=Lax, host-only, and Secure on HTTPS, lasting 30 days
and renewed on Start/Resume and draft API requests. Basis sign-in/out does not
change the guest identity. Signed-in users are looked up by their Basis user ID first, even without a valid
guest cookie. If they have no account draft, a matching unclaimed browser draft
is linked to their account. A draft owned by another account is never claimed.
Anonymous visitors still need a valid guest cookie. Expired sessions and their
draft data are not automatically deleted.

`guest_sessions`, `application_drafts`, and `draft_answers` hold the guest state.
There is one draft per guest/form UUID and, when linked, per Basis user/form UUID.
Account drafts take precedence over a different draft in the current browser;
the other draft and its answers are preserved. Answer rows are keyed by draft, stable
field ID, and field type. Saving is a patch, so removing a field never deletes its
answers. Changes from an older open editor are preserved even if that field has
been removed. Reintroducing its ID/type restores the saved value; changing its
type retains the old value separately. Closed applications block starts and saves,
but existing guests can view their saved drafts read-only. All API timestamps
use UTC ISO strings. Question IDs must be unique within a form.

The dashboard footer includes conference links and the client-side appearance
selector. Set `NEXT_PUBLIC_SHOWCASE_URL` in the platform environment when its
showcase origin differs from `http://localhost:3372`.

## Design and error conventions

Both apps import `@biszmun/design/main.css` and load the same local font assets.
See [the design reference](packages/design/THEME.md) for the shared standards.
Implement components inside each app rather than adding them to the design
package. Tailwind scans each app's own source files.

Both apps use the Basis `{ status, code, error, error_description }` envelope.
Their separate 404, route-error, and root-layout-error components use the
schema-provided error renderer. Unexpected failures expose a generic 500
description; showcase remote asset failures retain the last validated value.

Deployment configuration has not been expanded for the platform. The existing
GitHub Pages workflow targets showcase; its static export requirements remain
separate from the local Next.js servers.
