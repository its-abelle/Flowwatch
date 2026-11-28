"use client";
import { useEffect, useState } from "react";
import { getWallets } from "@wallet-standard/app";
import type { Wallet } from "@wallet-standard/base";
import type { StandardConnectFeature } from "@wallet-standard/features";
import type { SolanaSignAndSendTransactionFeature } from "@solana/wallet-standard-features";
import bs58 from "bs58";
import { canonical, fingerprint, type Snapshot } from "../../core/receipt";
type Exported = { snapshot: Snapshot; digest: string; configured?: boolean };
type Verified = { receipt: string; slot: string; digest: string };
async function api(body: unknown) {
  const response = await fetch("/api/receipts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Receipt request failed");
  return data;
}
export function EvidenceReceipt({ target }: { target: string }) {
  const [wallets, setWallets] = useState<readonly Wallet[]>([]),
    [walletIndex, setWalletIndex] = useState("0");
  const [exported, setExported] = useState<Exported | null>(null),
    [publisher, setPublisher] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [verified, setVerified] = useState<Verified | null>(null),
    [signature, setSignature] = useState("");
  useEffect(() => {
    const registry = getWallets();
    const refresh = () =>
      setWallets(
        registry
          .get()
          .filter(
            (w) =>
              w.chains.includes("solana:devnet") &&
              "standard:connect" in w.features &&
              "solana:signAndSendTransaction" in w.features,
          ),
      );
    refresh();
    const off = registry.on("register", refresh),
      off2 = registry.on("unregister", refresh);
    return () => {
      off();
      off2();
    };
  }, []);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function load() {
    const res = await fetch(
      "/api/receipts?target=" + encodeURIComponent(target),
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    setExported(data);
    setVerified(null);
    setSignature("");
    return data as Exported;
  }
  function download() {
    if (!exported) return;
    const url = URL.createObjectURL(
      new Blob([canonical(exported.snapshot) + "\n"], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `flowwatch-${exported.digest}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
  async function publish() {
    const wallet = wallets[Number(walletIndex)];
    if (!wallet)
      throw new Error(
        "Install a Wallet Standard wallet with devnet support, then reload.",
      );
    const connect = wallet.features[
      "standard:connect"
    ] as StandardConnectFeature["standard:connect"];
    const { accounts } = await connect.connect();
    const account = accounts.find((a) => a.chains.includes("solana:devnet"));
    if (!account)
      throw new Error("Select a devnet-enabled account in your wallet.");
    setPublisher(account.address);
    setVerified(null);
    setSignature("");
    const prepared = await api({
      action: "prepare",
      target,
      publisher: account.address,
    });
    // Require review of the exact current snapshot before requesting a signature.
    if (!exported || prepared.digest !== exported.digest) {
      setExported(prepared);
      throw new Error(
        "Evidence changed. Inspect/download the refreshed snapshot, then publish again.",
      );
    }
    if ((await fingerprint(prepared.snapshot)) !== prepared.digest)
      throw new Error("Snapshot fingerprint mismatch");
    const sign = wallet.features[
      "solana:signAndSendTransaction"
    ] as SolanaSignAndSendTransactionFeature["solana:signAndSendTransaction"];
    const [result] = await sign.signAndSendTransaction({
      account,
      chain: "solana:devnet",
      transaction: Uint8Array.from(atob(prepared.transaction), (c: string) =>
        c.charCodeAt(0),
      ),
      options: { commitment: "confirmed", skipPreflight: false },
    });
    setSignature(bs58.encode(result.signature));
    setMessage(
      "Submitted on devnet. Save the snapshot and publisher address; verify after finalization.",
    );
  }
  return (
    <div className="receipt-panel">
      <div className="section-heading">
        <h2>Evidence receipt</h2>
        <span className="badge">Optional · Devnet</span>
      </div>
      <p>
        Record a fingerprint of this evidence with your wallet. Customer
        references and review notes are excluded from the snapshot. Only the
        fingerprint, evidence kind, publisher and slot go onchain.
      </p>
      <div className="actions">
        <button
          type="button"
          disabled={busy}
          className="secondary"
          onClick={() =>
            run(async () => {
              await load();
            })
          }
        >
          Inspect current snapshot
        </button>
        {exported && (
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={download}
          >
            Download snapshot
          </button>
        )}
      </div>
      {exported && (
        <>
          <p>
            <strong>
              {exported.snapshot.kind === "synthetic-case"
                ? "Synthetic evidence"
                : "Genuine mainnet evidence"}
            </strong>{" "}
            · Receipt network: devnet
          </p>
          <code className="signature">SHA-256: {exported.digest}</code>
          <details>
            <summary>Public snapshot contents</summary>
            <pre>{JSON.stringify(exported.snapshot, null, 2)}</pre>
          </details>
          {exported.configured === false && (
            <p className="notice">
              Deployment pending. Set FLOWWATCH_RECEIPT_PROGRAM_ID after
              deploying the program. Snapshot download works now.
            </p>
          )}
          <div className="actions">
            <label>
              Signing wallet
              <select
                value={walletIndex}
                onChange={(e) => setWalletIndex(e.target.value)}
                disabled={busy}
              >
                {wallets.length ? (
                  wallets.map((w, i) => (
                    <option key={i} value={i}>
                      {w.name}
                    </option>
                  ))
                ) : (
                  <option>No compatible wallet detected</option>
                )}
              </select>
            </label>
            <button
              type="button"
              disabled={
                busy || !wallets.length || exported.configured === false
              }
              onClick={() => run(publish)}
            >
              {busy ? "Working…" : "Publish evidence receipt"}
            </button>
          </div>
          <p className="muted">
            Your wallet will request approval for devnet transaction fees and
            receipt account rent. This program has no receipt update or close
            instruction.
          </p>
        </>
      )}
      <details>
        <summary>Verify a saved snapshot</summary>
        <p>
          Choose an earlier downloaded snapshot to check its receipt
          independently of the current case.
        </p>
        <label>
          Snapshot JSON
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file)
                void run(async () => {
                  if (file.size > 1_000_000)
                    throw new Error("Snapshot too large");
                  const snapshot = JSON.parse(await file.text()) as Snapshot;
                  setExported({
                    snapshot,
                    digest: await fingerprint(snapshot),
                  });
                  setVerified(null);
                  setSignature("");
                });
            }}
          />
        </label>
      </details>
      <label>
        Publisher public address
        <input
          value={publisher}
          disabled={busy}
          onChange={(e) => {
            setPublisher(e.target.value);
            setVerified(null);
          }}
          placeholder="Wallet that published the receipt"
          autoComplete="off"
        />
      </label>
      <button
        type="button"
        className="secondary"
        disabled={busy || !exported || !publisher.trim()}
        onClick={() =>
          run(async () => {
            setVerified(null);
            setVerified(
              await api({
                action: "verify",
                snapshot: exported?.snapshot,
                publisher: publisher.trim(),
              }),
            );
          })
        }
      >
        Verify finalized receipt
      </button>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {signature && (
        <p>
          <a
            href={`https://explorer.solana.com/tx/${signature}?cluster=devnet`}
            target="_blank"
            rel="noreferrer"
          >
            Open submitted devnet transaction ↗
          </a>
        </p>
      )}
      {verified && (
        <p className="success" role="status">
          Fingerprint matches a finalized receipt at slot {verified.slot}.{" "}
          <a
            href={`https://explorer.solana.com/address/${verified.receipt}?cluster=devnet`}
            target="_blank"
            rel="noreferrer"
          >
            Inspect receipt ↗
          </a>
        </p>
      )}
      <p className="muted">
        A matching receipt proves that this publisher recorded this fingerprint.
        It does not prove the evidence is true, establish ownership, or identify
        the origin of deposited funds. Devnet may reset; the program may remain
        upgradeable.
      </p>
    </div>
  );
}
