/** Versioned canonical JSON: sorted object keys, ordered arrays, integer numbers only. */
export function canonical(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string")
    return JSON.stringify(value);
  if (typeof value === "number" && Number.isSafeInteger(value))
    return String(value);
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (
    typeof value === "object" &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    const object = value as Record<string, unknown>;
    return (
      "{" +
      Object.keys(object)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + canonical(object[k]))
        .join(",") +
      "}"
    );
  }
  throw new Error(
    "Snapshot must contain JSON values and safe integers; amounts must be strings.",
  );
}
export type Snapshot = {
  schema: "flowwatch-evidence/v1";
  kind: "synthetic-case" | "genuine-orca";
  evidenceNetwork: "synthetic" | "mainnet-beta";
  evidence: unknown;
};
export function evidenceKind(snapshot: Snapshot): number {
  if (snapshot.schema !== "flowwatch-evidence/v1")
    throw new Error("Unsupported snapshot version");
  if (
    snapshot.kind === "synthetic-case" &&
    snapshot.evidenceNetwork === "synthetic"
  )
    return 1;
  if (
    snapshot.kind === "genuine-orca" &&
    snapshot.evidenceNetwork === "mainnet-beta"
  )
    return 0;
  throw new Error("Evidence kind and network do not match");
}
export async function fingerprint(snapshot: Snapshot): Promise<string> {
  evidenceKind(snapshot);
  const bytes = new TextEncoder().encode(canonical(snapshot));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
