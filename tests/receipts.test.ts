import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  canonical,
  fingerprint,
  evidenceKind,
  type Snapshot,
} from "../src/core/receipt";
import { publicTransfer } from "../src/server/snapshots";
import {
  decodeReceipt,
  receiptAddress,
  DEVNET_GENESIS,
} from "../src/server/receipts";
const snapshot: Snapshot = {
  schema: "flowwatch-evidence/v1",
  kind: "synthetic-case",
  evidenceNetwork: "synthetic",
  evidence: { amount: "4800000000", links: [] },
};
test("canonical bytes ignore object insertion order and agree with Node SHA-256", async () => {
  const reordered = {
    evidence: snapshot.evidence,
    evidenceNetwork: snapshot.evidenceNetwork,
    kind: snapshot.kind,
    schema: snapshot.schema,
  };
  assert.equal(await fingerprint(snapshot), await fingerprint(reordered));
  assert.equal(
    await fingerprint(snapshot),
    createHash("sha256").update(canonical(snapshot)).digest("hex"),
  );
});
test("canonical encoding rejects lossy or missing values", () => {
  for (const value of [
    undefined,
    NaN,
    Infinity,
    1.2,
    9007199254740992,
    new Date(),
    { a: undefined },
  ])
    assert.throws(() => canonical(value));
});
test("changed evidence changes fingerprint; arrays remain ordered", async () => {
  assert.notEqual(
    await fingerprint(snapshot),
    await fingerprint({
      ...snapshot,
      evidence: { amount: "4800000001", links: [] },
    }),
  );
  assert.notEqual(canonical([1, 2]), canonical([2, 1]));
});
test("synthetic evidence cannot be relabeled mainnet", () => {
  assert.equal(evidenceKind(snapshot), 1);
  assert.throws(() =>
    evidenceKind({ ...snapshot, evidenceNetwork: "mainnet-beta" }),
  );
});
test("transfer export whitelists public evidence and preserves exact base units", () => {
  const input = {
    signature: "synthetic-multiple-transfers",
    outer_index: 2,
    inner_index: 3,
    sender: "sender",
    recipient: "recipient",
    amount: "90071992547409930000",
    event_time: "2026-01-01T00:00:00Z",
    customer: "PRIVATE",
    decision_reason: "PRIVATE",
    operator: "PRIVATE",
  };
  const output = publicTransfer(input);
  assert.ok(!JSON.stringify(output).includes("PRIVATE"));
  assert.equal(output.amountBaseUnits, input.amount);
  assert.equal(output.outerIndex, 2);
  assert.equal(output.innerIndex, 3);
});
test("PDA separates publisher, kind and fingerprint", () => {
  const program = Keypair.generate().publicKey,
    publisher = Keypair.generate().publicKey,
    digest = "ab".repeat(32);
  const address = receiptAddress(program, publisher, 1, digest).toBase58();
  assert.equal(
    address,
    receiptAddress(program, publisher, 1, digest).toBase58(),
  );
  for (const candidate of [
    receiptAddress(program, Keypair.generate().publicKey, 1, digest),
    receiptAddress(program, publisher, 0, digest),
    receiptAddress(program, publisher, 1, "ac".repeat(32)),
  ])
    assert.notEqual(address, candidate.toBase58());
  assert.throws(() => receiptAddress(program, publisher, 1, "abc"));
});
test("receipt decoder rejects tampering in every bound field", () => {
  const publisher = Keypair.generate().publicKey,
    digest = "ab".repeat(32),
    data = Buffer.alloc(82);
  data.write("FLOWRCPT");
  data[8] = 1;
  data[9] = 1;
  publisher.toBuffer().copy(data, 10);
  Buffer.from(digest, "hex").copy(data, 42);
  data.writeBigUInt64LE(123n, 74);
  assert.deepEqual(decodeReceipt(data, publisher, 1, digest), { slot: "123" });
  for (const index of [0, 8, 9, 10, 42]) {
    const changed = Buffer.from(data);
    changed[index] ^= 1;
    assert.throws(() => decodeReceipt(changed, publisher, 1, digest));
  }
  assert.throws(() =>
    decodeReceipt(data.subarray(0, 81), publisher, 1, digest),
  );
});
test("devnet genesis constant is the full 32-byte base58 hash", () => {
  assert.equal(DEVNET_GENESIS, "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG");
  assert.equal(new PublicKey(DEVNET_GENESIS).toBytes().length, 32);
});
test("prepare and finalized verification bind the same program, publisher and snapshot", async () => {
  const { prepareReceipt, verifyReceipt } =
    await import("../src/server/receipts");
  const { Transaction, SystemProgram } = await import("@solana/web3.js");
  const program = Keypair.generate().publicKey,
    publisher = Keypair.generate().publicKey,
    digest = await fingerprint(snapshot);
  const data = Buffer.alloc(82);
  data.write("FLOWRCPT");
  data[8] = 1;
  data[9] = 1;
  publisher.toBuffer().copy(data, 10);
  Buffer.from(digest, "hex").copy(data, 42);
  data.writeBigUInt64LE(500n, 74);
  const originalFetch = globalThis.fetch,
    originalProgram = process.env.FLOWWATCH_RECEIPT_PROGRAM_ID;
  process.env.FLOWWATCH_RECEIPT_PROGRAM_ID = program.toBase58();
  let wrongOwner = false,
    genesis = DEVNET_GENESIS;
  globalThis.fetch = async (_input, init) => {
    const request = JSON.parse(String(init?.body));
    let result: unknown;
    if (request.method === "getGenesisHash") result = genesis;
    else if (request.method === "getLatestBlockhash")
      result = {
        context: { slot: 501 },
        value: {
          blockhash: Keypair.generate().publicKey.toBase58(),
          lastValidBlockHeight: 900,
        },
      };
    else if (request.method === "getAccountInfo") {
      const executable = request.params[0] === program.toBase58();
      if (!executable) assert.equal(request.params[1].commitment, "finalized");
      result = {
        context: { slot: 501 },
        value: {
          data: [executable ? "" : data.toString("base64"), "base64"],
          executable,
          lamports: 1000000,
          owner: (executable || wrongOwner
            ? SystemProgram.programId
            : program
          ).toBase58(),
          rentEpoch: 0,
        },
      };
    } else throw new Error("Unexpected method " + request.method);
    return Response.json({ jsonrpc: "2.0", id: request.id, result });
  };
  try {
    const prepared = await prepareReceipt(snapshot, publisher.toBase58());
    const tx = Transaction.from(Buffer.from(prepared.transaction, "base64"));
    assert.equal(tx.instructions.length, 1);
    assert.ok(tx.instructions[0].programId.equals(program));
    assert.equal(tx.instructions[0].data.toString("hex"), "0001" + digest);
    assert.ok(tx.feePayer?.equals(publisher));
    assert.equal(tx.signatures[0].signature, null);
    assert.equal(
      (await verifyReceipt(snapshot, publisher.toBase58())).slot,
      "500",
    );
    wrongOwner = true;
    await assert.rejects(
      verifyReceipt(snapshot, publisher.toBase58()),
      /wrong owner/,
    );
    genesis = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1";
    await assert.rejects(
      prepareReceipt(snapshot, publisher.toBase58()),
      /not Solana devnet/,
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalProgram === undefined)
      delete process.env.FLOWWATCH_RECEIPT_PROGRAM_ID;
    else process.env.FLOWWATCH_RECEIPT_PROGRAM_ID = originalProgram;
  }
});
