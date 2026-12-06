import AccountNavigation from "@/components/account-navigation";
import type { getCurrentUser } from "@/lib/auth";
import { formatUsd } from "@/lib/money";
import { prisma } from "@/lib/prisma";

type AccountUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export default async function AccountFrame({ user, activeHref, children }: { user: AccountUser; activeHref: string; children: React.ReactNode }) {
  const wallet = await prisma.wallet.findUnique({ where: { userId: user.id }, select: { availableBalance: true, currency: true } });
  const walletBalance = formatUsd(wallet?.availableBalance ?? 0);

  return (
    <main className="account-shell">
      <AccountNavigation user={user} activeHref={activeHref} walletBalance={walletBalance} />
      <section className="account-main">{children}</section>
    </main>
  );
}
