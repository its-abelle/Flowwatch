"use client";

import { useFormStatus } from "react-dom";

export function SubmitButton({
  children,
  pendingLabel = "Working…",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      {...props}
      type="submit"
      disabled={pending || props.disabled}
      aria-busy={pending}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

export function PrintCase() {
  return (
    <button className="secondary print-action" onClick={() => window.print()}>
      Print case / save PDF
    </button>
  );
}
