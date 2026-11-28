import { EvidenceReceipt } from "../components/evidence-receipt";
import { cookies } from "next/headers";
import { pool } from "../../server/db";
import { type OrcaAnalysis, ORCA_PROGRAM, ORCA_SOURCE } from "../../core/orca";
import { amount } from "../../core/types";
import { orcaAction } from "../actions";
import { SubmitButton } from "../components/submit-button";
export const dynamic = "force-dynamic";
export default async function Genuine({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const query = await searchParams;
  let records: {
      signature: string;
      retrieved_at: Date;
      analysis: OrcaAnalysis;
    }[] = [],
    dbError: string | null = null;
  try {
    records = (
      await pool.query(
        "SELECT signature,retrieved_at,analysis FROM rpc_evidence ORDER BY retrieved_at DESC LIMIT 5",
      )
    ).rows;
  } catch (e) {
    dbError = (e as Error).message;
  }
  const receipt = (await cookies()).get("orca-live-receipt")?.value;
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Genuine DeFi evidence</h1>
          <p>
            A supported Orca instruction identifies protocol infrastructure.
          </p>
        </div>
        <span className="badge genuine">Solana mainnet-beta</span>
      </div>
      <div className="notice genuine-notice">
        <strong>Public evidence only</strong>
        <span>
          These transactions never join synthetic cases, customer counts,
          amounts, or replay windows. No customer identity is inferred.
        </span>
      </div>
      <section>
        <h2>Fetch a finalized Orca swap</h2>
        <p>
          Paste a public signature, or leave blank to search 40 recent finalized
          Whirlpool transactions. Only supported <code>swap</code> and{" "}
          <code>swap_v2</code> instructions are accepted.
        </p>
        <form action={orcaAction} className="import-form">
          <label htmlFor="signature">
            Mainnet transaction signature (optional)
          </label>
          <div className="actions">
            <input
              id="signature"
              name="signature"
              placeholder="Leave blank to discover a swap"
              autoComplete="off"
              maxLength={88}
            />
            <SubmitButton pendingLabel="Verifying on Solana…">
              Fetch from RPC
            </SubmitButton>
          </div>
        </form>
        <p className="muted">
          Execution success, finality, mainnet genesis hash, instruction
          discriminator, account roles, and token movements are checked. RPC
          history and rate limits may restrict coverage.
        </p>
        {query.error && (
          <div className="error" role="alert">
            <strong>Live RPC fetch failed</strong>
            <p>{query.error}</p>
            <p>
              Any previously cached genuine evidence remains below. No
              substitute transaction is generated.
            </p>
          </div>
        )}
        {dbError && (
          <div className="error">Database unavailable: {dbError}</div>
        )}
      </section>
      {!dbError && !records.length && (
        <section className="empty pending">
          <span className="badge">Verification pending</span>
          <h2>No verified swap in this workspace</h2>
          <p>
            Fetch a finalized mainnet transaction to inspect its instruction and
            token movements.
          </p>
          <p>
            On a network-enabled machine, run{" "}
            <code>npm run orca:import -- --discover</code>, or use the fetch
            form above. A successful import saves the unmodified public RPC
            response and retrieval metadata.
          </p>
        </section>
      )}
      {records.map((r) => {
        const a = r.analysis,
          live =
            receipt ===
            `${r.signature}|${new Date(r.retrieved_at).toISOString()}`;
        return (
          <section key={r.signature}>
            <div className="section-heading">
              <h2>Orca Whirlpool swap</h2>
              <span className="badge genuine">
                {live
                  ? "Live RPC fetch · just completed"
                  : "Cached genuine transaction"}
              </span>
            </div>
            <p>
              <a
                className="signature"
                href={`https://explorer.solana.com/tx/${r.signature}?cluster=mainnet-beta`}
                target="_blank"
                rel="noreferrer"
              >
                {r.signature} ↗
              </a>
            </p>
            <p>
              Slot <strong>{a.slot.toLocaleString("en-US")}</strong> ·
              Successful · Finalized · Mainnet-beta
            </p>
            <p className="muted">
              Retrieved {new Date(r.retrieved_at).toISOString()} · Event time{" "}
              {a.eventTime ?? "unresolved"}
            </p>
            <a
              href={`/api/evidence/${r.signature}`}
              target="_blank"
              rel="noreferrer"
            >
              Inspect unmodified RPC response ↗
            </a>
            {a.swaps.map((s, i) => (
              <div key={i} className="swap-detail">
                <h3>
                  {s.instruction} · Outer {s.outerIndex}
                  {s.innerIndex === null ? "" : ` / Inner ${s.innerIndex}`}
                </h3>
                <p>
                  <strong>Attribution: {s.attribution}</strong> · {s.reason}
                </p>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Movement</th>
                        <th>Mint</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Swap input</td>
                        <td>
                          <code>{s.inputMint}</code>
                        </td>
                        <td className="numeric">
                          {s.inputAmount === "unresolved" ||
                          s.inputDecimals === null
                            ? "unresolved"
                            : amount(s.inputAmount, s.inputDecimals)}
                          <small>{s.inputAmount} base units</small>
                        </td>
                      </tr>
                      <tr>
                        <td>Swap output</td>
                        <td>
                          <code>{s.outputMint}</code>
                        </td>
                        <td className="numeric">
                          {s.outputAmount === "unresolved" ||
                          s.outputDecimals === null
                            ? "unresolved"
                            : amount(s.outputAmount, s.outputDecimals)}
                          <small>{s.outputAmount} base units</small>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <details>
                  <summary>Protocol roles & normalized transfers</summary>
                  <p>
                    Pool: <code>{s.pool}</code>
                  </p>
                  <p>
                    Vault A: <code>{s.vaultA}</code>
                  </p>
                  <p>
                    Vault B: <code>{s.vaultB}</code>
                  </p>
                  <p>
                    These explicit roles exclude the accounts from
                    common-wallet-funder candidates. Wallet ownership may still
                    be unresolved; see normalized records.
                  </p>
                  <pre>
                    {JSON.stringify(
                      a.transfers.filter((t) => t.outerIndex === s.outerIndex),
                      null,
                      2,
                    )}
                  </pre>
                </details>
              </div>
            ))}
            <EvidenceReceipt target={`orca:${r.signature}`} />
            <form action={orcaAction}>
              <input type="hidden" name="signature" value={r.signature} />
              <SubmitButton
                className="secondary"
                pendingLabel="Refreshing evidence…"
              >
                Refresh this transaction
              </SubmitButton>
            </form>
          </section>
        );
      })}
      <section>
        <h2>Verified integration contract</h2>
        <p>
          Official Whirlpool deployment: <code>{ORCA_PROGRAM}</code>
        </p>
        <p>
          Checked against Orca’s official repository on November 28, 2026.
          Instruction discriminators, direction flags, and vault account
          positions are decoded; program-address presence alone is insufficient.
        </p>
        <p>
          <a
            href="https://github.com/orca-so/whirlpools#readme"
            target="_blank"
            rel="noreferrer"
          >
            Official deployment ↗
          </a>{" "}
          ·{" "}
          <a href={ORCA_SOURCE} target="_blank" rel="noreferrer">
            swap_v2 account layout ↗
          </a>{" "}
          ·{" "}
          <a
            href="https://github.com/orca-so/whirlpools/blob/main/ts-sdk/client/src/generated/instructions/swap.ts"
            target="_blank"
            rel="noreferrer"
          >
            swap account layout ↗
          </a>
        </p>
        <p className="muted">
          Only direct child SPL transfers with matching vault legs and mint
          metadata are attributed. Missing stack heights, ambiguous transfers,
          or missing mint metadata remain unresolved. Multi-hop routes are not
          interpreted as a single swap.
        </p>
      </section>
    </>
  );
}
