# 90-second judge demo

Prepare with the clean-checkout commands in the README. Import a genuine swap before presenting, if public RPC is reachable. Start on **Genuine DeFi evidence**. Keep scenario B unreplayed if you want its first opening to occur during the presentation; repeated replay is safe either way.

**0–25 seconds — genuine evidence.** “FlowWatch reads existing Solana programs. This is a successful, finalized Orca Whirlpool swap.” Show its signature, slot, input and output mints and amounts, retrieval time, and live/cached label. Open its Explorer link. Expand protocol roles to show the pool and vaults. “These accounts are shared infrastructure, so sharing them does not establish a common wallet funder.” If import is blocked, show **Verification pending** and state that public RPC could not be reached. Do not claim the genuine milestone is complete.

**25–45 seconds — shared funding replay.** Open the case inbox, select B, and press Replay. “These are explicitly synthetic records. One wallet funds six sender wallets. Our private operator records credit six fictional customers for 800 demo USDC each.” Show one case, six customers, six deposits, and exactly 4,800 demo USDC. “The local opening alert records customer three; later deposits update the same case.”

**45–70 seconds — inspect evidence and review.** Open the case. Follow the flow diagram, then point to the two transfer records for one customer. Open a funding record to show the instruction-level identity in the batch transaction. “These links are observed transfers plus an explicit private credit mapping. Common ownership, intent, and the origin of specific deposited funds remain unknown.” Dismiss with “Known fictional business relationship,” replay B, and show the decision survives.

**70–90 seconds — shared-pool control.** Select D and replay. Show zero wallet-funder cases and six source-role exclusions. “The topology looks similar, but this source is a labeled pool vault. The same role policy excludes the pool and vault accounts recognized in the genuine Orca instruction. We keep the explanation; we do not implicate the real trader in a synthetic case.” If time allows, select C to show retained evidence with lower payroll priority.

### Optional receipt extension (after successful deployment)

After inspecting the genuine Orca transaction, inspect/download its public snapshot, publish the fingerprint with the devnet wallet, and verify the finalized receipt. Show the devnet Explorer account and explain: “This records the evidence fingerprint and its publisher; it does not prove ownership or intent.” Prepare one finalized receipt before recording to avoid waiting for confirmation. Do not present this step as working until the Rust build, validator tests and an actual devnet publication have passed.
