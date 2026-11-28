import type { Metadata } from "next";
import Link from "next/link";
import { WorkspaceNav } from "./components/workspace-nav";
import "./styles.css";

export const metadata: Metadata = {
  title: "FlowWatch · Funding intelligence",
  description:
    "Explain shared funding across credited Solana deposits. Inspect every transfer behind a finding.",
};

export default function Layout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#workspace-content">
          Skip to content
        </a>
        <aside className="workspace-sidebar">
          <Link className="brand" href="/">
            <span className="brand-mark" aria-hidden="true">
              ≋
            </span>
            FlowWatch
          </Link>
          <div className="workspace-identity">
            <strong>Off-ramp workspace</strong>
            <span>Deposit investigations</span>
          </div>
          <WorkspaceNav />
          <div className="sidebar-bottom">
            <span className="connection-dot" aria-hidden="true" />
            <strong>Read-only on Solana</strong>
            <p>Customer credits and review decisions stay offchain.</p>
          </div>
        </aside>
        <div className="workspace-body">
          <header className="workspace-bar">
            <span>Funding intelligence</span>
            <span className="local">
              Local analyst demo{" "}
              <span className="analyst-avatar" aria-hidden="true">
                FW
              </span>
            </span>
          </header>
          <main id="workspace-content">{children}</main>
          <footer>
            FlowWatch · Evidence-led deposit review{" "}
            <span>Common ownership and intent remain unknown.</span>
          </footer>
        </div>
      </body>
    </html>
  );
}
