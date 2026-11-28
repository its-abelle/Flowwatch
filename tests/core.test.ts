import { test } from "node:test";
import assert from "node:assert/strict";
import bs58 from "bs58";
import { fixture } from "../src/core/fixtures";
import { amount, roleEffect, transferId } from "../src/core/types";
import {
  analyzeOrca,
  ORCA_PROGRAM,
  TOKEN_PROGRAMS,
  type RpcTransaction,
} from "../src/core/orca";

test("fixtures use separate synthetic scopes and stable transfer-level identities", () => {
  for (const key of ["A", "B", "C", "D"] as const) {
    const f = fixture(key);
    assert(
      f.transfers.every(
        (t) =>
          t.network === "synthetic" &&
          t.provenance.kind === "synthetic" &&
          t.dataset === `scenario-${key}`,
      ),
    );
    assert.equal(new Set(f.transfers.map(transferId)).size, f.transfers.length);
  }
  const funding = fixture("B").transfers.filter((t) =>
    t.signature.endsWith("funding-batch"),
  );
  assert.equal(new Set(funding.map((t) => t.signature)).size, 1);
  assert.equal(new Set(funding.map(transferId)).size, 6);
});
test("base units remain exact above Number.MAX_SAFE_INTEGER", () => {
  assert.equal(amount("90071992547409931234"), "90,071,992,547,409.931234");
  assert.equal(amount("4800000000"), "4,800");
});
test("protocol roles exclude while payroll lowers review priority", () => {
  for (const role of ["pool", "vault", "router"] as const)
    assert.equal(roleEffect(role), "exclude");
  assert.equal(roleEffect("payroll"), "lower");
  assert.equal(roleEffect("wallet"), "retain");
});

// These are explicitly synthetic parser unit inputs, never presented as public evidence.
export function parserTransaction(v2 = true): RpcTransaction {
  const a = v2
    ? [
        "tokenA",
        "tokenB",
        "memo",
        "authority",
        "pool",
        "mintA",
        "mintB",
        "ownerA",
        "vaultA",
        "ownerB",
        "vaultB",
        "tick0",
        "tick1",
        "tick2",
        "oracle",
      ]
    : [
        "token",
        "authority",
        "pool",
        "ownerA",
        "vaultA",
        "ownerB",
        "vaultB",
        "tick0",
        "tick1",
        "tick2",
        "oracle",
      ];
  const bytes = new Uint8Array(v2 ? 43 : 42);
  bytes.set(
    v2
      ? [43, 4, 237, 11, 26, 201, 30, 98]
      : [248, 198, 158, 145, 225, 117, 135, 200],
  );
  bytes[40] = 1;
  bytes[41] = 1;
  const keys = ["ownerA", "vaultA", "ownerB", "vaultB"];
  const balances = keys.map((k, i) => ({
    accountIndex: i,
    mint: i < 2 ? "mintA" : "mintB",
    owner: k.startsWith("vault") ? "pool" : "trader",
    uiTokenAmount: { decimals: 6 },
  }));
  return {
    slot: 42,
    blockTime: 1000,
    transaction: {
      signatures: ["synthetic-parser-fixture"],
      message: {
        accountKeys: keys.map((pubkey) => ({ pubkey })),
        instructions: [
          { programId: ORCA_PROGRAM, accounts: a, data: bs58.encode(bytes) },
        ],
      },
    },
    meta: {
      err: null,
      preTokenBalances: balances,
      postTokenBalances: balances,
      innerInstructions: [
        {
          index: 0,
          instructions: [
            {
              programId: TOKEN_PROGRAMS[0],
              stackHeight: 2,
              parsed: {
                type: "transfer",
                info: {
                  source: "ownerA",
                  destination: "vaultA",
                  amount: "1500000000",
                },
              },
            },
            {
              programId: TOKEN_PROGRAMS[0],
              stackHeight: 2,
              parsed: {
                type: "transferChecked",
                info: {
                  source: "vaultB",
                  destination: "ownerB",
                  mint: "mintB",
                  tokenAmount: { amount: "700000000", decimals: 6 },
                },
              },
            },
          ],
        },
      ],
    },
  };
}
for (const v2 of [false, true])
  test(`decode explicit Orca ${v2 ? "swap_v2" : "swap"} and attribute only vault-leg transfers`, () => {
    const a = analyzeOrca(parserTransaction(v2), "synthetic-parser-fixture");
    assert.equal(a.swaps[0].attribution, "resolved");
    assert.equal(a.swaps[0].inputAmount, "1500000000");
    assert.equal(a.swaps[0].outputAmount, "700000000");
    assert.equal(a.swaps[0].inputMint, "mintA");
    assert.equal(a.swaps[0].outputMint, "mintB");
    assert.deepEqual(
      a.labels.map((l) => l.role),
      ["pool", "vault", "vault"],
    );
    assert.equal(a.transfers.length, 2);
  });
test("program presence without a supported instruction is rejected", () => {
  const t = parserTransaction();
  t.transaction.message.instructions[0].data = bs58.encode(new Uint8Array(43));
  assert.throws(
    () => analyzeOrca(t, "synthetic-parser-fixture"),
    /No supported/,
  );
});
test("failed execution and signature mismatch are rejected", () => {
  const t = parserTransaction();
  t.meta!.err = { InstructionError: [0, "failed"] };
  assert.throws(() => analyzeOrca(t, "synthetic-parser-fixture"), /failed/);
  assert.throws(() => analyzeOrca(parserTransaction(), "wrong"), /signature/);
});
test("missing stack heights and duplicate matching transfers stay unresolved", () => {
  const t = parserTransaction();
  delete t.meta!.innerInstructions[0].instructions[0].stackHeight;
  assert.equal(
    analyzeOrca(t, "synthetic-parser-fixture").swaps[0].attribution,
    "unresolved",
  );
  const dup = parserTransaction();
  dup.meta!.innerInstructions[0].instructions.push(
    dup.meta!.innerInstructions[0].instructions[0],
  );
  const a = analyzeOrca(dup, "synthetic-parser-fixture");
  assert.equal(a.swaps[0].inputAmount, "unresolved");
  assert.equal(a.transfers.length, 0);
});
test("unresolved ownership is retained as null in the normalized public transfer", () => {
  const t = parserTransaction();
  delete t.meta!.preTokenBalances[0].owner;
  delete t.meta!.postTokenBalances[0].owner;
  const a = analyzeOrca(t, "synthetic-parser-fixture");
  assert.equal(a.transfers[0].sender, null);
});
test("routed CPI swap scopes direct child transfers and preserves inner indices", () => {
  const t = parserTransaction();
  const swap = t.transaction.message.instructions[0];
  swap.stackHeight = 2;
  t.transaction.message.instructions = [{ programId: "synthetic-router" }];
  t.meta!.innerInstructions[0].instructions.forEach((i) => (i.stackHeight = 3));
  t.meta!.innerInstructions[0].instructions.unshift(swap);
  t.meta!.logMessages = [
    "Program synthetic-router invoke [1]",
    `Program ${ORCA_PROGRAM} invoke [2]`,
    `Program ${ORCA_PROGRAM} success`,
    "Program synthetic-router success",
  ];
  const a = analyzeOrca(t, "synthetic-parser-fixture");
  assert.equal(a.swaps[0].innerIndex, 0);
  assert.equal(a.transfers[0].innerIndex, 1);
  assert.equal(a.swaps[0].attribution, "resolved");
});
test("a caught failed CPI never supplies protocol roles or finalized transfer evidence", () => {
  const t = parserTransaction();
  const swap = t.transaction.message.instructions[0];
  swap.stackHeight = 2;
  t.transaction.message.instructions = [{ programId: "synthetic-router" }];
  t.meta!.innerInstructions[0].instructions.forEach((i) => (i.stackHeight = 3));
  t.meta!.innerInstructions[0].instructions.unshift(swap);
  t.meta!.logMessages = [
    "Program synthetic-router invoke [1]",
    `Program ${ORCA_PROGRAM} invoke [2]`,
    `Program ${ORCA_PROGRAM} failed: synthetic error`,
    "Program synthetic-router success",
  ];
  assert.throws(
    () => analyzeOrca(t, "synthetic-parser-fixture"),
    /No supported/,
  );
});
test("missing or contradictory mint metadata stays unresolved", () => {
  const t = parserTransaction();
  t.meta!.postTokenBalances[1].mint = "wrong-mint";
  assert.equal(
    analyzeOrca(t, "synthetic-parser-fixture").swaps[0].attribution,
    "unresolved",
  );
});

test("Orca import accepts the full mainnet genesis hash and rejects its prefix", async (t) => {
  const { importOrca } = await import("../src/server/orca-import");
  const signature =
    "2nMPt8wK84cL8uyBHpjqP1PntK16pv1MeD3zu7ojWAGNZ6nYmCC2NfT2veqyzSDgFEa3BAfne4NTjqQVjMmNmay9";
  const mainnet = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
  let hash = mainnet;
  const methods: string[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, init: RequestInit) => {
      const { method } = JSON.parse(String(init.body));
      methods.push(method);
      const result = method === "getGenesisHash" ? hash : { value: [null] };
      return Response.json({ jsonrpc: "2.0", id: 1, result });
    },
  );
  await assert.rejects(
    importOrca(signature),
    /not a successful finalized transaction/,
  );
  assert.deepEqual(methods.splice(0), [
    "getGenesisHash",
    "getSignatureStatuses",
  ]);
  hash = mainnet.slice(0, 32);
  await assert.rejects(importOrca(signature), /not Solana mainnet-beta/);
  assert.deepEqual(methods, ["getGenesisHash"]);
});
