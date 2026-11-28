# FlowWatch evidence receipts

The detector still runs offchain. A separate, optional Solana program records a SHA-256 fingerprint of an exported evidence snapshot. The publisher signs using a Wallet Standard browser wallet. Customer references, operator names, review notes and decisions are excluded by an explicit export whitelist. No private key enters the dashboard or its server.

**Status:** program source and dashboard integration are implemented. Deployment, SBF compilation and validator execution must pass before claiming a deployed integration. This workspace's offline Rust build stopped on the uncached `console_error_panic_hook` dependency. No program address has been invented or deployed by this session.

## Build and test on a network-enabled machine

Requires the Solana CLI with `cargo-build-sbf`, Rust/Cargo and Node 20.9+. The first Rust build downloads crates and SBF platform tools. Anchor is not required. JavaScript dependencies are pinned in package-lock.json. The receipt adapter uses web3.js for its small legacy transaction builder and Wallet Standard for signing; existing ingestion continues using direct RPC.

```bash
npm ci
npm run test:receipts
npm run typecheck
npm run program:test
npm run program:build
```

Keep the generated `programs/flowwatch-receipt/Cargo.lock` when the first successful build resolves Rust dependencies. The direct solana-program dependency is pinned; the Rust transitive dependency lock is pending that first build.

Run a validator in a separate terminal (use a new ledger directory; do not reset a ledger you need):

```bash
solana-test-validator --ledger /tmp/flowwatch-receipt-ledger \
  --bpf-program "$(solana address -k programs/flowwatch-receipt/target/deploy/flowwatch_receipt-keypair.json)" \
  programs/flowwatch-receipt/target/deploy/flowwatch_receipt.so
```

Then execute the program acceptance test against localhost only:

```bash
FLOWWATCH_RECEIPT_PROGRAM_ID="$(solana address -k programs/flowwatch-receipt/target/deploy/flowwatch_receipt-keypair.json)" npm run test:receipt-validator
```

The test checks first publication, duplicate publication without overwriting slot/data, prefunded PDA recovery, wrong PDA, changed digest, invalid instruction and unsigned publisher. It creates an ephemeral local test wallet and never uses the user's wallet or public RPC.

## Deploy on devnet

Use a CLI deployment wallet you control. A browser wallet and CLI deployment wallet can be different: fund the CLI public address from your browser wallet with devnet SOL. Do not paste a recovery phrase into FlowWatch or chat. If you need a separate CLI wallet, create one locally using `solana-keygen new --outfile /path/outside/repo/deployer.json`; keep its recovery information private.

Set the local path below to your deployment wallet. These commands explicitly select devnet and do not change your CLI's default cluster:

```bash
export FLOWWATCH_DEPLOYER=/absolute/path/to/deployer.json
solana address --keypair "$FLOWWATCH_DEPLOYER"
solana balance --url devnet --keypair "$FLOWWATCH_DEPLOYER"
solana rent --url devnet "$(wc -c < programs/flowwatch-receipt/target/deploy/flowwatch_receipt.so)"
solana program deploy --url devnet --keypair "$FLOWWATCH_DEPLOYER" \
  --program-id programs/flowwatch-receipt/target/deploy/flowwatch_receipt-keypair.json \
  programs/flowwatch-receipt/target/deploy/flowwatch_receipt.so
solana program show --url devnet \
  "$(solana address -k programs/flowwatch-receipt/target/deploy/flowwatch_receipt-keypair.json)"
```

The rent command estimates binary-size rent only; deployment also needs buffer/program account rent and fees. Use the CLI's actual requirement if balance is insufficient. Get devnet SOL from the [official faucet](https://faucet.solana.com/). The deployment output's **Program Id** is the address for the hackathon form. Do not submit the wallet address, Orca's address, an individual receipt PDA, or a transaction signature.

Set `FLOWWATCH_RECEIPT_PROGRAM_ID` in `.env` to that Program Id, keep `RECEIPT_RPC_URL=https://api.devnet.solana.com`, and restart Next.js. Open the program in Explorer with `?cluster=devnet`. The backend checks the full devnet genesis hash and that the program account is executable before preparing or verifying receipts.

## Dashboard demonstration

1. Open a synthetic case or an imported genuine Orca transaction.
2. Click **Inspect current snapshot**, examine the public fields, and download the JSON.
3. Select a compatible devnet wallet and **Publish evidence receipt**. Approve the devnet fee and account-rent transaction in the wallet. Rejection leaves detection unchanged.
4. After finalization, click **Verify finalized receipt**. The backend recomputes the digest, derives the publisher-specific PDA, and checks owner, format, kind, publisher and digest against a finalized account read.
5. Retain the publisher address and downloaded JSON. Upload it using **Verify a saved snapshot** to verify later, even when the case grows. A modified snapshot derives a different PDA and will not match the original receipt.

The dashboard does not persist a private receipt history. Historical accounts remain onchain; downloaded snapshots are the portable evidence record. Verification does not require wallet connection or a signature. Publication requires an explicit wallet approval each time. Repeated publication is idempotent at the program level but still costs a transaction fee.

## Wire format and semantics

Canonical JSON v1 sorts object keys, preserves array order, uses integer JSON numbers only, and stores amounts as decimal strings. Synthetic transfer pairs are sorted before hashing. The schema, evidence kind and evidence network are included in the hash. The genuine snapshot includes the hash of the unmodified archived RPC response.

Instruction: `[0: opcode u8, kind u8, digest: 32 bytes]`, where kind 0 is genuine mainnet Orca evidence and kind 1 is synthetic case evidence. Accounts: writable signing publisher, writable receipt PDA, System Program.

PDA seeds: `receipt-v1`, publisher public key, one-byte kind, 32-byte digest. Account: `FLOWRCPT` (8 bytes), version 1 (u8), kind (u8), publisher (32 bytes), digest (32 bytes), creation slot (little-endian u64): **82 bytes**. The program has no update/close instruction. It checks signer, PDA, owner and existing contents, and supports system-owned prefunded PDAs.

A receipt proves that the publisher recorded a fingerprint at a slot. Anyone can publish a fingerprint; the program does not validate Solana transfers, customer credits, the truth of the evidence, ownership or intent. Verification means **matching bytes**, not endorsement. The current program may retain an upgrade authority; do not promise absolute immutability. Devnet can reset. This is an unaudited hackathon program, not a compliance attestation system. The app remains localhost-only.

References: [Solana deployment](https://solana.com/docs/programs/deploying), [System Program](https://solana.com/docs/core/programs/builtin-programs), [official devnet genesis configuration](https://beta.docs.solanalabs.com/clusters/available), [Wallet Standard](https://github.com/wallet-standard/wallet-standard).
