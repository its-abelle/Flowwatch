import bs58 from "bs58";
import { type Label, type Transfer, USDC } from "./types";
export const ORCA_PROGRAM = "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc";
export const ORCA_SOURCE =
  "https://github.com/orca-so/whirlpools/blob/main/ts-sdk/client/src/generated/instructions/swapV2.ts";
export const TOKEN_PROGRAMS = [
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
];
type Instruction = {
  programId: string;
  accounts?: string[];
  data?: string;
  stackHeight?: number | null;
  parsed?: {
    type: string;
    info: {
      source?: string;
      destination?: string;
      amount?: string;
      mint?: string;
      tokenAmount?: { amount: string; decimals: number };
    };
  };
};
type Balance = {
  accountIndex: number;
  mint: string;
  owner?: string;
  uiTokenAmount: { decimals: number };
};
export type RpcTransaction = {
  slot: number;
  blockTime: number | null;
  transaction: {
    signatures: string[];
    message: { accountKeys: { pubkey: string }[]; instructions: Instruction[] };
  };
  meta: {
    err: unknown;
    logMessages?: string[] | null;
    preTokenBalances: Balance[];
    postTokenBalances: Balance[];
    innerInstructions: { index: number; instructions: Instruction[] }[];
  } | null;
};
export type SwapEvidence = {
  instruction: "swap" | "swap_v2";
  outerIndex: number;
  innerIndex: number | null;
  pool: string;
  inputMint: string;
  outputMint: string;
  inputAmount: string;
  outputAmount: string;
  inputDecimals: number | null;
  outputDecimals: number | null;
  attribution: "resolved" | "unresolved";
  reason: string;
  vaultA: string;
  vaultB: string;
};
export type OrcaAnalysis = {
  signature: string;
  network: "mainnet-beta";
  slot: number;
  eventTime: string | null;
  protocol: "Orca Whirlpool";
  swaps: SwapEvidence[];
  transfers: Transfer[];
  labels: Label[];
};

// Explicit instruction discriminators + account layouts from Orca's official generated client.
// Never infer a swap from mere program-address presence or transaction-wide balance deltas.
export function analyzeOrca(
  tx: RpcTransaction,
  signature: string,
): OrcaAnalysis {
  if (!tx?.meta || tx.meta.err !== null)
    throw new Error("Transaction execution failed or metadata is missing");
  if (tx.transaction.signatures[0] !== signature)
    throw new Error("RPC signature does not match request");
  const analysis: OrcaAnalysis = {
    signature,
    network: "mainnet-beta",
    slot: tx.slot,
    eventTime:
      tx.blockTime === null
        ? null
        : new Date(tx.blockTime * 1000).toISOString(),
    protocol: "Orca Whirlpool",
    swaps: [],
    transfers: [],
    labels: [],
  };
  const keys = tx.transaction.message.accountKeys.map((k) => k.pubkey);
  // A successful parent transaction can catch a failed CPI. Require an explicit
  // successful invocation log before deriving roles or movements from a nested swap.
  const invocations: { height: number; succeeded: boolean }[] = [];
  const stack: {
    program: string;
    invocation?: { height: number; succeeded: boolean };
  }[] = [];
  for (const log of tx.meta.logMessages ?? []) {
    const invoke = /^Program (\S+) invoke \[(\d+)\]$/.exec(log);
    if (invoke) {
      const invocation =
        invoke[1] === ORCA_PROGRAM
          ? { height: Number(invoke[2]), succeeded: false }
          : undefined;
      if (invocation) invocations.push(invocation);
      stack.push({ program: invoke[1], invocation });
      continue;
    }
    const end = /^Program (\S+) (success|failed:.*)$/.exec(log);
    if (end && stack.at(-1)?.program === end[1]) {
      const frame = stack.pop()!;
      if (frame.invocation) frame.invocation.succeeded = end[2] === "success";
    }
  }
  const balances = new Map<string, Balance>();
  const conflicts = new Set<string>();
  for (const b of [
    ...(tx.meta.preTokenBalances ?? []),
    ...(tx.meta.postTokenBalances ?? []),
  ]) {
    const key = keys[b.accountIndex];
    const prior = balances.get(key);
    if (
      prior &&
      (prior.mint !== b.mint ||
        (prior.owner && b.owner && prior.owner !== b.owner))
    )
      conflicts.add(key);
    balances.set(key, b);
  }
  const register = (
    ix: Instruction,
    outerIndex: number,
    innerIndex: number | null,
    children: { ix: Instruction; index: number }[],
    expectedHeight: number,
  ) => {
    if (ix.programId !== ORCA_PROGRAM) return;
    const invocation = invocations.shift();
    if (
      innerIndex !== null &&
      (!invocation?.succeeded || invocation.height !== expectedHeight - 1)
    )
      return;
    if (!ix.data || !ix.accounts) return;
    let bytes: Uint8Array;
    try {
      bytes = bs58.decode(ix.data);
    } catch {
      return;
    }
    const discriminator = [...bytes.slice(0, 8)].join(",");
    const v2 = discriminator === "43,4,237,11,26,201,30,98";
    if (!v2 && discriminator !== "248,198,158,145,225,117,135,200") return;
    if (
      bytes.length < (v2 ? 43 : 42) ||
      ix.accounts.length < (v2 ? 15 : 11) ||
      ![0, 1].includes(bytes[41])
    )
      return;
    const a = ix.accounts,
      aToB = bytes[41] === 1;
    const [pool, ownerA, vaultA, ownerB, vaultB] = v2
      ? [a[4], a[7], a[8], a[9], a[10]]
      : [a[2], a[3], a[4], a[5], a[6]];
    const mintA = v2 ? a[5] : (balances.get(vaultA)?.mint ?? "unresolved");
    const mintB = v2 ? a[6] : (balances.get(vaultB)?.mint ?? "unresolved");
    const inputMint = aToB ? mintA : mintB,
      outputMint = aToB ? mintB : mintA;
    const inputSource = aToB ? ownerA : ownerB,
      inputDest = aToB ? vaultA : vaultB;
    const outputSource = aToB ? vaultB : vaultA,
      outputDest = aToB ? ownerB : ownerA;
    const legs = children.filter(
      (c) =>
        c.ix.stackHeight === expectedHeight &&
        TOKEN_PROGRAMS.includes(c.ix.programId) &&
        ["transfer", "transferChecked"].includes(c.ix.parsed?.type ?? ""),
    );
    const findLeg = (from: string, to: string) =>
      legs.filter(
        (c) =>
          c.ix.parsed?.info.source === from &&
          c.ix.parsed?.info.destination === to,
      );
    const input = findLeg(inputSource, inputDest),
      output = findLeg(outputSource, outputDest);
    const legAmount = (leg: typeof legs) =>
      leg.length === 1
        ? (leg[0].ix.parsed?.info.tokenAmount?.amount ??
          leg[0].ix.parsed?.info.amount ??
          "unresolved")
        : "unresolved";
    const metadataMatches = (account: string, mint: string) =>
      !conflicts.has(account) && balances.get(account)?.mint === mint;
    const resolved =
      input.length === 1 &&
      output.length === 1 &&
      /^\d+$/.test(legAmount(input)) &&
      /^\d+$/.test(legAmount(output)) &&
      [
        [inputSource, inputMint],
        [inputDest, inputMint],
        [outputSource, outputMint],
        [outputDest, outputMint],
      ].every(([account, mint]) => metadataMatches(account, mint));
    const evidence: SwapEvidence = {
      instruction: v2 ? "swap_v2" : "swap",
      outerIndex,
      innerIndex,
      pool,
      vaultA,
      vaultB,
      inputMint,
      outputMint,
      inputAmount: resolved ? legAmount(input) : "unresolved",
      outputAmount: resolved ? legAmount(output) : "unresolved",
      inputDecimals: balances.get(inputSource)?.uiTokenAmount.decimals ?? null,
      outputDecimals: balances.get(outputDest)?.uiTokenAmount.decimals ?? null,
      attribution: resolved ? "resolved" : "unresolved",
      reason: resolved
        ? "Matched direct child SPL transfer instructions to both swap vault legs and token-balance mint metadata."
        : "Unresolved: missing or ambiguous direct child transfers, stack heights, or mint metadata. Transaction-wide deltas are not attributed.",
    };
    analysis.swaps.push(evidence);
    for (const [account, role] of [
      [pool, "pool"],
      [vaultA, "vault"],
      [vaultB, "vault"],
    ] as const)
      analysis.labels.push({
        account,
        role,
        reason: `Orca ${evidence.instruction} account role at outer ${outerIndex}${innerIndex === null ? "" : ` / inner ${innerIndex}`}; finalized successful transaction ${signature}.`,
        source: ORCA_SOURCE,
      });
    if (resolved && analysis.eventTime)
      for (const leg of [...input, ...output]) {
        const info = leg.ix.parsed!.info,
          source = info.source!,
          destination = info.destination!;
        analysis.transfers.push({
          operator: "public-evidence",
          network: "mainnet-beta",
          dataset: "genuine-orca",
          mint: balances.get(source)!.mint,
          signature,
          outerIndex,
          innerIndex: leg.index,
          sender: balances.get(source)?.owner ?? null,
          recipient: balances.get(destination)?.owner ?? null,
          sourceAccount: source,
          destinationAccount: destination,
          amount: info.tokenAmount?.amount ?? info.amount!,
          eventTime: analysis.eventTime,
          successful: true,
          finalized: true,
          provenance: {
            kind: "rpc",
            source: signature,
            instruction: `Orca ${evidence.instruction}`,
          },
        });
      }
  };
  tx.transaction.message.instructions.forEach((outer, outerIndex) => {
    const inner =
      tx.meta!.innerInstructions?.find((g) => g.index === outerIndex)
        ?.instructions ?? [];
    register(
      outer,
      outerIndex,
      null,
      inner.map((ix, index) => ({ ix, index })),
      2,
    );
    inner.forEach((ix, index) => {
      if (ix.stackHeight == null) return;
      const children: { ix: Instruction; index: number }[] = [];
      for (let j = index + 1; j < inner.length; j++) {
        if (
          inner[j].stackHeight == null ||
          inner[j].stackHeight! <= ix.stackHeight!
        )
          break;
        children.push({ ix: inner[j], index: j });
      }
      register(ix, outerIndex, index, children, ix.stackHeight + 1);
    });
  });
  if (!analysis.swaps.length)
    throw new Error(
      "No supported Orca swap or swap_v2 instruction found. Program-address presence is insufficient.",
    );
  return analysis;
}
