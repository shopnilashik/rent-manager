"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavLinks({ items }: { items: { href: string; icon: string; label: string }[] }) {
  const path = usePathname();
  return (
    <div className="links">
      {items.map((x) => {
        const active = x.href === "/" ? path === "/" : path.startsWith(x.href);
        return (
          <Link key={x.href} href={x.href} className={active ? "active" : ""}>
            <span className="ic">{x.icon}</span><span>{x.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
