"use client";

import { useEffect, useState } from "react";

type Destination = { id: string; category: string; provider: string; accountHolder: string; accountNumberLast4: string; isDefault: boolean };

const CRYPTO_OPTIONS = [
  { name: "Tether (USDT)", logo: "https://cryptologos.cc/logos/tether-usdt-logo.png" },
  { name: "Bitcoin (BTC)", logo: "https://cryptologos.cc/logos/bitcoin-btc-logo.png" },
  { name: "Ethereum (ETH)", logo: "https://cryptologos.cc/logos/ethereum-eth-logo.png" },
  { name: "BNB (BNB)", logo: "https://cryptologos.cc/logos/bnb-bnb-logo.png" },
  { name: "Tron (TRX)", logo: "https://cryptologos.cc/logos/tron-trx-logo.png" },
  { name: "USDC (USDC)", logo: "https://cryptologos.cc/logos/usd-coin-usdc-logo.png" },
];

function cryptoLogoFor(name: string) {
  const n = name.toLowerCase();
  const match = CRYPTO_OPTIONS.find((o) => n.includes(o.name.toLowerCase().split(" ")[0]) || n.includes((o.name.match(/\(([^)]+)\)/)?.[1] ?? "").toLowerCase()));
  return match?.logo ?? null;
}

export default function PayoutSetupPanel() {
  const [items, setItems] = useState<Destination[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState<"MOBILE_MONEY" | "BANK" | "CRYPTO">("MOBILE_MONEY");
  const [provider, setProvider] = useState("");
  async function load() {
    const response = await fetch("/api/payout-destinations", { cache: "no-store" });
    if (response.ok) setItems((await response.json() as { destinations: Destination[] }).destinations);
  }
  useEffect(() => { void load(); }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const response = await fetch("/api/payout-destinations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        category, provider, accountHolder: form.get("accountHolder"), accountNumber: form.get("accountNumber"),
      }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) { setError(result.error ?? "Unable to save payout details."); return; }
      formElement.reset(); setProvider(""); setCategory("MOBILE_MONEY"); await load();
    } catch { setError("Unable to reach GuanemX. Try again."); }
    finally { setBusy(false); }
  }
  const isCrypto = category === "CRYPTO";
  return <div className="finance-layout">
    <section className="finance-card"><span className="label">PAYOUT SETUP</span><h2>Save a payout destination</h2><p>Save your own bank, mobile-money, or crypto payout destination. Account numbers/addresses are encrypted before they are stored.</p>
      <form className="finance-form" onSubmit={submit}>
        <label className="auth-field">Account type<select name="category" required value={category} onChange={(e) => { const v = e.target.value as "MOBILE_MONEY" | "BANK" | "CRYPTO"; setCategory(v); if (v !== "CRYPTO") setProvider(""); }}><option value="MOBILE_MONEY">Mobile money</option><option value="BANK">Bank account</option><option value="CRYPTO">Crypto</option></select></label>
        {isCrypto ? <label className="auth-field">Cryptocurrency<select name="provider" value={provider} onChange={(e) => setProvider(e.target.value)} required><option value="">Select cryptocurrency</option>{CRYPTO_OPTIONS.map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}</select><small>The logo is shown automatically based on the selected cryptocurrency.</small></label>
          : <label className="auth-field">Provider name<input name="provider" maxLength={80} placeholder="Enter your bank or mobile-money provider" value={provider} onChange={(e) => setProvider(e.target.value)} required /></label>}
        <label className="auth-field">{isCrypto ? "Wallet label / owner name" : "Account-holder name"}<input name="accountHolder" minLength={2} maxLength={120} autoComplete="name" required /></label>
        <label className="auth-field">{isCrypto ? "Wallet address" : "Account number"}<input name="accountNumber" minLength={4} maxLength={isCrypto ? 200 : 34} autoComplete="off" inputMode="text" pattern={isCrypto ? "[a-zA-Z0-9:._-]+" : "[a-zA-Z0-9 -]+"} placeholder={isCrypto ? "Paste your crypto wallet address" : undefined} required /></label>
        {error && <p className="auth-error" role="alert">{error}</p>}<button className="button" disabled={busy}>{busy ? "Saving…" : "Save payout details"}</button>
      </form>
    </section>
    <section className="finance-card"><span className="label">SAVED DESTINATIONS</span><h2>Your payout accounts</h2>{items.length === 0 ? <p className="finance-empty">Save a destination before requesting a withdrawal.</p> : <div className="finance-list">{items.map((item) => { const logo = item.category === "CRYPTO" ? cryptoLogoFor(item.provider) : null; return <article className="finance-row" key={item.id}><div className="crypto-wallet-row-main">{logo ? <img src={logo} alt={`${item.provider} logo`} className="crypto-wallet-logo" loading="lazy" /> : item.category === "CRYPTO" ? <span className="crypto-wallet-logo-fallback" aria-hidden="true">₿</span> : null}<div><strong>{item.provider}</strong><small>{item.category === "BANK" ? "Bank account" : item.category === "CRYPTO" ? "Crypto" : "Mobile money"} · {item.accountHolder}</small></div></div><div><span className="finance-status completed">•••• {item.accountNumberLast4}</span>{item.isDefault && <small>Default destination</small>}</div></article>; })}</div>}</section>
  </div>;
}
