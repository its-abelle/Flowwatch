import Link from "next/link";
import { scenarios, type Scenario } from "../core/fixtures";
import { amount } from "../core/types";
import { cases, runSummary } from "../server/queries";
import { replayAction } from "./actions";
import { SubmitButton } from "./components/submit-button";
export const dynamic = "force-dynamic";
export default async function Inbox({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const key: Scenario =
    params.scenario && Object.hasOwn(scenarios, params.scenario)
      ? (params.scenario as Scenario)
      : "B";
  let rows: Awaited<ReturnType<typeof cases>> = [],
    run: Awaited<ReturnType<typeof runSummary>> = null,
    error = params.error;
  try {
    [rows, run] = await Promise.all([
      cases(`scenario-${key}`),
      runSummary(`scenario-${key}`),
    ]);
  } catch (e) {
    error = `Database unavailable. Run migrations first. ${(e as Error).message}`;
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Deposit review</h1>
          <p>Understand who funded the wallets behind credited deposits.</p>
        </div>
        <Link className="button secondary" href="/genuine">
          Inspect genuine Orca swap ↗
        </Link>
      </div>
      <div className="notice">
        <strong>Synthetic workspace</strong>
        <span>
          Fictional wallets, customers, and USDC transfers. Genuine mainnet
          activity is isolated on its own page.
        </span>
      </div>
      <section className="scenario-runner" aria-labelledby="replay-heading">
        <div className="section-heading">
          <h2 id="replay-heading">Replay a scenario</h2>
          <span>Event time · January 14–15, 2026 UTC</span>
        </div>
        <div
          className="scenario-tabs"
          role="navigation"
          aria-label="Demo scenario"
        >
          {Object.entries(scenarios).map(([k, s]) => (
            <Link
              key={k}
              className={key === k ? "selected" : ""}
              aria-current={key === k ? "page" : undefined}
              href={`/?scenario=${k}`}
            >
              <span>{k}</span>
              {s.title}
            </Link>
          ))}
        </div>
        <div className="replay-bar">
          <div>
            <h3>{scenarios[key].title}</h3>
            <p>{scenarios[key].description}</p>
          </div>
          <form action={replayAction}>
            <input type="hidden" name="scenario" value={key} />
            <SubmitButton pendingLabel="Replaying deposits…">
              Replay scenario {key} <span aria-hidden="true">↻</span>
            </SubmitButton>
          </form>
        </div>
        <p className="muted">
          Replay preserves review decisions and counts each deposit once.
        </p>
      </section>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {params.replayed && !error && (
        <div className="success" role="status">
          Scenario {key} replayed and persisted in PostgreSQL.
        </div>
      )}
      <section className="inbox-section">
        <div className="section-heading">
          <h2>
            Case inbox <span className="count">{rows.length}</span>
          </h2>
          <span>Only scenario {key} · Demo USDC</span>
        </div>
        {rows.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Finding / common source</th>
                  <th>Customers</th>
                  <th>Deposits</th>
                  <th>Aggregate deposits</th>
                  <th>Priority / status</th>
                  <th>
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link className="finding" href={`/cases/${c.id}`}>
                        Shared funding detected
                      </Link>
                      <code>{c.source}</code>
                      <small>{c.id}</small>
                    </td>
                    <td className="numeric">{c.customers}</td>
                    <td className="numeric">{c.deposits}</td>
                    <td className="numeric">
                      <strong>{amount(c.amount)}</strong> demo USDC
                    </td>
                    <td>
                      <span className={`badge status-${c.status}`}>
                        {c.status}
                      </span>
                      <small>{c.priority} priority</small>
                    </td>
                    <td>
                      <Link
                        className="button secondary"
                        href={`/cases/${c.id}`}
                      >
                        Review →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <h3>{run ? "No shared-wallet-funder cases" : "Ready to replay"}</h3>
            <p>
              {run
                ? key === "D"
                  ? "The common source is a labeled pool vault. Protocol infrastructure is excluded from this rule."
                  : "The distinct-customer and wallet threshold was not met. Deposit size alone is not a trigger."
                : "Choose Replay above to ingest the fixture, join private credits, and run detection in PostgreSQL."}
            </p>
          </div>
        )}
      </section>
      {run && (
        <section>
          <div className="section-heading">
            <h2>Coverage & source context</h2>
            <span>
              As of{" "}
              {new Date(run.as_of).toISOString().replace("T", " ").slice(0, 19)}{" "}
              UTC
            </span>
          </div>
          <p>
            {run.coverage.length ? (
              <strong>
                Insufficient coverage for {run.coverage.length} credited
                deposit(s).
              </strong>
            ) : (
              <strong>
                Qualifying upstream history is present for all credited deposits
                in this replay window.
              </strong>
            )}{" "}
            Coverage describes the detection window ending at the latest
            credited deposit. Earlier windows are outside this summary.
          </p>
          {run.coverage.map((c: { depositId: string; reason: string }) => (
            <p key={c.depositId} className="coverage">
              <Link href={`/transfers/${encodeURIComponent(c.depositId)}`}>
                Inspect deposit
              </Link>{" "}
              · {c.reason}
            </p>
          ))}
          {!!run.exclusions.length && (
            <div className="context">
              <h3>
                {
                  new Set(
                    run.exclusions.map(
                      (e: { depositId: string }) => e.depositId,
                    ),
                  ).size
                }{" "}
                deposits excluded from common-funder candidates
              </h3>
              <p>{run.exclusions[0].reason}</p>
              <p>
                The same <code>pool / vault / router</code> source-role policy
                applies to roles decoded from the genuine Orca instruction.
              </p>
              <a
                href={
                  /^https?:\/\//i.test(run.exclusions[0].labelSource)
                    ? run.exclusions[0].labelSource
                    : undefined
                }
                target="_blank"
                rel="noreferrer"
              >
                Official Orca account-role layout ↗
              </a>
              <details>
                <summary>Inspect every exclusion</summary>
                {run.exclusions.map(
                  (
                    e: {
                      depositId: string;
                      source: string;
                      role: string;
                      reason: string;
                    },
                    i: number,
                  ) => (
                    <p key={i}>
                      <Link
                        href={`/transfers/${encodeURIComponent(e.depositId)}`}
                      >
                        {e.depositId}
                      </Link>{" "}
                      · {e.source} · {e.role}
                      <br />
                      {e.reason}
                    </p>
                  ),
                )}
              </details>
            </div>
          )}
        </section>
      )}
      <aside className="rule">
        <strong>Rule in use</strong>
        <p>
          At least {process.env.DETECTION_MIN_CUSTOMERS ?? 3} distinct credited
          customers and sender wallets within{" "}
          {process.env.DETECTION_DEPOSIT_HOURS ?? 24} hours, funded by one
          wallet before their deposits and within{" "}
          {process.env.DETECTION_FUNDING_DAYS ?? 7} days. Exact operator,
          network, dataset, and USDC mint.
        </p>
        <p>
          Common ownership, criminal intent, and the origin of particular
          deposited funds remain unknown.
        </p>
      </aside>
    </>
  );
}
