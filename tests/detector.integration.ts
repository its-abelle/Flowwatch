import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { pool } from "../src/server/db";
import { replayFixture } from "../src/server/replay";
import { fixture, type Scenario } from "../src/core/fixtures";
import { type Fixture, transferId } from "../src/core/types";
import { detect } from "../src/server/detector";
import { singleUser } from "./single-user";

let single: Awaited<ReturnType<typeof singleUser>> | null = null;
const testOperator = `integration-${randomUUID()}`;
before(async () => {
  if (process.env.PG_SINGLE_DATA) {
    single = await singleUser(process.env.PG_SINGLE_DATA);
    pool.query = single.query as typeof pool.query;
    pool.connect = (async () => single) as typeof pool.connect;
  }
  await pool.query(
    await readFile(
      new URL("../migrations/001_init.sql", import.meta.url),
      "utf8",
    ),
  );
});
after(async () => {
  await pool.query(
    "DELETE FROM notifications WHERE case_id IN (SELECT id FROM cases WHERE operator=$1)",
    [testOperator],
  );
  await pool.query(
    "DELETE FROM case_links WHERE case_id IN (SELECT id FROM cases WHERE operator=$1)",
    [testOperator],
  );
  for (const table of [
    "cases",
    "replay_runs",
    "labels",
    "credits",
    "transfers",
  ])
    await pool.query(`DELETE FROM ${table} WHERE operator=$1`, [testOperator]);
  if (single) await single.end();
  else await pool.end();
});

let counter = 0;
function data(key: Scenario = "B"): Fixture {
  const f = fixture(key);
  const dataset = `${testOperator}-${key}-${++counter}`;
  f.scope.dataset = dataset;
  f.scope.operator = testOperator;
  for (const t of f.transfers) {
    t.dataset = dataset;
    t.operator = testOperator;
  }
  return f;
}
async function stats(f: Fixture) {
  return (
    await pool.query(
      `SELECT c.id,c.priority,c.source_role,c.context,c.status,c.decision_reason,COUNT(DISTINCT l.customer)::int customers,COUNT(l.deposit_id)::int deposits,SUM(t.amount)::text amount
    FROM cases c JOIN case_links l ON l.case_id=c.id JOIN transfers t ON (t.operator,t.network,t.dataset,t.id)=(c.operator,c.network,c.dataset,l.deposit_id)
    WHERE c.dataset=$1 GROUP BY c.id`,
      [f.scope.dataset],
    )
  ).rows;
}
test("A: a 10,000 demo USDC deposit produces no case; missing upstream history is visible", async () => {
  const f = data("A"),
    r = await replayFixture(f);
  assert.equal((await stats(f)).length, 0);
  assert.equal(r?.coverage.length, 1);
});
test("B: opens at customer three, updates to six, exactly 4,800 and one opening preview", async () => {
  const f = data();
  const initial = structuredClone(f);
  initial.transfers = initial.transfers.filter(
    (t) =>
      t.signature.includes("funding") ||
      Number(t.signature.split("-").at(-1)) <= 2,
  );
  initial.credits = initial.credits.slice(0, 2);
  await replayFixture(initial);
  assert.equal((await stats(f)).length, 0);
  initial.transfers.push(
    f.transfers.find((t) => t.signature.endsWith("deposit-3"))!,
  );
  initial.credits.push(f.credits[2]);
  await replayFixture(initial);
  const opened = (await stats(f))[0];
  assert.equal(opened.source_role, null);
  assert.equal(opened.context, "No independently verified source context.");
  assert.equal(opened.customers, 3);
  assert.equal(opened.amount, "2400000000");
  await replayFixture(f);
  const rows = await stats(f);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, opened.id);
  assert.equal(rows[0].customers, 6);
  assert.equal(rows[0].deposits, 6);
  assert.equal(rows[0].amount, "4800000000");
  const n = await pool.query(
    "SELECT payload FROM notifications WHERE case_id=$1",
    [opened.id],
  );
  assert.equal(n.rows.length, 1);
  assert.equal(n.rows[0].payload.customerCount, 3);
  assert.equal(n.rows[0].payload.amountBaseUnits, "2400000000");
  assert(!JSON.stringify(n.rows[0].payload).includes("customer-B"));
});
test("C: independently labeled payroll retains all evidence and lowers priority", async () => {
  const f = data("C");
  await replayFixture(f);
  const rows = await stats(f);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].source_role, "payroll");
  assert.equal(rows[0].priority, "lower");
  assert.equal(rows[0].deposits, 6);
});
test("D: shared vault is excluded, with six visible exclusion reasons", async () => {
  const f = data("D"),
    result = await replayFixture(f);
  assert.equal((await stats(f)).length, 0);
  assert.equal(result?.exclusions.length, 6);
  assert(
    result?.exclusions.every(
      (e) => e.role === "vault" && e.reason.includes("Orca"),
    ),
  );
});
test("duplicate delivery, batch inner transfers, repeated funding, and full replay do not inflate totals", async () => {
  const f = data();
  f.transfers.push(...structuredClone(f.transfers));
  const extra = structuredClone(f.transfers[0]);
  extra.innerIndex = 20;
  extra.eventTime = "2026-01-14T23:00:00.000Z";
  f.transfers.push(extra);
  await replayFixture(f);
  await replayFixture(f);
  const rows = await stats(f);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].deposits, 6);
  assert.equal(rows[0].amount, "4800000000");
  assert.equal(
    (
      await pool.query(
        "SELECT COUNT(*)::int n FROM notifications WHERE case_id=$1",
        [rows[0].id],
      )
    ).rows[0].n,
    1,
  );
});
test("dismissing a case survives replay and later deposits", async () => {
  const f = data();
  const initial = structuredClone(f);
  initial.transfers = initial.transfers.filter(
    (t) =>
      t.signature.includes("funding") ||
      Number(t.signature.split("-").at(-1)) <= 3,
  );
  initial.credits = initial.credits.slice(0, 3);
  await replayFixture(initial);
  const id = (await stats(f))[0].id;
  await pool.query(
    "UPDATE cases SET status='dismissed',decision_reason='Known business context' WHERE id=$1",
    [id],
  );
  await replayFixture(f);
  const c = (await stats(f))[0];
  assert.equal(c.id, id);
  assert.equal(c.status, "dismissed");
  assert.equal(c.decision_reason, "Known business context");
  assert.equal(c.deposits, 6);
});
for (const kind of [
  "different-mint",
  "failed",
  "not-finalized",
  "funding-after",
  "too-old",
  "unresolved-sender",
  "unresolved-recipient",
] as const)
  test(`nonqualifying funding: ${kind}`, async () => {
    const f = data();
    for (const t of f.transfers.filter((t) =>
      t.signature.includes("funding"),
    )) {
      if (kind === "different-mint") t.mint = "fictional-other-mint";
      if (kind === "failed") t.successful = false;
      if (kind === "not-finalized") t.finalized = false;
      if (kind === "funding-after") t.eventTime = "2026-01-16T09:00:00.000Z";
      if (kind === "too-old") t.eventTime = "2026-01-01T09:00:00.000Z";
      if (kind === "unresolved-sender") t.sender = null;
      if (kind === "unresolved-recipient") t.recipient = null;
    }
    const r = await replayFixture(f);
    assert.equal((await stats(f)).length, 0);
    assert.equal(r?.coverage.length, 6);
  });
test("unresolved deposit ownership and uncredited public deposits do not count", async () => {
  const f = data();
  f.transfers
    .filter((t) => t.signature.includes("deposit"))
    .forEach((t) => (t.sender = null));
  assert.equal((await replayFixture(f))?.coverage.length, 6);
  assert.equal((await stats(f)).length, 0);
  const publicOnly = data();
  publicOnly.credits = [];
  await replayFixture(publicOnly);
  assert.equal((await stats(publicOnly)).length, 0);
});
test("customers must be distinct, even when sender wallets differ", async () => {
  const f = data();
  f.credits.forEach((c) => (c.customer = "one-fictional-customer"));
  await replayFixture(f);
  assert.equal((await stats(f)).length, 0);
});
test("sender wallets must be distinct, even when customer credits differ", async () => {
  const f = data();
  for (const t of f.transfers) {
    if (t.signature.includes("funding")) t.recipient = "same-wallet";
    else t.sender = "same-wallet";
  }
  await replayFixture(f);
  assert.equal((await stats(f)).length, 0);
});
test("rolling deposit window uses historical event time, not wall clock", async () => {
  const f = data();
  f.transfers
    .filter((t) => t.signature.includes("deposit"))
    .forEach(
      (t, i) =>
        (t.eventTime = `2026-01-${String(15 + i * 2).padStart(2, "0")}T09:00:00.000Z`),
    );
  await replayFixture(f);
  assert.equal((await stats(f)).length, 0);
});
test("a new separated episode opens a second case; replay preserves both", async () => {
  const f = data();
  await replayFixture(f);
  const next = structuredClone(f);
  next.transfers.forEach((t) => {
    t.signature += "-episode2";
    t.eventTime = new Date(
      new Date(t.eventTime).getTime() + 10 * 86400000,
    ).toISOString();
  });
  next.credits = next.transfers
    .filter((t) => t.signature.includes("deposit"))
    .map((t, i) => ({
      transferId: transferId(t),
      customer: `fictional-next-${i}`,
    }));
  await replayFixture(next);
  await replayFixture(f);
  assert.equal((await stats(f)).length, 2);
});
test("late earlier deposits join the existing case and retain its review decision", async () => {
  const f = data(),
    late = structuredClone(f);
  late.transfers = late.transfers.filter(
    (t) =>
      t.signature.includes("funding") ||
      Number(t.signature.split("-").at(-1)) >= 4,
  );
  late.credits = late.credits.slice(3);
  await replayFixture(late);
  const id = (await stats(f))[0].id;
  await pool.query(
    "UPDATE cases SET status='escalated',decision_reason='Review underway' WHERE id=$1",
    [id],
  );
  await replayFixture(f);
  const rows = await stats(f);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, id);
  assert.equal(rows[0].deposits, 6);
  assert.equal(rows[0].status, "escalated");
});
test("scope prevents cross-dataset, operator, network and exact-mint joins", async () => {
  for (const field of ["dataset", "operator", "network", "mint"] as const) {
    const f = data();
    const db = await pool.connect();
    try {
      await replayFixture(f);
      const other = {
        ...f.scope,
        [field]: field === "network" ? "mainnet-beta" : "different",
      } as typeof f.scope;
      await db.query("BEGIN");
      const r = await detect(db, other, "2026-01-15T14:00:00Z");
      assert.equal(r.cases.length, 0);
      await db.query("ROLLBACK");
    } finally {
      db.release();
    }
  }
});

test("later ingestion refreshes the selected funding record for an existing link", async () => {
  const f = data();
  await replayFixture(f);
  const newer = {
    ...f.transfers[0],
    innerIndex: 20,
    eventTime: "2026-01-14T23:00:00Z",
  };
  f.transfers.push(newer);
  await replayFixture(f);
  const [c] = await stats(f);
  assert.equal(c.deposits, 6);
  const result = await pool.query(
    "SELECT funding_id FROM case_links WHERE case_id=$1 AND deposit_id=$2",
    [c.id, f.credits[0].transferId],
  );
  assert.equal(result.rows[0].funding_id, transferId(newer));
});
