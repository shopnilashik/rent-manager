"use client";
import { useEffect } from "react";

/** Print button; `auto` opens the print dialog once on load (used by 🖨 links). */
export default function PrintButton({ label, auto = false }: { label: string; auto?: boolean }) {
  useEffect(() => {
    if (!auto) return;
    const id = setTimeout(() => window.print(), 400); // let fonts/layout settle
    return () => clearTimeout(id);
  }, [auto]);
  return <button onClick={() => window.print()}>{label}</button>;
}
