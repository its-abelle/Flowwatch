import "dotenv/config";
import { readFile } from "node:fs/promises";
import { pool } from "./server/db";
import { replay } from "./server/replay";
import { scenarios, type Scenario } from "./core/fixtures";
import { discoverOrca, importOrca } from "./server/orca-import";

const [command, arg] = process.argv.slice(2);
try {
  if (command === "migrate") {
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      await db.query(
        await readFile(
          new URL("../migrations/001_init.sql", import.meta.url),
          "utf8",
        ),
      );
      await db.query("COMMIT");
      console.log("Migration complete");
    } catch (e) {
      await db.query("ROLLBACK");
      throw e;
    } finally {
      db.release();
    }
  } else if (command === "seed") {
    for (const key of Object.keys(scenarios) as Scenario[])
      console.log(key, JSON.stringify(await replay(key)));
  } else if (command === "replay") {
    if (!arg || !Object.hasOwn(scenarios, arg))
      throw new Error("Usage: npm run replay -- A|B|C|D");
    console.log(JSON.stringify(await replay(arg as Scenario), null, 2));
  } else if (command === "orca") {
    console.log(
      JSON.stringify(
        arg && arg !== "--discover"
          ? await importOrca(arg)
          : await discoverOrca(),
        null,
        2,
      ),
    );
  } else
    throw new Error(
      "Commands: migrate | seed | replay A|B|C|D | orca [SIGNATURE|--discover]",
    );
} catch (e) {
  const error = e as Error & { cause?: Error };
  console.error(error.message, error.cause?.message ?? "");
  process.exitCode = 1;
} finally {
  await pool.end();
}
