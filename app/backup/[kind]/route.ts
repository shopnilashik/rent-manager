import { db } from "@/lib/db";
import { dumpAll, toCSV, toSQL } from "@/lib/backup";

export const dynamic = "force-dynamic";

const stamp = () => new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 16).replace("T", "_").replace(":", "-");

const file = (body: string, name: string, type: string) =>
  new Response(body, {
    headers: {
      "Content-Type": `${type}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });

export async function GET(_: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const s = stamp();
  switch (kind) {
    case "json": return file(JSON.stringify(await dumpAll(), null, 1), `rent-backup_${s}.json`, "application/json");
    case "sql": return file(toSQL(await dumpAll()), `rent-backup_${s}.sql`, "application/sql");
    case "tenants": {
      const { results } = await db().prepare(
        `SELECT t.id, t.name, t.flat, t.phone, b.name AS building, t.rent, t.service_charge, t.unit_rate, t.meter_start, t.active
         FROM tenants t LEFT JOIN buildings b ON b.id=t.building_id ORDER BY t.building_id, t.flat, t.name`).all();
      return file(toCSV(results as Record<string, unknown>[]), `tenants_${s}.csv`, "text/csv");
    }
    case "invoices": {
      const { results } = await db().prepare(
        `SELECT i.id, i.month, b.name AS building, t.name AS tenant, t.flat, i.rent, i.electricity, i.meter_prev, i.meter_curr, i.unit_rate,
           i.water, i.gas, i.service_charge, i.other, i.other_note, i.previous_due,
           (i.rent+i.electricity+i.water+i.gas+i.service_charge+i.other+i.previous_due) AS total, i.paid,
           (i.rent+i.electricity+i.water+i.gas+i.service_charge+i.other+i.previous_due-i.paid) AS balance, i.note
         FROM invoices i JOIN tenants t ON t.id=i.tenant_id LEFT JOIN buildings b ON b.id=t.building_id
         ORDER BY i.month DESC, t.building_id, t.flat, t.name`).all();
      return file(toCSV(results as Record<string, unknown>[]), `invoices_${s}.csv`, "text/csv");
    }
    default: return new Response("Not found", { status: 404 });
  }
}
