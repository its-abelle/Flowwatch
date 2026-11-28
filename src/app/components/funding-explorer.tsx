"use client";

import { useState } from "react";
import Link from "next/link";
import { amount } from "../../core/types";

type EvidenceTransfer = {
  id: string;
  sender: string | null;
  recipient: string | null;
  amount: string;
  event_time: string;
  outer_index: number;
  inner_index: number | null;
};
type EvidenceLink = {
  customer: string;
  funding: EvidenceTransfer;
  deposit: EvidenceTransfer;
};

export function FundingExplorer({
  source,
  sourceLabel,
  links,
}: {
  source: string;
  sourceLabel: string;
  links: EvidenceLink[];
}) {
  const [selectedId, setSelectedId] = useState(links[0]?.deposit.id);
  const selected =
    links.find((link) => link.deposit.id === selectedId) ?? links[0];
  if (!selected) return <p>No linked transfers are available.</p>;
  const total = links
    .reduce((sum, link) => sum + BigInt(link.deposit.amount), 0n)
    .toString();
  const elapsedHours =
    (Date.parse(selected.deposit.event_time) -
      Date.parse(selected.funding.event_time)) /
    3600000;
  const timestamp = (value: string) =>
    new Date(value).toISOString().replace("T", " ").slice(0, 19) + " UTC";

  return (
    <div className="investigation">
      <div className="graph-heading">
        <h2>Trace the funding</h2>
        <span>Select a deposit to inspect both transfers</span>
      </div>
      <div className="funding-graph">
        <div className="graph-node source-node">
          <span className="node-symbol" aria-hidden="true">
            ↗
          </span>
          <small>Common upstream source</small>
          <code>{source}</code>
          <span className="badge">{sourceLabel}</span>
        </div>
        <div className="graph-connector" aria-hidden="true">
          →
        </div>
        <div
          className="wallet-list"
          role="group"
          aria-label="Select a credited deposit"
        >
          {links.map((link, index) => (
            <button
              key={link.deposit.id}
              type="button"
              aria-pressed={selected.deposit.id === link.deposit.id}
              onClick={() => setSelectedId(link.deposit.id)}
            >
              <span className="wallet-number" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span>
                <strong>{link.deposit.sender ?? "Unresolved sender"}</strong>
                <small>{link.customer}</small>
              </span>
              <span className="wallet-amount">
                {amount(link.deposit.amount)}
                <small>demo USDC</small>
              </span>
            </button>
          ))}
        </div>
        <div className="graph-connector" aria-hidden="true">
          →
        </div>
        <div className="graph-node destination-node">
          <span className="node-symbol" aria-hidden="true">
            ▤
          </span>
          <small>Operator-credited deposits</small>
          <strong>
            {amount(total)} <span>demo USDC</span>
          </strong>
          <span>
            {links.length} deposits ·{" "}
            {new Set(links.map((link) => link.customer)).size} customers
          </span>
        </div>
      </div>
      <div className="selected-evidence" aria-live="polite" aria-atomic="true">
        <div className="evidence-title">
          <strong>{selected.customer}</strong>
          <span>
            Funding preceded deposit by{" "}
            {elapsedHours.toLocaleString("en-US", { maximumFractionDigits: 1 })}{" "}
            hours
          </span>
        </div>
        <div className="transfer-pair">
          {[
            { title: "Upstream funding", transfer: selected.funding },
            { title: "Credited deposit", transfer: selected.deposit },
          ].map(({ title, transfer }) => (
            <div key={title}>
              <small>{title}</small>
              <strong>{amount(transfer.amount)} demo USDC</strong>
              <p>
                <code>{transfer.sender}</code> →{" "}
                <code>{transfer.recipient}</code>
              </p>
              <time dateTime={transfer.event_time}>
                {timestamp(transfer.event_time)}
              </time>
              <Link href={`/transfers/${encodeURIComponent(transfer.id)}`}>
                Inspect transfer · outer {transfer.outer_index} / inner{" "}
                {transfer.inner_index ?? "—"} ↗
              </Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
