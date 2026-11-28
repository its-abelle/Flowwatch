import { pool } from "../../../../server/db";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ signature: string }> },
) {
  const { signature } = await params;
  const result = await pool.query(
    "SELECT raw_response FROM rpc_evidence WHERE signature=$1 AND network='mainnet-beta'",
    [signature],
  );
  if (!result.rows.length) return new Response("Not found", { status: 404 });
  return new Response(result.rows[0].raw_response, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
