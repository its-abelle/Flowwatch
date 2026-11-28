import Link from "next/link";
import { notFound } from "next/navigation";
import { pool } from "../../../server/db";
import { amount } from "../../../core/types";
export const dynamic = "force-dynamic";
export default async function TransferPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await pool.query(
    `SELECT * FROM transfers WHERE id=$1 AND operator='demo-offramp' AND network='synthetic'`,
    [id],
  );
  const t = result.rows[0];
  if (!t) notFound();
  const credits = await pool.query(
    "SELECT customer FROM credits WHERE operator=$1 AND network=$2 AND dataset=$3 AND transfer_id=$4",
    [t.operator, t.network, t.dataset, t.id],
  );
  return (
    <>
      <Link className="back" href={`/?scenario=${t.dataset.slice(-1)}`}>
        ← Scenario inbox
      </Link>
      <h1>Synthetic transfer record</h1>
      <div className="notice">
        <strong>Fictional evidence</strong>
        <span>
          This record exists locally. It is not a Solana signature and has no
          Explorer link.
        </span>
      </div>
      <h2>{amount(t.amount)} demo USDC</h2>
      <p>
        <code>{t.sender ?? "unresolved"}</code> →{" "}
        <code>{t.recipient ?? "unresolved"}</code>
      </p>
      <p>
        Private operator credit:{" "}
        <strong>
          {credits.rows[0]?.customer ?? "No customer credit record"}
        </strong>
      </p>
      <pre>{JSON.stringify(t, null, 2)}</pre>
    </>
  );
}
