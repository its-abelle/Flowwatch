"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { replay } from "../server/replay";
import { scenarios, type Scenario } from "../core/fixtures";
import { pool } from "../server/db";
import { discoverOrca, importOrca } from "../server/orca-import";

export async function replayAction(form: FormData) {
  const key = String(form.get("scenario"));
  if (!Object.hasOwn(scenarios, key)) throw new Error("Unknown scenario");
  let error: string | null = null;
  try {
    await replay(key as Scenario);
  } catch (e) {
    error = (e as Error).message;
  }
  revalidatePath("/");
  redirect(
    `/?scenario=${key}&${error ? `error=${encodeURIComponent(error)}` : "replayed=1"}`,
  );
}
export async function reviewAction(form: FormData) {
  const id = String(form.get("id")),
    decision = String(form.get("decision")),
    reason = String(form.get("reason") ?? "").trim();
  if (!["dismissed", "escalated"].includes(decision))
    throw new Error("Unknown review decision");
  if (decision === "dismissed" && (!reason || reason.length > 1000))
    redirect(
      `/cases/${encodeURIComponent(id)}?error=Provide+a+dismissal+reason+(1–1000+characters)`,
    );
  await pool.query(
    `UPDATE cases SET status=$2,decision_reason=$3,reviewed_at=now() WHERE id=$1 AND operator='demo-offramp' AND network='synthetic'`,
    [id, decision, reason || "Escalated for analyst review."],
  );
  revalidatePath("/");
  revalidatePath(`/cases/${id}`);
  redirect(`/cases/${id}`);
}
export async function orcaAction(form: FormData) {
  const signature = String(form.get("signature") ?? "").trim();
  let error: string | null = null;
  try {
    const result = signature
      ? await importOrca(signature)
      : await discoverOrca();
    (await cookies()).set(
      "orca-live-receipt",
      `${result.analysis.signature}|${result.retrievedAt}`,
      { httpOnly: true, sameSite: "strict", maxAge: 60 },
    );
  } catch (e) {
    error = `${(e as Error).message}${(e as Error & { cause?: Error }).cause ? `: ${(e as Error & { cause: Error }).cause.message}` : ""}`;
  }
  revalidatePath("/genuine");
  redirect(`/genuine${error ? `?error=${encodeURIComponent(error)}` : ""}`);
}
