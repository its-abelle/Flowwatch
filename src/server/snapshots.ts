import { createHash } from "node:crypto";
import { caseDetail } from "./queries";
import { pool } from "./db";
import type { OrcaAnalysis } from "../core/orca";
import type { Snapshot } from "../core/receipt";

type TransferRecord = {
  signature: string;
  outer_index: number;
  inner_index: number | null;
  sender: string | null;
  recipient: string | null;
  amount: string;
  event_time: string;
};
export function publicTransfer(t: TransferRecord) {
  return {
    signature: t.signature,
    outerIndex: t.outer_index,
    innerIndex: t.inner_index,
    sender: t.sender,
    recipient: t.recipient,
    amountBaseUnits: t.amount,
    eventTime: new Date(t.event_time).toISOString(),
  };
}
export async function makeSnapshot(target: string): Promise<Snapshot> {
  if (target.startsWith("case:")) {
    const c = await caseDetail(target.slice(5));
    if (!c) throw new Error("Synthetic case not found");
    return {
      schema: "flowwatch-evidence/v1",
      kind: "synthetic-case",
      evidenceNetwork: "synthetic",
      evidence: {
        ruleVersion: "shared-funder/v1",
        mint: c.mint,
        source: c.source,
        links: c.links
          .map((l) => ({
            funding: publicTransfer(l.funding),
            deposit: publicTransfer(l.deposit),
          }))
          .sort((a, b) =>
            JSON.stringify(a) < JSON.stringify(b)
              ? -1
              : JSON.stringify(a) > JSON.stringify(b)
                ? 1
                : 0,
          ),
      },
    };
  }
  if (target.startsWith("orca:")) {
    const row = (
      await pool.query<{ analysis: OrcaAnalysis; raw_response: string }>(
        "SELECT analysis,raw_response FROM rpc_evidence WHERE signature=$1",
        [target.slice(5)],
      )
    ).rows[0];
    if (!row) throw new Error("Verified Orca evidence not found");
    const a = row.analysis;
    return {
      schema: "flowwatch-evidence/v1",
      kind: "genuine-orca",
      evidenceNetwork: "mainnet-beta",
      evidence: {
        signature: a.signature,
        slot: a.slot,
        eventTime: a.eventTime,
        protocol: a.protocol,
        rawRpcSha256: createHash("sha256")
          .update(row.raw_response)
          .digest("hex"),
        swaps: a.swaps.map((s) => ({
          instruction: s.instruction,
          outerIndex: s.outerIndex,
          innerIndex: s.innerIndex,
          pool: s.pool,
          vaultA: s.vaultA,
          vaultB: s.vaultB,
          inputMint: s.inputMint,
          outputMint: s.outputMint,
          inputAmountBaseUnits: s.inputAmount,
          outputAmountBaseUnits: s.outputAmount,
          attribution: s.attribution,
        })),
      },
    };
  }
  throw new Error("Unknown evidence target");
}
