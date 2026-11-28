// Test-only adapter for locked-down environments that forbid both TCP and Unix sockets.
// Executes the real application SQL in a genuine PostgreSQL single-user backend.
import { spawn } from "node:child_process";
import pg from "pg";
export async function singleUser(dataDir: string) {
  const process = spawn(
    globalThis.process.env.PG_BINARY ?? "/usr/lib/postgresql/18/bin/postgres",
    ["--single", "-j", "-D", dataDir, "flowwatch"],
    { stdio: ["pipe", "pipe", "pipe"] },
  );
  let output = "",
    errors = "",
    waiting: ((value: string) => void) | null = null;
  process.stderr.on("data", (b) => {
    errors += b.toString();
  });
  process.stdout.on("data", (b) => {
    output += b.toString();
    if (output.endsWith("backend> ") && waiting) {
      const resolve = waiting;
      waiting = null;
      const value = output;
      output = "";
      setTimeout(() => resolve(value), 20);
    }
  });
  await new Promise<string>((resolve) => {
    if (output.endsWith("backend> ")) {
      output = "";
      resolve("");
    } else waiting = resolve;
  });
  const query = async (sql: string, values: unknown[] = []) => {
    errors = "";
    const bound = sql.replace(/\$(\d+)/g, (_, index: string) => {
      const value = values[Number(index) - 1];
      return value == null
        ? "NULL"
        : pg.escapeLiteral(
            value instanceof Date ? value.toISOString() : String(value),
          );
    });
    const wrapped = /^\s*(SELECT|WITH)\b/i.test(bound)
      ? `SELECT row_to_json(flowwatch_row) FROM (${bound.replace(/;\s*$/, "")}) flowwatch_row;`
      : bound;
    const result = await new Promise<string>((resolve) => {
      waiting = resolve;
      process.stdin.write(wrapped.trim() + ";\n\n");
    });
    if (/ERROR:|FATAL:/.test(errors)) throw new Error(errors);
    const rows = [...result.matchAll(/row_to_json = "(.*)"\s+\(typeid/g)].map(
      (m) => JSON.parse(m[1]),
    );
    return { rows, rowCount: rows.length };
  };
  return {
    query,
    release() {},
    async end() {
      process.stdin.end();
      await new Promise((resolve) => process.once("exit", resolve));
    },
  };
}
