import { db } from "./db";

/** Tables in restore order (parents first). */
export const TABLES = ["settings", "buildings", "tenants", "invoices", "activity"] as const;
export type Table = (typeof TABLES)[number];
export type Dump = { app: "rent-invoice"; version: 1; created: string; tables: Record<Table, Record<string, unknown>[]> };

export async function dumpAll(): Promise<Dump> {
  const res = await db().batch(TABLES.map((t) => db().prepare(`SELECT * FROM ${t} ORDER BY id`)));
  const tables = Object.fromEntries(TABLES.map((t, k) => [t, res[k].results as Record<string, unknown>[]])) as Dump["tables"];
  return { app: "rent-invoice", version: 1, created: new Date().toISOString(), tables };
}

const sqlVal = (v: unknown) =>
  v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`;

export function toSQL(d: Dump) {
  const out = [`-- rent-invoice backup ${d.created}`, "-- Restore: wrangler d1 execute rent-invoice-db --remote --file backup.sql", "PRAGMA defer_foreign_keys=ON;"];
  for (const t of [...TABLES].reverse()) out.push(`DELETE FROM ${t};`);
  for (const t of TABLES)
    for (const r of d.tables[t]) {
      const cols = Object.keys(r);
      out.push(`INSERT INTO ${t} (${cols.join(", ")}) VALUES (${cols.map((c) => sqlVal(r[c])).join(", ")});`);
    }
  return out.join("\n") + "\n";
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** CSV with BOM so Excel shows Bangla correctly. */
export function toCSV(rows: Record<string, unknown>[], cols?: string[]) {
  const c = cols ?? Object.keys(rows[0] ?? {});
  return "﻿" + [c.join(","), ...rows.map((r) => c.map((k) => csvCell(r[k])).join(","))].join("\r\n") + "\r\n";
}

/** Replace all data with a JSON dump. Only columns that exist in the current schema are written. */
export async function restoreAll(d: Dump) {
  if (d?.app !== "rent-invoice" || !d.tables) throw new Error("bad-file");
  const colsRes = await db().batch(TABLES.map((t) => db().prepare(`SELECT name FROM pragma_table_info('${t}')`)));
  const known = Object.fromEntries(TABLES.map((t, k) => [t, new Set((colsRes[k].results as { name: string }[]).map((x) => x.name))]));
  const stmts = [...TABLES].reverse().map((t) => db().prepare(`DELETE FROM ${t}`));
  for (const t of TABLES)
    for (const r of (d.tables as Partial<Dump["tables"]>)[t] ?? []) {
      const cols = Object.keys(r).filter((c) => known[t].has(c));
      stmts.push(db().prepare(`INSERT INTO ${t} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`)
        .bind(...cols.map((c) => r[c] ?? null)));
    }
  await db().batch(stmts); // one transaction: all or nothing
}
