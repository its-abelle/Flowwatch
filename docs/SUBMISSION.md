# FlowWatch · Dev3pack submission

## Positioning

**Explain the funding behind customer deposits.**

FlowWatch helps a stablecoin off-ramp analyst review deposits from separately credited customers whose sender wallets share recent upstream funding. The buyer is the operator responsible for reviewing incoming stablecoins before a fiat payout. The initial customer hypothesis is a small or midsize Solana off-ramp with an operations team that currently reconciles its credit ledger with block explorers. Customer interviews and willingness to pay remain to be validated.

## Description for the submission form

FlowWatch is a funding investigation workspace for stablecoin off-ramps on Solana. It joins public token transfers with private operator credit records to answer a specific question — did several separately credited customer deposits come from wallets recently funded by one upstream source?

A finding opens only when distinct credited customers and sender wallets meet an event-time rule. Analysts can select each deposit in the funding graph, inspect both supporting transfers, review source context, and dismiss or escalate the case with a reason. Amounts use integer base units. Replaying evidence preserves decisions and avoids duplicate opening alerts.

The DeFi control is central to the demo. Six wallets using the same pool vault produce an explanation rather than a common-funder case. FlowWatch decodes supported Orca Whirlpool swap instructions to recognize pool and vault roles. Genuine finalized mainnet evidence includes its original RPC response, retrieval time, and Explorer link. Synthetic cases are visibly labeled and isolated from mainnet activity.

FlowWatch keeps customer references and review decisions offchain. Shared funding is an observation for analyst review. Common ownership, intent, and the origin of particular deposited funds remain unknown.

## Track and form choices

The choices below describe product fit based on the supplied submission form. The authenticated dashboard's detailed eligibility rules were unavailable to the browsing tool. Confirm track limits and the program-address requirement with the organizers before submission.

| Field           | Suggested entry or decision                                                                                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Partner track   | Best DeFi App on Solana is the closest product fit. Best App Overall on Solana is also relevant if multiple entries are permitted.                                                                    |
| Category        | Choose Security or Infrastructure if available. Otherwise DeFi is the closest visible domain. The screenshot does not show the dropdown options.                                                      |
| NoahAI          | Answer based on actual use. The implementation in this conversation used Codex. Select No unless you also used NoahAI.                                                                                |
| Build timing    | Choose the option matching the actual start date and hackathon work. The source was scaffolded during this conversation on November 28, 2026.                                                         |
| Program address | Enter the Program Id from your successful FlowWatch receipt-program devnet deployment. Deployment is pending; follow [RECEIPTS.md](RECEIPTS.md). Do not submit Orca’s address or your wallet address. |
| Local hub       | Select the hub you actually attended. The field is optional.                                                                                                                                          |

The current application uses deterministic detection and a Node worker. An agentic entry would need a shipped autonomous investigation workflow with observable tool use and evidence validation. The Seeker track would need a Solana Mobile implementation. Firecrawl, ElevenLabs, Pollar, Byte, and Supabase tracks require their respective shipped integrations. PostgreSQL alone does not establish a Supabase integration.

The official public page confirms the November 27–29 event dates and the overall Solana app prize. Check the authenticated dashboard for the exact cutoff and track-specific terms. [Dev3pack official event page](https://hack.dev3pack.xyz/)

## Pitch, approximately 45 seconds

“An off-ramp sees six customers depositing 800 USDC each. Its private ledger knows who was credited. Solana shows how their wallets were funded. FlowWatch joins those two sources into one reviewable case.

“Select a deposit and you can inspect the upstream funding transfer and the credited deposit, with exact amounts and times. But six people receiving funds from the same liquidity pool is ordinary DeFi usage. FlowWatch recognizes protocol infrastructure and explains why that control stays quiet.

“We demonstrate both a finalized Orca swap and reproducible fictional customer cases. Our next step is a pilot with an off-ramp operations team, measuring review time and how often source context changes an analyst's decision.”

## What to prove in the demo

1. Open genuine Orca evidence and show the finalized signature, decoded vault roles, and Explorer link. Prepare the cached genuine transaction before recording.
2. Replay B. Show one case, six distinct customers, six deposits, 4,800 demo USDC, and the opening notification at the third customer.
3. Select a sender in the investigation graph. Inspect the two transfer records. Dismiss with a reason and replay to demonstrate persistence.
4. Replay D. Show zero common-funder cases and the explicit vault exclusions. This control makes the DeFi distinction visible.
5. If time permits, show payroll's lower review priority and print the evidence for a handoff.

## Before the deadline

- Apply migrations, seed the fixtures, and import the known genuine signature using the README command.
- Run the production build and the browser test against the intended local database. Playwright uses port 3001.
- Record the actual working flow with the synthetic labels visible. Keep the video concise and use the dashboard's stated duration limit.
- Build, validator-test and deploy the receipt program on devnet. Publish and verify a receipt, then enter its Program Id in the required field.
- Keep claims bounded to demonstrated behavior. External buyer validation, continuous historical indexing, authentication, deployment hardening, and external alert delivery remain future work.

## Foundation after the hackathon

A pilot should connect an operator credit export to a bounded Solana transfer history and measure time to a review decision, unresolved coverage, and infrastructure exclusions. Pricing could be a workspace subscription with monitored-transfer tiers, subject to customer validation. Expansion should follow evidence from that pilot — broader protocol coverage, authenticated operator workspaces, an audit log, and continuous ingestion. No revenue, adoption, accuracy, or performance claims have been established yet.

## Optional evidence receipt extension

The new receipt flow exports a deterministic public evidence snapshot and lets an analyst publish its fingerprint through a FlowWatch-owned Solana program. Verification compares the downloaded snapshot with the finalized account. Only the digest, publisher, kind and slot go onchain. Deployment is still pending; describe it as live only after publishing and verifying a real devnet receipt.
