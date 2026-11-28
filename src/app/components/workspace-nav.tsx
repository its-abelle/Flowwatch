"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function WorkspaceNav() {
  const pathname = usePathname();
  return (
    <nav className="workspace-nav" aria-label="Main">
      <Link
        href="/"
        aria-current={pathname !== "/genuine" ? "page" : undefined}
      >
        <span aria-hidden="true">▤</span> Case inbox
      </Link>
      <Link
        href="/genuine"
        aria-current={pathname === "/genuine" ? "page" : undefined}
      >
        <span aria-hidden="true">⇄</span> Genuine DeFi evidence
      </Link>
    </nav>
  );
}
