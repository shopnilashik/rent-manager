"use client";
import { useFormStatus } from "react-dom";

/** Submit button that shows a spinner while its server action runs. */
export default function SubmitBtn({ children, className = "act-btn" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending} aria-busy={pending}>{pending ? "⏳" : children}</button>;
}
