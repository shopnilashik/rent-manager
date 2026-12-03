import Link from "next/link";
import type { Building } from "@/lib/db";

/** Building filter tabs. `b` = selected id ("" = all). Keeps other query params. */
export default function BuildingTabs({
  buildings, b, path, params = {}, allLabel,
}: { buildings: Building[]; b: string; path: string; params?: Record<string, string>; allLabel: string }) {
  if (buildings.length < 2) return null;
  const href = (id: string) => {
    const q = new URLSearchParams({ ...params, ...(id ? { b: id } : {}) }).toString();
    return q ? `${path}?${q}` : path;
  };
  const tabs = [{ id: "", name: allLabel }, ...buildings.map((x) => ({ id: String(x.id), name: x.name }))];
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <Link key={t.id} href={href(t.id)} className={t.id === b ? "on" : ""}>{t.name}</Link>
      ))}
    </div>
  );
}
