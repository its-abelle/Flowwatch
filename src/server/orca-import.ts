import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pool } from "./db";
import { analyzeOrca, ORCA_PROGRAM, type RpcTransaction } from "../core/orca";
import { transferId } from "../core/types";

export async function rpc(method: string, params: unknown[]) {
  const endpoint =
    process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(20000),
  });
  const raw = await response.text();
  if (!response.ok)
    throw new Error(`RPC HTTP ${response.status}: ${raw.slice(0, 250)}`);
  const body = JSON.parse(raw);
  if (body.error)
    throw new Error(`RPC ${method}: ${JSON.stringify(body.error)}`);
  return { body, raw, endpoint };
}
export async function importOrca(signature: string) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(signature))
    throw new Error("Expected a genuine base58 transaction signature");
  const genesis = await rpc("getGenesisHash", []);
  if (genesis.body.result !== "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d")
    throw new Error("RPC endpoint is not Solana mainnet-beta");
  const status = await rpc("getSignatureStatuses", [
    [signature],
    { searchTransactionHistory: true },
  ]);
  if (
    status.body.result?.value?.[0]?.confirmationStatus !== "finalized" ||
    status.body.result.value[0].err !== null
  )
    throw new Error("Signature is not a successful finalized transaction");
  const result = await rpc("getTransaction", [
    signature,
    {
      encoding: "jsonParsed",
      commitment: "finalized",
      maxSupportedTransactionVersion: 0,
    },
  ]);
  const retrievedAt = new Date().toISOString();
  if (!result.body.result)
    throw new Error("RPC returned no transaction (history may be unavailable)");
  // Save the original response bytes before interpreting; metadata is a separate file.
  const dir = path.join(process.cwd(), "data/rpc");
  await mkdir(dir, { recursive: true });
  const prefix = path.join(
    dir,
    `${signature}-${retrievedAt.replace(/[:.]/g, "-")}`,
  );
  await writeFile(`${prefix}.json`, result.raw);
  await writeFile(
    `${prefix}.metadata.json`,
    JSON.stringify(
      {
        signature,
        cluster: "mainnet-beta",
        retrievedAt,
        endpoint: result.endpoint,
        commitment: "finalized",
        status: status.body.result.value[0],
      },
      null,
      2,
    ),
  );
  const analysis = analyzeOrca(result.body.result as RpcTransaction, signature);
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query(
      `INSERT INTO rpc_evidence(signature,network,retrieved_at,endpoint,raw_response,analysis) VALUES($1,'mainnet-beta',$2,$3,$4,$5)
      ON CONFLICT(signature) DO UPDATE SET retrieved_at=EXCLUDED.retrieved_at,endpoint=EXCLUDED.endpoint,raw_response=EXCLUDED.raw_response,analysis=EXCLUDED.analysis`,
      [
        signature,
        retrievedAt,
        result.endpoint,
        result.raw,
        JSON.stringify(analysis),
      ],
    );
    for (const t of analysis.transfers)
      await db.query(
        `INSERT INTO transfers(id,operator,network,dataset,mint,signature,outer_index,inner_index,sender,recipient,source_account,destination_account,amount,event_time,successful,finalized,provenance)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,true,true,$15) ON CONFLICT DO NOTHING`,
        [
          transferId(t),
          t.operator,
          t.network,
          t.dataset,
          t.mint,
          t.signature,
          t.outerIndex,
          t.innerIndex,
          t.sender,
          t.recipient,
          t.sourceAccount,
          t.destinationAccount,
          t.amount,
          t.eventTime,
          JSON.stringify(t.provenance),
        ],
      );
    for (const l of analysis.labels)
      await db.query(
        `INSERT INTO labels(operator,network,dataset,account,role,reason,source) VALUES('public-evidence','mainnet-beta','genuine-orca',$1,$2,$3,$4) ON CONFLICT DO NOTHING`,
        [l.account, l.role, l.reason, l.source],
      );
    await db.query("COMMIT");
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
  return { analysis, retrievedAt, mode: "live" as const };
}
export async function discoverOrca() {
  const list = await rpc("getSignaturesForAddress", [
    ORCA_PROGRAM,
    { limit: 40, commitment: "finalized" },
  ]);
  const errors: string[] = [];
  for (const entry of list.body.result ?? []) {
    if (entry.err) continue;
    try {
      return await importOrca(entry.signature);
    } catch (e) {
      errors.push(`${entry.signature}: ${(e as Error).message}`);
    }
  }
  throw new Error(
    `No supported swap imported from 40 recent finalized signatures. ${errors.slice(0, 4).join("; ")}`,
  );
}
