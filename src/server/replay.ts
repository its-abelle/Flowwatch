import { pool } from "./db";
import { detect } from "./detector";
import { fixture, type Scenario } from "../core/fixtures";
import { type Fixture, transferId } from "../core/types";

export async function replayFixture(data: Fixture) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    // Serializes ingestion and detection; case upserts never overwrite review columns.
    await db.query("SELECT pg_advisory_xact_lock(781290)");
    for (const t of data.transfers) {
      if (!/^\d+$/.test(t.amount) || BigInt(t.amount) <= 0n)
        throw new Error("Amounts must be positive integer base units");
      if (
        t.operator !== data.scope.operator ||
        t.network !== data.scope.network ||
        t.dataset !== data.scope.dataset
      )
        throw new Error("Fixture scope mismatch");
      await db.query(
        `INSERT INTO transfers(id,operator,network,dataset,mint,signature,outer_index,inner_index,sender,recipient,source_account,destination_account,amount,event_time,successful,finalized,provenance)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) ON CONFLICT DO NOTHING`,
        [
          transferId(t),
          t.operator,
          t.network,
          t.dataset,
          t.mint,
          t.signature,
          t.outerIndex,
          t.innerIndex,
          t.sender,
          t.recipient,
          t.sourceAccount,
          t.destinationAccount,
          t.amount,
          t.eventTime,
          t.successful,
          t.finalized,
          JSON.stringify(t.provenance),
        ],
      );
    }
    for (const c of data.credits)
      await db.query(
        `INSERT INTO credits(operator,network,dataset,transfer_id,customer) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
        [
          data.scope.operator,
          data.scope.network,
          data.scope.dataset,
          c.transferId,
          c.customer,
        ],
      );
    for (const l of data.labels)
      await db.query(
        `INSERT INTO labels(operator,network,dataset,account,role,reason,source) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
        [
          data.scope.operator,
          data.scope.network,
          data.scope.dataset,
          l.account,
          l.role,
          l.reason,
          l.source,
        ],
      );
    const { rows: times } = await db.query(
      `SELECT DISTINCT t.event_time FROM transfers t JOIN credits c ON (t.operator,t.network,t.dataset,t.id)=(c.operator,c.network,c.dataset,c.transfer_id)
      WHERE t.operator=$1 AND t.network=$2 AND t.dataset=$3 AND t.mint=$4 ORDER BY t.event_time`,
      [
        data.scope.operator,
        data.scope.network,
        data.scope.dataset,
        data.scope.mint,
      ],
    );
    let result;
    for (const time of times)
      result = await detect(
        db,
        data.scope,
        new Date(time.event_time).toISOString(),
      );
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
export const replay = (scenario: Scenario) => replayFixture(fixture(scenario));
