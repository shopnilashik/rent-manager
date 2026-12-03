"use client";
import type { ComponentProps } from "react";

/** <select> that submits its form as soon as the value changes. */
export default function AutoSelect(props: ComponentProps<"select">) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
