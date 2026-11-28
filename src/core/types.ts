export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export type Scope = {
  operator: string;
  network: "mainnet-beta" | "synthetic";
  dataset: string;
  mint: string;
};
export type Transfer = Scope & {
  signature: string;
  outerIndex: number;
  innerIndex: number | null;
  sender: string | null;
  recipient: string | null;
  sourceAccount: string;
  destinationAccount: string;
  amount: string;
  eventTime: string;
  successful: boolean;
  finalized: boolean;
  provenance: {
    kind: "synthetic" | "rpc";
    source: string;
    instruction?: string;
  };
};
export type Role = "wallet" | "pool" | "vault" | "router" | "payroll";
export type Label = {
  account: string;
  role: Role;
  reason: string;
  source: string;
};
export type Credit = { transferId: string; customer: string };
export type Fixture = {
  scope: Scope;
  title: string;
  description: string;
  transfers: Transfer[];
  credits: Credit[];
  labels: Label[];
};
export function transferId(
  t: Pick<Transfer, "network" | "signature" | "outerIndex" | "innerIndex">,
): string {
  return `${t.network}:${t.signature}:${t.outerIndex}:${t.innerIndex ?? -1}`;
}
export function roleEffect(role: Role | null): "exclude" | "lower" | "retain" {
  return role === "pool" || role === "vault" || role === "router"
    ? "exclude"
    : role === "payroll"
      ? "lower"
      : "retain";
}
export function amount(value: string, decimals = 6): string {
  const n = BigInt(value),
    scale = 10n ** BigInt(decimals);
  return `${(n / scale).toLocaleString("en-US")}${n % scale ? "." + (n % scale).toString().padStart(decimals, "0").replace(/0+$/, "") : ""}`;
}
