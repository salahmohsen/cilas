# Production and previews

The `CI` workflow runs on pull requests and pushes to `main`. It checks dependency
advisories, TypeScript, ESLint, unit tests, and a production build in Chromium.
The browser tests cover English and Arabic homepages, contact, study, events, and
login. A disposable Postgres database supplies the current schema and a contact
form. No production credentials are used by the test jobs.

Client Components read public settings from `src/env.client.ts`. ESLint rejects
direct imports of `@/env` in files marked `use client`. The environment regression
tests also exercise production browser imports and production storage validation.

Dokploy's automatic production deployment is disabled. After both CI jobs pass
on `main`, the deployment job checks that the tested commit is still the current
head and calls Dokploy. `DOKPLOY_URL` and a separate `DOKPLOY_API_KEY` are stored
as GitHub Actions secrets. The CI key created on 2026-10-29 expires after one year.
Manual deployments in Dokploy remain available to operators.

GitHub branch protection is unavailable for this private repository on its
current plan. CI gates production deployments, but does not prevent a maintainer
from merging a failing pull request or deploying manually.

The Docker build gets only one real secret: `DATABASE_URL`, held in Dokploy's
"Build-time Secrets" (a BuildKit secret mount, used by the migration and
`pnpm run build` steps). Dokploy's "Build-time Arguments" hold only non-secret
and `NEXT_PUBLIC_*` values, because build arguments show in `ps` and in the
image metadata. `PAYLOAD_SECRET`, the R2 keys and `TYPESENSE_API_KEY` are
runtime-only: the build uses fixed placeholders. Never add them as build
arguments.

Both runtime and Docker build settings use `R2_REGION=auto`. The public origin is
`https://cilas.salahmohsen.com` in production. Preview runtime and build settings
use `https://${{DOKPLOY_DEPLOY_URL}}`, which Dokploy expands to each generated host.

Previews use `*.salahmohsen.com`. Cloudflare terminates public HTTPS and forwards
the Tunnel connection to Traefik over HTTP. Keep Dokploy's preview HTTPS toggle
off and its certificate provider set to `none` for this topology. Do not enable
Let's Encrypt on the internal HTTP route.

Preview email delivery, Google OAuth, Turnstile, and server-side search indexing
are disabled. Private search keys are absent. Public search can still use its
existing read-only browser key. Preview builds set `RUN_DATABASE_MIGRATIONS=false`;
production builds keep it true. Preview data is **not isolated**: the existing
database and media bucket remain shared with production. Preview mutations can
affect those shared resources. Use trusted branches;
separate databases and storage credentials are required for data isolation.

Run the production smoke check locally against a disposable database:

```sh
. ./scripts/smoke-test-env.sh
NODE_ENV=development pnpm exec tsx scripts/bootstrap-smoke.ts
pnpm build
pnpm test:production
```

The fixture script refuses any database URL other than `cilas_ci` on localhost
port 55440. Use Node 22, matching CI and the deployment image. Give it a separate
Postgres service so concurrent development builds cannot exhaust its connections.

## Connecting Claude and ChatGPT

Administrators connect Claude or ChatGPT to the admin with OAuth
(`src/plugins/mcp`). The guide an admin reads is at `/admin/ai-access`.

Set this **runtime** variable in Dokploy, on production and on every preview:

| Variable               | Value                                    | Notes                                                                                                         |
| ---------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `PMOAUTH_TOKEN_PEPPER` | 32 or more characters, from a generator. | Generate once with `openssl rand -hex 32`. Keep it; a new value ends every connection (people connect again). |

A production server refuses to start without it (`src/instrumentation.ts`). A build, the
Docker build stage and `payload migrate` need no value: they load the
configuration but never make a token, and use a placeholder. Do not pass it as a
build argument.

The OAuth issuer is the public site address, `NEXT_PUBLIC_SERVER_URL`. It must be
`https://` in production. The address an admin pastes into Claude or ChatGPT is
`<NEXT_PUBLIC_SERVER_URL>/api/mcp`.

Only the callbacks in `src/plugins/mcp/assistants.ts` may register. Add an
assistant there, not in the plugin.

Check the flow against a running server and a disposable database (it makes and
removes a few accounts, and refuses any database that is not on localhost):

```sh
DATABASE_URL=postgres://…@localhost:5433/<disposable> pnpm dev
DATABASE_URL=postgres://…@localhost:5433/<disposable> pnpm tsx scripts/mcp-oauth-flow.ts
```
