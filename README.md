# FlowWatch

A Solana monitoring demo for a stablecoin off-ramp analyst. It asks: **did separately credited customer deposits come from wallets recently funded by one upstream wallet?** Public transfers provide evidence; private operator records explicitly supply fictional customer references. Findings are observations for review, not claims of common ownership, criminal intent, or the origin of particular deposited funds.

## Clean checkout → working demo

Requires Node.js 20.9+ (tested with 20.20.2), npm, and Docker Compose. Keep this unauthenticated demo on localhost.

```bash
npm ci
cp .env.example .env
docker compose up -d --wait
npm run db:migrate
npm run replay -- A
npm run orca:import -- --discover
npm run dev
```

Open **http://127.0.0.1:3000**. If the optional public RPC import fails, continue to `npm run dev`: the genuine page remains visibly pending and reports import errors. Do not substitute a synthetic signature. Public RPC can rate-limit or lack historical transactions; set `SOLANA_RPC_URL` to another mainnet RPC if needed. Monitoring requires no subscription, custody, wallet connection, signing key, or custom program. Optional evidence receipts add an explicit wallet-signed devnet action; see [receipt build, test and deployment instructions](docs/RECEIPTS.md).

The initial A replay starts with zero cases. Select B and press **Replay scenario B** to open and update its case. Select C for payroll context and D for the shared-pool control. `npm run seed` is an alternative that materializes **all four** scenarios; it can be safely repeated. Scenarios are separate datasets, with separate inbox views and totals.

## Commands

| Task                                            | Command                              |
| ----------------------------------------------- | ------------------------------------ |
| Install pinned dependencies                     | `npm ci`                             |
| Local PostgreSQL                                | `docker compose up -d --wait`        |
| Apply idempotent schema migration               | `npm run db:migrate`                 |
| Seed all four synthetic scenarios               | `npm run seed`                       |
| Development (localhost only)                    | `npm run dev`                        |
| Replay selected scenario                        | `npm run replay -- B` (also A, C, D) |
| Discover and import an Orca swap                | `npm run orca:import -- --discover`  |
| Import or refresh a known public signature      | `npm run orca:import -- SIGNATURE`   |
| Parser, identity, role, and amount tests        | `npm test`                           |
| Real PostgreSQL detector acceptance tests       | `npm run test:integration`           |
| Type checking                                   | `npm run typecheck`                  |
| Production build                                | `npm run build`                      |
| Production server (localhost only)              | `npm start`                          |
| Install browser for E2E                         | `npx playwright install chromium`    |
| Browser acceptance flow (after migration/build) | `npm run test:browser`               |
| Stop database, preserving its volume            | `docker compose down`                |

Both CLI and Next.js load `.env`. Database credentials in `.env.example` are local demo defaults, not secrets. Tests use isolated, random operator scopes and clean their own records. Browser tests use the visible synthetic B/D workspaces and leave B dismissed with an explicit test reason. No code sends Telegram or other external messages.

By default, Compose exposes PostgreSQL at `127.0.0.1:5433`; the container still uses port 5432 internally. This avoids conflicting with an existing local PostgreSQL server. To use a different host port, change both `FLOWWATCH_POSTGRES_PORT` and the port in `DATABASE_URL` in `.env`.

If you already copied an older `.env`, update its database URL to `postgresql://flowwatch:flowwatch@127.0.0.1:5433/flowwatch` and add `FLOWWATCH_POSTGRES_PORT=5433` before restarting Compose. Preserve any custom RPC URL or other settings. `docker compose up -d --wait` recreates the container when its port mapping changes and preserves the database volume.

If that port is also occupied, choose another host port (this checkout uses 55432) and update both settings in your local `.env`. Run `docker compose up -d --wait && npm run db:migrate` so migrations run only after the FlowWatch container is healthy. A password failure after a port-binding error can mean the CLI connected to the unrelated PostgreSQL instance already listening there. Do not delete the database volume or reset another server's credentials to resolve a port conflict.

## Detection and persistence

The authoritative SQL join is in `src/server/detector.ts`; the Node CLI and dashboard replay action use the same worker implementation. Scope is the exact **operator + network + dataset + mint**. The USDC mint is `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`; synthetic records are on the `synthetic` network and still explicitly describe demo USDC.

Defaults (configurable in `.env`): at least **3** distinct credited customers matched to distinct sender wallets in a rolling **24-hour** deposit window; each wallet received a successful, finalized, ownership-resolved transfer from the same upstream source **strictly before** its deposit and at most **7 days** earlier. Amounts stay decimal integer strings / PostgreSQL `numeric`, with `BigInt` used for presentation. No floating-point token arithmetic is used. Identity is `(network, signature, outer instruction index, inner instruction index or -1)`; database uniqueness also includes private operator and dataset scope. One signature may identify many different transfers.

Transfers, explicit credit records, sourced account-role labels, cases, evidence links, review decisions, replay coverage, and local opening alerts are stored in PostgreSQL. A replay transaction and advisory lock serialize ingestion/detection. Duplicate input is ignored. One deposit has one evidence link per case even if its wallet has multiple funding transfers from that source (the most recent qualifying funding is chosen). A customer/wallet matching check prevents independent distinct counts from overstating the threshold.

The first threshold crossing opens a case and one transactional local alert preview. Subsequent qualifying deposits in the active episode update it; replay and late earlier deposits reuse its identity. A gap beyond the deposit-window episode opens a separate case. **Case totals are cumulative linked deposits retained for that episode**, rather than expiring evidence as a rolling window advances. Threshold qualification itself always uses the rolling event-time window. Review status and reason are never overwritten by replay. A single deposit can be evidence in different source cases when several distinct sources independently satisfy the rule; totals are not summed across such cases.

Known pool, vault, and router roles exclude a source; the exclusion and its source are retained. Verified payroll retains the finding and lowers priority. This is the same shared `roleEffect` policy for synthetic sourced labels and genuine Orca instruction roles. In scenario D the addresses and swap topology are explicitly fictional: the genuine swap demonstrates the role decoder, and never supplies transfers or real trader addresses to the synthetic detector.

| Scenario                                                          | Expected result                                                             |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------- |
| A: one 10,000 demo USDC deposit                                   | 0 cases; missing upstream history shown as insufficient coverage            |
| B: six wallets, six fictional customers, 800 each                 | 1 case; opens at customer 3; updates to 6 deposits / 4,800; 1 opening alert |
| C: same topology, independently attested fictional payroll source | 1 lower-priority case; all evidence retained                                |
| D: six swap recipients sharing a sourced pool vault               | 0 wallet-funder cases; 6 exclusion reasons                                  |

## Genuine Solana evidence

Program ID and supported instruction layouts were checked against **Orca's official sources on November 28, 2026**:

- [Official Whirlpool deployment](https://github.com/orca-so/whirlpools#readme): `whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc`.
- [Official swap layout and discriminator](https://github.com/orca-so/whirlpools/blob/main/ts-sdk/client/src/generated/instructions/swap.ts).
- [Official swap_v2 layout and discriminator](https://github.com/orca-so/whirlpools/blob/main/ts-sdk/client/src/generated/instructions/swapV2.ts).

The importer checks mainnet genesis, finalized status, successful execution, requested signature, instruction discriminator, and account positions. Top-level and nested CPI swap instructions are supported when stack metadata identifies their children. Nested swaps also require an explicit successful invocation log: a successful parent transaction can catch a failed CPI. Input and output are attributed **only** to direct child SPL `transfer` / `transferChecked` instructions matching the decoded user/vault account pairs and token-balance mint metadata. Transaction-wide balance changes are never used to infer a swap. Missing or ambiguous evidence is **unresolved**. Other Orca instructions, including two-hop variants, are unsupported. Direct JSON-RPC with `fetch` preserves the original response text; an SDK does not simplify this archival path.

Each import saves the unmodified `getTransaction` response under `data/rpc/SIGNATURE-RETRIEVAL_TIME.json`, with a separate `.metadata.json` containing signature, cluster, endpoint, retrieval time, commitment, and status evidence. The original response and parsed analysis are also persisted in PostgreSQL. Refreshes preserve prior files while updating the latest database cache. The dashboard labels cached genuine records separately from a just-completed live fetch and links to that exact transaction in Solana Explorer on mainnet-beta. Raw public responses are inspectable locally. Do not commit RPC URLs containing credentials.

The external review reported a finalized `swap_v2` at slot 474885305 after correcting the mainnet genesis hash. To verify and archive the same transaction in your workspace, run:

```bash
npm run orca:import -- 2nMPt8wK84cL8uyBHpjqP1PntK16pv1MeD3zu7ojWAGNZ6nYmCC2NfT2veqyzSDgFEa3BAfne4NTjqQVjMmNmay9
```

The genuine page shows evidence after a successful local import. [Explorer transaction](https://explorer.solana.com/tx/2nMPt8wK84cL8uyBHpjqP1PntK16pv1MeD3zu7ojWAGNZ6nYmCC2NfT2veqyzSDgFEa3BAfne4NTjqQVjMmNmay9?cluster=mainnet-beta)

## Assumptions and coverage limits

- This is a focused hackathon monitoring demonstration, not a full historical indexer. Replay loads explicitly synthetic transfers and operator records; genuine ingestion currently handles supported Orca swaps, not arbitrary deposit histories.
- Ownership means the token account's owning address from RPC metadata, not a verified human identity. Unresolved ownership is retained as null and excluded from detection. Failed or unfinalized records do not qualify.
- Coverage is limited to imported records. Missing upstream history or unresolved ownership is visibly insufficient coverage, not evidence that wallets are unrelated. A known excluded source supplies an explanation, not an ownership conclusion.
- Protocol roles are only recognized for supported decoded instructions or explicit sourced labels. Unrecognized infrastructure can still require analyst review. Payroll verification is a fixture attestation, not a real-world provider claim.
- A funding relationship does not trace the origin of specific deposited units. Mixing and unrelated balances are not resolved.
- Private customer references and review decisions stay offchain. The local alert preview contains only case ID, customer count, and integer aggregate amount at opening. Telegram transport was deliberately omitted.

## Repository

```text
src/core/           shared types, synthetic fixtures, Orca decoder, source-role policy
src/server/         PostgreSQL joins, replay worker, RPC importer, queries
src/cli.ts          migrate / seed / replay / genuine import
src/app/            Next.js inbox, case and transfer details, genuine evidence
migrations/         PostgreSQL schema
tests/              unit + real PostgreSQL acceptance tests + browser flow
docs/               demo script and execution verification
```

See [the 90-second demo script](docs/DEMO.md).

## Optional evidence receipts

Case details and genuine evidence now offer a public snapshot download and optional devnet receipt. The program stores a publisher-scoped SHA-256 digest, evidence kind and slot. Customer references and review decisions stay offchain. A matching receipt proves the recorded fingerprint, not the truth of its contents. The program is implemented but deployment remains pending; follow [RECEIPTS.md](docs/RECEIPTS.md) before entering its Program Id in the submission form.
