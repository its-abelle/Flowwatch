# Execution verification

Implementation environment: Node.js 20.20.2; local PostgreSQL 18.6 binaries; network and socket syscalls restricted. Docker Compose is supplied for ordinary local setup (PostgreSQL 17).

## Original implementation checks

- Original run: **12 unit tests and 20 PostgreSQL acceptance tests passed**. Type checking and the production build passed; all six application routes were generated successfully.
- The migration was applied by the PostgreSQL acceptance harness. The normal `npm run db:migrate` command was also attempted and hit the socket restriction described below.
- Orca's official deployment and `swap` / `swap_v2` instruction layouts were inspected through web access on November 28, 2026. Source links are in the README and dashboard.
- Unit tests execute directly using Node's test API and the tsx import hook. They exercise instruction recognition, CPI scope, vault movements, ambiguity, unresolved ownership, transfer identities, role effects, and exact integer formatting. Parser inputs are synthetic test data, never cached as genuine evidence.
- The real SQL migration and detector acceptance tests execute against PostgreSQL single-user mode, which avoids socket binding. This is PostgreSQL, not a JavaScript emulation. Normal development/integration tests use the `pg` driver against Docker PostgreSQL.
- All four demonstration datasets were also replayed and persisted in the temporary PostgreSQL cluster: A/D had no cases, B had one standard-priority 4,800 demo USDC case, and C had one lower-priority 4,800 demo USDC case, each with six deposits and customers.

## Reproduction notes

- The original importer compared the RPC genesis hash to a 32-character prefix. The corrected importer checks the complete mainnet hash. The external review reports a finalized swap at slot 474885305, outer instruction 2 / inner instruction 3, with 16,278,054 wrapped SOL base units in and 4,738,179 JUP base units out. The README includes the signature and import command. This session could not independently retrieve the transaction because public RPC DNS failed.
- npm registry DNS is also unavailable. The initial lockfile omitted platform-specific optional dependencies. It has been repaired using complete cached npm lock metadata, including Sharp's full optional dependency closure and both required fsevents versions. `npm ci --dry-run --offline --ignore-scripts` passes in an isolated directory with no installed packages, and `npm ci --offline --ignore-scripts` successfully installs 52 packages there. A standard install proceeds past lock validation but this sandbox rejects esbuild's postinstall `spawnSync` with EPERM; install-script verification requires an unrestricted terminal.
- `docker ps` reports **permission denied** on `/var/run/docker.sock`.
- Starting local PostgreSQL over TCP fails with **Operation not permitted**; a Unix socket also fails with **Operation not permitted**. Browser E2E cannot start its localhost web server here. Its Playwright test is provided for a normal workstation.
- Compose defaults to localhost port 5433. This workstation overrides it to 55432 in the local `.env`. The external reviewer reports a successful browser run with a dedicated server and database. Playwright now starts its own server on port 3001 using the configured database.

Next 16.4.6 includes `experimental.useTypeScriptCli` in its configuration schema. This checkout uses the compiler API because removing that setting caused the sandbox build to fail reading TypeScript's `--showConfig` output. Type checking remains enabled.

To reproduce SQL acceptance tests without sockets on a machine with PostgreSQL binaries:

```bash
/usr/lib/postgresql/18/bin/initdb -D /tmp/flowwatch-pg -A trust -U flowwatch
printf 'CREATE DATABASE flowwatch;\n' | /usr/lib/postgresql/18/bin/postgres --single -D /tmp/flowwatch-pg template1
PG_SINGLE_DATA=/tmp/flowwatch-pg npm run test:integration
```

`PG_BINARY` can select another PostgreSQL binary. The adapter in `tests/single-user.ts` is test-only. Do not run a server and single-user mode on the same data directory simultaneously. Normal judges should use Docker Compose and `npm run test:integration`.
