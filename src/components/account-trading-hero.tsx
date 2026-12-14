"use client";

import Link from "next/link";

export default function AccountTradingHero({ name, status }: { name: string; status: string }) {
  const first = name.split(" ")[0] || "Trader";
  return (
    <section className="account-trading-hero" aria-label="Trading activity animation">
      <div className="account-trading-copy">
        <span className="label">LIVE WORKSPACE</span>
        <h2>Trade with clarity, {first}.</h2>
        <p>Track your balance, robots, and activity from one dashboard. Markets move — manage your plan with discipline.</p>
        <div className="account-trading-tags">
          <span className={status === "ACTIVE" ? "account-status" : "account-status pending"}><i />{status === "ACTIVE" ? "Account active" : "Verification pending"}</span>
          <Link className="account-trading-tag" href="/robots">Robots</Link>
          <Link className="account-trading-tag" href="/account/wallet">Wallet</Link>
          <Link className="account-trading-tag" href="/account/transactions">Activity</Link>
        </div>
      </div>
      <div className="account-trading-visual" aria-hidden="true">
        <div className="trading-chart">
          <div className="trading-chart-head">
            <span className="trading-pair">GUANEMX / USD</span>
            <span className="trading-live"><i />LIVE</span>
          </div>
          <svg className="trading-chart-svg" viewBox="0 0 420 180" preserveAspectRatio="none">
            <defs>
              <linearGradient id="tg-line" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#1dbdff" />
                <stop offset="100%" stopColor="#48e6a0" />
              </linearGradient>
              <linearGradient id="tg-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1dbdff" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#1dbdff" stopOpacity="0" />
              </linearGradient>
              <filter id="tg-glow"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            </defs>
            <g className="trading-grid">
              {[30, 65, 100, 135].map((y) => <line key={y} x1="0" y1={y} x2="420" y2={y} />)}
              {[70, 140, 210, 280, 350].map((x) => <line key={x} x1={x} y1="0" x2={x} y2="180" />)}
            </g>
            <g className="trading-candles">
              {[
                [20, 120, 95, 110, 1], [45, 118, 88, 102, 1], [70, 108, 78, 92, 1], [95, 100, 72, 96, -1],
                [120, 104, 68, 80, 1], [145, 92, 58, 74, 1], [170, 86, 55, 78, -1], [195, 88, 52, 62, 1],
                [220, 74, 44, 58, 1], [245, 68, 40, 64, -1], [270, 72, 38, 50, 1], [295, 62, 34, 46, 1],
                [320, 58, 30, 52, -1], [345, 60, 28, 40, 1], [370, 52, 24, 36, 1], [395, 48, 20, 32, 1],
              ].map(([x, top, bot, close, up], i) => (
                <g key={i} className={up > 0 ? "candle up" : "candle down"} style={{ animationDelay: `${i * 0.06}s` }}>
                  <line x1={x} y1={bot} x2={x} y2={top} />
                  <rect x={Number(x) - 6} y={Math.min(Number(close), Number(top) + (Number(bot) - Number(top)) * 0.35)} width="12" height={Math.max(10, Math.abs(Number(bot) - Number(close)) * 0.55)} rx="2" />
                </g>
              ))}
            </g>
            <path className="trading-area" d="M0,130 C30,125 45,110 70,100 C95,90 110,98 140,78 C170,58 190,72 220,58 C250,44 265,56 295,42 C325,28 350,38 380,26 L420,18 L420,180 L0,180 Z" fill="url(#tg-fill)" />
            <path className="trading-line" d="M0,130 C30,125 45,110 70,100 C95,90 110,98 140,78 C170,58 190,72 220,58 C250,44 265,56 295,42 C325,28 350,38 380,26 L420,18" fill="none" stroke="url(#tg-line)" strokeWidth="3" strokeLinecap="round" filter="url(#tg-glow)" />
            <g className="trading-dot">
              <circle cx="420" cy="18" r="5" fill="#48e6a0" />
              <circle cx="420" cy="18" r="10" fill="#48e6a0" className="trading-pulse" />
            </g>
          </svg>
          <div className="trading-ticker">
            <span className="up">+2.4%</span>
            <span>24h activity</span>
            <span className="muted">Auto strategies</span>
          </div>
        </div>
      </div>
    </section>
  );
}
