import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { type Scope, roleEffect, type Role } from "../core/types";

export type Config = {
  minCustomers: number;
  depositHours: number;
  fundingDays: number;
};
export function config(): Config {
  const result = {
    minCustomers: Number(process.env.DETECTION_MIN_CUSTOMERS ?? 3),
    depositHours: Number(process.env.DETECTION_DEPOSIT_HOURS ?? 24),
    fundingDays: Number(process.env.DETECTION_FUNDING_DAYS ?? 7),
  };
  if (
    !Number.isInteger(result.minCustomers) ||
    result.minCustomers < 2 ||
    !Number.isFinite(result.depositHours) ||
    result.depositHours <= 0 ||
    !Number.isFinite(result.fundingDays) ||
    result.fundingDays <= 0
  )
    throw new Error("Invalid detection configuration");
  return result;
}
export const scopeValues = (s: Scope) => [
  s.operator,
  s.network,
  s.dataset,
  s.mint,
];
// SQL is the authoritative join: ownership, exact scope/mint, success, finality and event time.
export async function detect(
  db: PoolClient,
  scope: Scope,
  asOf: string,
  rule = config(),
) {
  const args = [
    ...scopeValues(scope),
    asOf,
    rule.depositHours,
    rule.fundingDays,
  ];
  const { rows } = await db.query(
    `
    WITH deposits AS (
      SELECT d.*, c.customer FROM transfers d JOIN credits c
      ON (c.operator,c.network,c.dataset,c.transfer_id)=(d.operator,d.network,d.dataset,d.id)
      WHERE d.operator=$1 AND d.network=$2 AND d.dataset=$3 AND d.mint=$4
        AND d.event_time <= $5::timestamptz AND d.event_time >= $5::timestamptz - make_interval(hours => $6::int)
    )
    SELECT d.id deposit_id,d.customer,d.sender wallet,d.amount::text,d.event_time deposit_time,
      d.successful AND d.finalized AND d.sender IS NOT NULL AND d.recipient IS NOT NULL deposit_valid,
      f.id funding_id,f.sender source,f.source_account,f.event_time funding_time,
      l.role,COALESCE(l.reason,'No independently verified source context.') context,
      COALESCE(l.source,'unlabeled') label_source
    FROM deposits d LEFT JOIN transfers f ON f.operator=d.operator AND f.network=d.network AND f.dataset=d.dataset AND f.mint=d.mint
      AND f.recipient=d.sender AND f.sender IS NOT NULL AND f.recipient IS NOT NULL
      AND f.successful AND f.finalized AND f.event_time < d.event_time
      AND f.event_time >= d.event_time - make_interval(days => $7::int)
    LEFT JOIN LATERAL (
      SELECT role,reason,source FROM labels WHERE operator=$1 AND network=$2 AND dataset=$3
        AND account IN(f.sender,f.source_account)
      ORDER BY CASE WHEN role IN ('pool','vault','router') THEN 0 WHEN role='payroll' THEN 1 ELSE 2 END LIMIT 1
    ) l ON true
    ORDER BY d.event_time,d.id,f.event_time DESC,f.id`,
    args,
  );
  const groups = new Map<string, typeof rows>();
  const coverage = new Map<string, { depositId: string; reason: string }>();
  const exclusions: {
    depositId: string;
    source: string;
    role: string;
    reason: string;
    labelSource: string;
  }[] = [];
  const validFunding = new Set<string>();
  for (const row of rows) {
    if (!row.deposit_valid) {
      coverage.set(row.deposit_id, {
        depositId: row.deposit_id,
        reason:
          "Insufficient coverage: deposit failed, is not finalized, or ownership is unresolved.",
      });
      continue;
    }
    if (!row.funding_id) {
      coverage.set(row.deposit_id, {
        depositId: row.deposit_id,
        reason:
          "Insufficient coverage: no resolved, successful, finalized upstream funding in the seven-day lookback (configurable).",
      });
      continue;
    }
    validFunding.add(row.deposit_id);
    if (roleEffect(row.role as Role | null) === "exclude") {
      exclusions.push({
        depositId: row.deposit_id,
        source: row.source,
        role: row.role,
        reason: row.context,
        labelSource: row.label_source,
      });
      continue;
    }
    const group = groups.get(row.source) ?? [];
    if (!group.some((r) => r.deposit_id === row.deposit_id)) group.push(row);
    groups.set(row.source, group);
  }
  for (const id of validFunding) coverage.delete(id);
  const touched: string[] = [];
  for (const [source, links] of groups) {
    if (
      new Set(links.map((l) => l.customer)).size < rule.minCustomers ||
      new Set(links.map((l) => l.wallet)).size < rule.minCustomers
    )
      continue;
    // Require a matching of distinct customers to distinct wallets (not just two independent counts).
    const matched = new Map<string, string>();
    const customers = [...new Set(links.map((l) => l.customer))];
    function assign(customer: string, seen: Set<string>): boolean {
      for (const wallet of new Set(
        links.filter((l) => l.customer === customer).map((l) => l.wallet),
      )) {
        if (seen.has(wallet)) continue;
        seen.add(wallet);
        if (!matched.has(wallet) || assign(matched.get(wallet)!, seen)) {
          matched.set(wallet, customer);
          return true;
        }
      }
      return false;
    }
    if (
      customers.filter((c) => assign(c, new Set())).length < rule.minCustomers
    )
      continue;
    const existing = await db.query(
      `SELECT id FROM cases WHERE operator=$1 AND network=$2 AND dataset=$3 AND mint=$4 AND source=$5
      AND opened_event <= $6::timestamptz + make_interval(hours => $7::int) AND last_event >= $6::timestamptz - make_interval(hours => $7::int) ORDER BY opened_event LIMIT 1`,
      [...scopeValues(scope), source, asOf, rule.depositHours],
    );
    const id =
      existing.rows[0]?.id ??
      "FW-" +
        createHash("sha256")
          .update(JSON.stringify([...scopeValues(scope), source, asOf]))
          .digest("hex")
          .slice(0, 12);
    const payroll = links.find((link) => link.role === "payroll");
    const labeled = payroll ?? links.find((link) => link.role === "wallet");
    await db.query(
      `INSERT INTO cases(id,operator,network,dataset,mint,source,priority,context,opened_event,last_event,source_role)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10) ON CONFLICT(id) DO UPDATE SET opened_event=LEAST(cases.opened_event,EXCLUDED.opened_event),last_event=GREATEST(cases.last_event,EXCLUDED.last_event), priority=EXCLUDED.priority,context=EXCLUDED.context,source_role=EXCLUDED.source_role`,
      [
        id,
        ...scopeValues(scope),
        source,
        payroll ? "lower" : "standard",
        labeled?.context ?? links[0].context,
        asOf,
        labeled?.role ?? null,
      ],
    );
    for (const link of links)
      await db.query(
        "INSERT INTO case_links(case_id,deposit_id,funding_id,customer) VALUES($1,$2,$3,$4) ON CONFLICT(case_id,deposit_id) DO UPDATE SET funding_id=EXCLUDED.funding_id WHERE case_links.funding_id IS DISTINCT FROM EXCLUDED.funding_id",
        [id, link.deposit_id, link.funding_id, link.customer],
      );
    const total = await db.query(
      `SELECT COUNT(DISTINCT cl.customer)::int customers,SUM(t.amount)::text amount FROM case_links cl JOIN cases c ON c.id=cl.case_id JOIN transfers t ON (t.operator,t.network,t.dataset,t.id)=(c.operator,c.network,c.dataset,cl.deposit_id) WHERE c.id=$1`,
      [id],
    );
    // Transactional outbox: unique case key means one opening preview, even under replay/concurrency.
    await db.query(
      `INSERT INTO notifications(case_id,payload) VALUES($1,$2) ON CONFLICT DO NOTHING`,
      [
        id,
        JSON.stringify({
          caseId: id,
          customerCount: total.rows[0].customers,
          amountBaseUnits: total.rows[0].amount,
        }),
      ],
    );
    touched.push(id);
  }
  await db.query(
    `INSERT INTO replay_runs(operator,network,dataset,mint,as_of,coverage,exclusions) VALUES($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT(operator,network,dataset,mint) DO UPDATE SET as_of=EXCLUDED.as_of,coverage=EXCLUDED.coverage,exclusions=EXCLUDED.exclusions,replayed_at=now()`,
    [
      ...scopeValues(scope),
      asOf,
      JSON.stringify([...coverage.values()]),
      JSON.stringify(exclusions),
    ],
  );
  return { cases: touched, coverage: [...coverage.values()], exclusions };
}
