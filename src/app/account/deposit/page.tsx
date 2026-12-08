import { redirect } from "next/navigation";
import AccountFrame from "@/components/account-frame";
import RechargePanel from "@/components/recharge-panel";
import { getCurrentUser } from "@/lib/auth";
import { getPlatformSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function DepositPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Fdeposit");
  const settings = await getPlatformSettings();
  return <AccountFrame user={user} activeHref="/account/deposit"><header className="account-header"><div><span className="label">MAIN BALANCE</span><h1>Deposit Funds</h1><p>Choose your preferred payment method. Deposits are confirmed by an assigned agent.</p></div></header><RechargePanel userId={user.id} rate={settings.usdToRwfRate.toString()} minimumAmount={settings.minimumDepositAmount.toFixed(0)} /></AccountFrame>;
}
