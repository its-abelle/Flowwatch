import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { evidenceKind, fingerprint, type Snapshot } from "../core/receipt";
export const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
export function receiptAddress(
  program: PublicKey,
  publisher: PublicKey,
  kind: number,
  digest: string,
) {
  if (!/^[a-f0-9]{64}$/.test(digest) || ![0, 1].includes(kind))
    throw new Error("Invalid fingerprint or evidence kind");
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from("receipt-v1"),
      publisher.toBuffer(),
      Buffer.from([kind]),
      Buffer.from(digest, "hex"),
    ],
    program,
  )[0];
}
async function context() {
  if (!process.env.FLOWWATCH_RECEIPT_PROGRAM_ID)
    throw new Error(
      "Receipt program not deployed/configured. Follow docs/RECEIPTS.md.",
    );
  const program = new PublicKey(process.env.FLOWWATCH_RECEIPT_PROGRAM_ID);
  const connection = new Connection(
    process.env.RECEIPT_RPC_URL || "https://api.devnet.solana.com",
    {
      commitment: "finalized",
      disableRetryOnRateLimit: true,
      fetch: (input, init) =>
        fetch(input, { ...init, signal: AbortSignal.timeout(15000) }),
    },
  );
  if ((await connection.getGenesisHash()) !== DEVNET_GENESIS)
    throw new Error("Receipt RPC is not Solana devnet");
  const deployed = await connection.getAccountInfo(program);
  if (!deployed?.executable)
    throw new Error(
      "Configured receipt program is not deployed and executable",
    );
  return { program, connection };
}
export function decodeReceipt(
  data: Buffer,
  publisher: PublicKey,
  kind: number,
  digest: string,
) {
  if (
    data.length !== 82 ||
    data.subarray(0, 8).toString() !== "FLOWRCPT" ||
    data[8] !== 1 ||
    data[9] !== kind ||
    !data.subarray(10, 42).equals(publisher.toBuffer()) ||
    data.subarray(42, 74).toString("hex") !== digest
  )
    throw new Error(
      "Receipt contents do not match this snapshot and publisher",
    );
  return { slot: data.readBigUInt64LE(74).toString() };
}
export async function prepareReceipt(
  snapshot: Snapshot,
  publisherAddress: string,
) {
  const { program, connection } = await context(),
    publisher = new PublicKey(publisherAddress);
  const digest = await fingerprint(snapshot),
    kind = evidenceKind(snapshot),
    receipt = receiptAddress(program, publisher, kind, digest);
  const block = await connection.getLatestBlockhash("finalized");
  const transaction = new Transaction({ feePayer: publisher, ...block }).add(
    new TransactionInstruction({
      programId: program,
      keys: [
        { pubkey: publisher, isSigner: true, isWritable: true },
        { pubkey: receipt, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      data: Buffer.concat([Buffer.from([0, kind]), Buffer.from(digest, "hex")]),
    }),
  );
  return {
    snapshot,
    digest,
    program: program.toBase58(),
    receipt: receipt.toBase58(),
    network: "devnet",
    transaction: transaction
      .serialize({ requireAllSignatures: false, verifySignatures: false })
      .toString("base64"),
  };
}
export async function verifyReceipt(
  snapshot: Snapshot,
  publisherAddress: string,
) {
  const { program, connection } = await context(),
    publisher = new PublicKey(publisherAddress);
  const digest = await fingerprint(snapshot),
    kind = evidenceKind(snapshot),
    receipt = receiptAddress(program, publisher, kind, digest);
  const account = await connection.getAccountInfo(receipt, "finalized");
  if (!account)
    throw new Error(
      "No finalized receipt found for this snapshot and publisher. If just published, retry after finalization.",
    );
  if (!account.owner.equals(program))
    throw new Error("Receipt account has the wrong owner");
  return {
    ...decodeReceipt(account.data, publisher, kind, digest),
    digest,
    receipt: receipt.toBase58(),
    program: program.toBase58(),
    network: "devnet",
  };
}
