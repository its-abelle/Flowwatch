# Execution verification

Implementation environment: Node.js 20.20.2; local PostgreSQL 18.6 binaries; network and socket syscalls restricted. Docker Compose is supplied for ordinary local setup (PostgreSQL 17).

## Confirmed checks

- Final run: **12 unit tests and 20 PostgreSQL acceptance tests passed**. Type checking and the production build passed; all six application routes were generated successfully.
- The migration was applied by the PostgreSQL acceptance harness. The normal `npm run db:migrate` command was also attempted and hit the socket restriction described below.
- Orca's official deployment and `swap` / `swap_v2` instruction layouts were inspected through web access on November 28, 2026. Source links are in the README and dashboard.
- Unit tests execute directly using Node's test API and the tsx import hook. They exercise instruction recognition, CPI scope, vault movements, ambiguity, unresolved ownership, transfer identities, role effects, and exact integer formatting. Parser inputs are synthetic test data, never cached as genuine evidence.
- The real SQL migration and detector acceptance tests execute against PostgreSQL single-user mode, which avoids socket binding. This is PostgreSQL, not a JavaScript emulation. Normal development/integration tests use the `pg` driver against Docker PostgreSQL.
- All four demonstration datasets were also replayed and persisted in the temporary PostgreSQL cluster: A/D had no cases, B had one standard-priority 4,800 demo USDC case, and C had one lower-priority 4,800 demo USDC case, each with six deposits and customers.

## Environmental blockers

- `curl https://api.mainnet-beta.solana.com ...` fails with **exit 6: Could not resolve host: api.mainnet-beta.solana.com**. The genuine CLI's fetch also fails. No publicly verifiable finalized transaction has been fetched in this environment. **No live signature is claimed.** The genuine integration remains visibly pending until a successful import.
- npm registry DNS is also unavailable. The initial lockfile omitted platform-specific optional dependencies. It has been repaired using complete cached npm lock metadata, including Sharp's full optional dependency closure and both required fsevents versions. `npm ci --dry-run --offline --ignore-scripts` passes in an isolated directory with no installed packages, and `npm ci --offline --ignore-scripts` successfully installs 52 packages there. A standard install proceeds past lock validation but this sandbox rejects esbuild's postinstall `spawnSync` with EPERM; install-script verification requires an unrestricted terminal.
- `docker ps` reports **permission denied** on `/var/run/docker.sock`.
- Starting local PostgreSQL over TCP fails with **Operation not permitted**; a Unix socket also fails with **Operation not permitted**. Browser E2E cannot start its localhost web server here. Its Playwright test is provided for a normal workstation.
- This sandbox rejects Node synchronous subprocess spawning used by the newer Next.js TypeScript CLI path. `experimental.useTypeScriptCli: false` uses the regular compiler API instead; TypeScript checking remains enabled. Worker counts are limited to two. The production command uses Next's Webpack build path.
- Compose's resolved host mapping is `127.0.0.1:5433` to container port 5432. A custom `FLOWWATCH_POSTGRES_PORT=5544` override was also checked. The example environment, existing local demo environment, and application fallback now use port 5433 to avoid an occupied host port 5432. Docker startup remains blocked by this session's Docker socket permissions.

To reproduce SQL acceptance tests without sockets on a machine with PostgreSQL binaries:

```bash
/usr/lib/postgresql/18/bin/initdb -D /tmp/flowwatch-pg -A trust -U flowwatch
printf 'CREATE DATABASE flowwatch;\n' | /usr/lib/postgresql/18/bin/postgres --single -D /tmp/flowwatch-pg template1
PG_SINGLE_DATA=/tmp/flowwatch-pg npm run test:integration
```

`PG_BINARY` can select another PostgreSQL binary. The adapter in `tests/single-user.ts` is test-only. Do not run a server and single-user mode on the same data directory simultaneously. Normal judges should use Docker Compose and `npm run test:integration`.
