// Explicit local-validator test. Never uses configured public RPC or a user's wallet.
import assert from "node:assert/strict";
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { receiptAddress, decodeReceipt } from "../src/server/receipts";
const connection = new Connection("http://127.0.0.1:8899", "confirmed");
if (!process.env.FLOWWATCH_RECEIPT_PROGRAM_ID)
  throw new Error(
    "Set FLOWWATCH_RECEIPT_PROGRAM_ID to the locally loaded program",
  );
const program = new PublicKey(process.env.FLOWWATCH_RECEIPT_PROGRAM_ID),
  payer = Keypair.generate(),
  digest = "ab".repeat(32);
const airdrop = await connection.requestAirdrop(payer.publicKey, 2_000_000_000);
for (let i = 0; i < 40; i++) {
  const status = (await connection.getSignatureStatuses([airdrop])).value[0];
  if (
    status?.confirmationStatus === "confirmed" ||
    status?.confirmationStatus === "finalized"
  )
    break;
  await new Promise((r) => setTimeout(r, 250));
}
const address = receiptAddress(program, payer.publicKey, 1, digest);
function instruction(
  receipt = address,
  signer = true,
  data = Buffer.concat([Buffer.from([0, 1]), Buffer.from(digest, "hex")]),
) {
  return new TransactionInstruction({
    programId: program,
    keys: [
      { pubkey: payer.publicKey, isSigner: signer, isWritable: true },
      { pubkey: receipt, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}
let sequence = 0;
async function send(ix: TransactionInstruction) {
  return sendAndConfirmTransaction(
    connection,
    new Transaction().add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 200000 + sequence++ }),
      ix,
    ),
    [payer],
  );
}
await assert.rejects(send(instruction(Keypair.generate().publicKey)));
await assert.rejects(send(instruction(address, true, Buffer.alloc(33))));
// A third party prefunding the PDA cannot block publication.
await send(
  SystemProgram.transfer({
    fromPubkey: payer.publicKey,
    toPubkey: address,
    lamports: await connection.getMinimumBalanceForRentExemption(0),
  }),
);
await send(instruction());
const first = await connection.getAccountInfo(address);
assert.ok(first);
assert.ok(first.owner.equals(program));
assert.ok(
  BigInt(decodeReceipt(first.data, payer.publicKey, 1, digest).slot) > 0n,
);
await send(instruction());
assert.deepEqual((await connection.getAccountInfo(address))?.data, first.data);
await assert.rejects(
  send(
    instruction(
      address,
      true,
      Buffer.concat([Buffer.from([0, 1]), Buffer.from("cd".repeat(32), "hex")]),
    ),
  ),
);
// Use a different fee payer so the publisher is truly unsigned (payer signatures promote privileges).
const other = Keypair.generate();
await send(
  SystemProgram.transfer({
    fromPubkey: payer.publicKey,
    toPubkey: other.publicKey,
    lamports: 1_000_000,
  }),
);
await assert.rejects(
  sendAndConfirmTransaction(
    connection,
    new Transaction().add(instruction(address, false)),
    [other],
  ),
);
console.log(
  "Local validator: wrong PDA, invalid data, prefunding, publish, duplicate, digest tampering, missing signer passed.",
);
