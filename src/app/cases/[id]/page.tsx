import { EvidenceReceipt } from "../../components/evidence-receipt";
import Link from "next/link";
import { notFound } from "next/navigation";
import { caseDetail } from "../../../server/queries";
import { amount } from "../../../core/types";
import { reviewAction } from "../../actions";
import { FundingExplorer } from "../../components/funding-explorer";
import { PrintCase, SubmitButton } from "../../components/submit-button";
export const dynamic = "force-dynamic";
const time = (s: string | Date) =>
  new Date(s).toISOString().replace("T", " ").slice(0, 19) + " UTC";
export default async function Detail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params,
    query = await searchParams,
    c = await caseDetail(id);
  if (!c) notFound();
  const total = c.links
    .reduce((n, l) => n + BigInt(l.deposit.amount), 0n)
    .toString();
  const customers = new Set(c.links.map((l) => l.customer)).size;
  return (
    <>
      <Link className="back" href={`/?scenario=${c.dataset.slice(-1)}`}>
        ← Case inbox · Scenario {c.dataset.slice(-1)}
      </Link>
      <div className="page-heading">
        <div>
          <p className="meta">
            {id} · Synthetic case · {c.status}
          </p>
          <h1>Shared funding detected</h1>
          <p>
            {customers} separately credited customers deposited{" "}
            <strong>{amount(total)} demo USDC</strong> from wallets funded by{" "}
            <code>{c.source}</code>.
          </p>
        </div>
        <div className="case-tools">
          <span className={`badge status-${c.status}`}>
            {c.status} · {c.priority} priority
          </span>
          <PrintCase />
        </div>
      </div>
      <div className="notice">
        <strong>Observation for review</strong>
        <span>
          Common ownership, criminal intent, and the origin of particular
          deposited funds remain unknown. Funding and deposit amounts do not
          prove that the same funds moved through both transfers.
        </span>
      </div>
      <section>
        <FundingExplorer
          source={c.source}
          sourceLabel={
            c.priority === "lower"
              ? "Verified payroll (fixture)"
              : c.source_role === "wallet"
                ? "Wallet"
                : "Unlabeled · requires review"
          }
          links={c.links}
        />
      </section>
      <section className="context">
        <h2>Source context</h2>
        <p>{c.context}</p>
        <p>
          Pool, vault, and router sources are excluded. Verified payroll sources
          retain evidence and receive lower review priority.
        </p>
      </section>
      <section>
        <div className="section-heading">
          <h2>Transfer evidence</h2>
          <span>Two records per credited deposit · All times UTC</span>
        </div>
        <div className="table-scroll">
          <table className="evidence-table">
            <thead>
              <tr>
                <th>Fictional customer / sender</th>
                <th>Upstream funding transfer</th>
                <th>Operator-credited deposit</th>
              </tr>
            </thead>
            <tbody>
              {c.links.map((l) => (
                <tr key={l.deposit.id}>
                  <td>
                    <strong>{l.customer}</strong>
                    <code>{l.deposit.sender}</code>
                  </td>
                  <td>
                    <strong>{amount(l.funding.amount)} demo USDC</strong>
                    <small>{time(l.funding.event_time)}</small>
                    <Link
                      href={`/transfers/${encodeURIComponent(l.funding.id)}`}
                    >
                      {l.funding.signature}
                    </Link>
                    <small>
                      Outer {l.funding.outer_index} · Inner{" "}
                      {l.funding.inner_index ?? "—"} · Successful / finalized
                    </small>
                  </td>
                  <td>
                    <strong>{amount(l.deposit.amount)} demo USDC</strong>
                    <small>{time(l.deposit.event_time)}</small>
                    <Link
                      href={`/transfers/${encodeURIComponent(l.deposit.id)}`}
                    >
                      {l.deposit.signature}
                    </Link>
                    <small>
                      Outer {l.deposit.outer_index} · Inner{" "}
                      {l.deposit.inner_index ?? "—"} · Explicit operator credit
                    </small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <EvidenceReceipt target={`case:${id}`} />
      </section>
      <section className="review-section">
        <h2>Review decision</h2>
        {query.error && (
          <p className="error" role="alert">
            {query.error}
          </p>
        )}
        {c.decision_reason && (
          <p className="success">
            <strong>{c.status}</strong> · {c.decision_reason}
          </p>
        )}
        <form action={reviewAction} className="review-form">
          <input type="hidden" name="id" value={id} />
          <label htmlFor="reason">
            Review reason <span className="muted">(required to dismiss)</span>
          </label>
          <textarea
            id="reason"
            name="reason"
            maxLength={1000}
            rows={3}
            placeholder="Record the context behind your decision"
            defaultValue={c.decision_reason ?? ""}
          />
          <div className="actions">
            <SubmitButton
              name="decision"
              value="escalated"
              pendingLabel="Saving decision…"
            >
              Escalate for review
            </SubmitButton>
            <SubmitButton
              className="secondary"
              name="decision"
              value="dismissed"
              pendingLabel="Saving decision…"
            >
              Dismiss with reason
            </SubmitButton>
          </div>
        </form>
        <p className="muted">
          Reviews remain offchain. Replay preserves the current decision,
          including when more deposits join this case.
        </p>
      </section>
      <section className="alert-section">
        <h2>Opening alert preview</h2>
        <p>
          One local opening notification. Replays and case updates do not create
          another. No external messages are sent.
        </p>
        {c.alerts.map((a) => (
          <pre key={a.case_id}>{JSON.stringify(a.payload, null, 2)}</pre>
        ))}
        <p className="muted">
          This immutable opening snapshot records the threshold crossing. The
          case above shows the latest totals. Customer references are excluded
          from the alert.
        </p>
      </section>
    </>
  );
}
