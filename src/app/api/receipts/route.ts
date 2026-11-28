import { makeSnapshot } from "../../../server/snapshots";
import { prepareReceipt, verifyReceipt } from "../../../server/receipts";
import { fingerprint, type Snapshot } from "../../../core/receipt";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const snapshot = await makeSnapshot(
      new URL(request.url).searchParams.get("target") || "",
    );
    return Response.json(
      {
        snapshot,
        digest: await fingerprint(snapshot),
        configured: Boolean(process.env.FLOWWATCH_RECEIPT_PROGRAM_ID),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
export async function POST(request: Request) {
  // The unauthenticated demo is localhost-only. Prevent cross-origin wallet workflow requests.
  if (
    request.headers.get("origin") &&
    request.headers.get("origin") !== new URL(request.url).origin
  )
    return Response.json({ error: "Origin mismatch" }, { status: 403 });
  try {
    const text = await request.text();
    if (text.length > 1_000_000) throw new Error("Snapshot too large");
    const body = JSON.parse(text) as {
      action: string;
      target: string;
      publisher: string;
      snapshot: Snapshot;
    };
    if (body.action === "prepare")
      return Response.json(
        await prepareReceipt(await makeSnapshot(body.target), body.publisher),
      );
    if (body.action === "verify")
      return Response.json(await verifyReceipt(body.snapshot, body.publisher));
    throw new Error("Unknown receipt action");
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
