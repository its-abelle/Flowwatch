import { pool } from "./db";
export type CaseRow = {
  id: string;
  operator: string;
  network: string;
  dataset: string;
  mint: string;
  source: string;
  priority: string;
  source_role: "payroll" | "wallet" | null;
  context: string;
  status: string;
  decision_reason: string | null;
  opened_event: Date;
  last_event: Date;
  customers: number;
  deposits: number;
  amount: string;
};
type StoredTransfer = {
  id: string;
  signature: string;
  sender: string | null;
  recipient: string | null;
  amount: string;
  event_time: string;
  outer_index: number;
  inner_index: number | null;
};
type CaseLink = {
  customer: string;
  funding: StoredTransfer;
  deposit: StoredTransfer;
};
type StoredCase = Omit<CaseRow, "customers" | "deposits" | "amount">;
export async function cases(dataset: string) {
  return (
    await pool.query<CaseRow>(
      `SELECT c.*,COUNT(DISTINCT l.customer)::int customers,COUNT(l.deposit_id)::int deposits,COALESCE(SUM(t.amount),0)::text amount
    FROM cases c LEFT JOIN case_links l ON l.case_id=c.id LEFT JOIN transfers t ON (t.operator,t.network,t.dataset,t.id)=(c.operator,c.network,c.dataset,l.deposit_id)
    WHERE c.operator='demo-offramp' AND c.network='synthetic' AND c.dataset=$1 GROUP BY c.id ORDER BY c.opened_event DESC`,
      [dataset],
    )
  ).rows;
}
export async function caseDetail(id: string) {
  const result = await pool.query<StoredCase>(
    "SELECT * FROM cases WHERE id=$1 AND operator='demo-offramp' AND network='synthetic'",
    [id],
  );
  const row = result.rows[0];
  if (!row) return null;
  const links = await pool.query<CaseLink>(
    `SELECT l.customer,to_jsonb(f) || jsonb_build_object('amount',f.amount::text) funding,to_jsonb(d) || jsonb_build_object('amount',d.amount::text) deposit FROM case_links l JOIN cases c ON c.id=l.case_id
    JOIN transfers f ON (f.operator,f.network,f.dataset,f.id)=(c.operator,c.network,c.dataset,l.funding_id)
    JOIN transfers d ON (d.operator,d.network,d.dataset,d.id)=(c.operator,c.network,c.dataset,l.deposit_id)
    WHERE l.case_id=$1 ORDER BY d.event_time,d.id`,
    [id],
  );
  const alerts = await pool.query<{
    case_id: string;
    payload: { caseId: string; customerCount: number; amountBaseUnits: string };
  }>("SELECT * FROM notifications WHERE case_id=$1", [id]);
  return { ...row, links: links.rows, alerts: alerts.rows };
}
export async function runSummary(dataset: string) {
  return (
    (
      await pool.query(
        `SELECT * FROM replay_runs WHERE operator='demo-offramp' AND network='synthetic' AND dataset=$1`,
        [dataset],
      )
    ).rows[0] ?? null
  );
}
