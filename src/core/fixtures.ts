import { type Fixture, type Transfer, USDC, transferId } from "./types";
export const scenarios = {
  A: {
    title: "Ordinary large deposit",
    description:
      "One customer deposits 10,000 demo USDC. Amount alone does not trigger this rule.",
  },
  B: {
    title: "Shared upstream wallet",
    description:
      "Six distinct credited customers deposit 800 demo USDC each after receiving funding from one wallet.",
  },
  C: {
    title: "Verified payroll context",
    description:
      "The same six-customer topology, with an independently labeled fictional payroll provider. Finding retained; priority lowered.",
  },
  D: {
    title: "Shared DeFi pool control",
    description:
      "Six wallets receive USDC from an identified pool vault through synthetic swaps. Shared infrastructure is excluded.",
  },
};
export type Scenario = keyof typeof scenarios;
export function fixture(key: Scenario): Fixture {
  const scope = {
    operator: "demo-offramp",
    network: "synthetic" as const,
    dataset: `scenario-${key}`,
    mint: USDC,
  };
  const data: Fixture = {
    scope,
    ...scenarios[key],
    transfers: [],
    credits: [],
    labels: [],
  };
  const source =
    key === "D"
      ? "demo-pool-vault"
      : key === "C"
        ? "demo-payroll-provider"
        : "demo-upstream-wallet";
  const count = key === "A" ? 1 : 6;
  for (let i = 1; i <= count; i++) {
    const sender = `demo-${key}-sender-${i}`;
    const funding: Transfer = {
      ...scope,
      signature: `synthetic-${key}-funding-batch`,
      outerIndex: 0,
      innerIndex: i - 1,
      sender: source,
      recipient: sender,
      sourceAccount: key === "D" ? source : `${source}-usdc`,
      destinationAccount: `${sender}-usdc`,
      amount: "1200000000",
      eventTime: `2026-01-14T${String(8 + i).padStart(2, "0")}:00:00.000Z`,
      successful: true,
      finalized: true,
      provenance: {
        kind: "synthetic",
        source: `fixture:${key}`,
        instruction:
          key === "D"
            ? "Orca swap_v2 topology (fictional)"
            : "SPL transfer (fictional)",
      },
    };
    const deposit: Transfer = {
      ...funding,
      signature: `synthetic-${key}-deposit-${i}`,
      outerIndex: 1,
      innerIndex: null,
      sender,
      recipient: "demo-offramp-wallet",
      sourceAccount: `${sender}-usdc`,
      destinationAccount: "demo-offramp-usdc",
      amount: key === "A" ? "10000000000" : "800000000",
      eventTime: `2026-01-15T${String(8 + i).padStart(2, "0")}:00:00.000Z`,
      provenance: {
        kind: "synthetic",
        source: `fixture:${key}`,
        instruction: "SPL transfer (fictional)",
      },
    };
    if (key !== "A") data.transfers.push(funding);
    data.transfers.push(deposit);
    data.credits.push({
      transferId: transferId(deposit),
      customer: `fictional-customer-${key}-${String(i).padStart(2, "0")}`,
    });
  }
  if (key === "C")
    data.labels.push({
      account: source,
      role: "payroll",
      reason:
        "Verified payroll provider — independent operator attestation in the fictional fixture. Common ownership remains unknown.",
      source: "fixture:C:payroll-attestation",
    });
  if (key === "D")
    data.labels.push({
      account: source,
      role: "vault",
      reason:
        "USDC pool vault identified by the supported Orca swap account-role layout. This fixture models that role with fictional addresses.",
      source:
        "https://github.com/orca-so/whirlpools/blob/main/ts-sdk/client/src/generated/instructions/swapV2.ts",
    });
  return data;
}
