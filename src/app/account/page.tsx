import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import AccountFrame from "@/components/account-frame";
import { accountServices } from "@/components/account-navigation";
import AccountTradingHero from "@/components/account-trading-hero";

export const dynamic = "force-dynamic";

const serviceDetails: Record<string, string> = {
  "/account/market": "View market prices and chart information.",
  "/robots": "Explore automated strategies and risk details.",
  "/account/my-robots": "Review your active and past subscriptions.",
  "/account/wallet": "View your available and pending balances.",
  "/account/recharge": "Add funds using an agent-confirmed manual recharge.",
  "/account/payout-setup": "Save a bank or mobile-money payout destination.",
  "/account/withdrawals": "Manage withdrawal requests and their status.",
  "/account/transactions": "Review your account transaction history.",
  "/account/community": "Connect with the GuanemX community.",
  "/account/profile": "Manage your personal account information.",
  "/account/security": "Manage your password and account security.",
};

const activeServices = new Set([
  "/account/recharge",
  "/account/payout-setup",
  "/account/wallet",
  "/account/withdrawals",
  "/account/transactions",
  "/account/my-robots",
  "/account/community",
  "/account/profile",
  "/account/security",
  "/robots",
]);

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount");

  return (
    <AccountFrame user={user} activeHref="/account">
      <AccountTradingHero name={user.name} status={user.status} />
      <div className="account-section-heading">
        <div>
          <span className="label">SERVICES</span>
          <h2>Explore your account</h2>
        </div>
        <span>{accountServices.length} services</span>
      </div>
      <div className="service-grid">
        {accountServices
          .filter((service) => service.name !== "Dashboard")
          .map((service) => (
            <Link className="service-card" href={service.href} key={service.name}>
              <span className="service-icon">{service.icon}</span>
              <span className={activeServices.has(service.href) ? "service-state ready" : "service-state"}>
                {activeServices.has(service.href) ? "Available" : "Coming soon"}
              </span>
              <h3>{service.name}</h3>
              <p>{serviceDetails[service.href]}</p>
              <span className="service-arrow">{activeServices.has(service.href) ? "Explore ->" : "Details ->"}</span>
            </Link>
          ))}
      </div>
      <p className="account-risk-note">Past performance does not guarantee future results. Trading involves risk and losses are possible.</p>
    </AccountFrame>
  );
}
