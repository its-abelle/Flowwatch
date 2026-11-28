import type { Metadata } from 'next';
import Link from 'next/link';
import './styles.css';
export const metadata: Metadata = { title: 'FlowWatch · Deposit review', description: 'Read-only Solana funding evidence with private operator credits.' };
export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><header className="app-header"><Link className="brand" href="/"><span className="brand-mark" aria-hidden="true">≋</span>FlowWatch</Link><nav aria-label="Main"><Link href="/">Case inbox</Link><Link href="/genuine">Genuine DeFi evidence</Link></nav><span className="local">Local analyst demo</span></header><main>{children}</main><footer>Read-only on Solana · Private operator credits · No custody or wallet connection</footer></body></html>;
}
