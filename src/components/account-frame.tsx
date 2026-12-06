import Link from "next/link";
import AccountNavigation from "@/components/account-navigation";
import type { getCurrentUser } from "@/lib/auth";
import { formatUsd } from "@/lib/money";
import { prisma } from "@/lib/prisma";

type AccountUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export default async function AccountFrame({ user, activeHref, children }: { user: AccountUser; activeHref: string; children: React.ReactNode }) {
  const wallet = await prisma.wallet.findUnique({ where: { userId: user.id }, select: { availableBalance: true, currency: true } });

  return (
    <main className="account-shell">
      <AccountNavigation user={user} activeHref={activeHref} />
      <section className="account-main">
        <div className="account-topbar">
          <div className="account-topbar-left">
            <span className="label">ACCOUNT</span>
            <strong className="account-topbar-title">{user.name.split(" ")[0]}</strong>
          </div>
          <div className="account-topbar-actions">
            <Link className="account-topbar-pill" href="/account/wallet">
              <span className="account-topbar-pill-label">Wallet balance</span>
              <strong>{formatUsd(wallet?.availableBalance ?? 0)}</strong>
            </Link>
            <Link className="account-topbar-pill" href="/account/profile">
              <span className="account-topbar-pill-label">Profile</span>
              <strong>{user.name}</strong>
            </Link>
          </div>
        </div>
        {children}
      </section>
    </main>
  );
}
