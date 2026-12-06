import Link from "next/link";
import BrandLogo from "@/components/brand-logo";
import MobileMenuToggle from "@/components/mobile-menu-toggle";

const steps = ["Create account", "Explore robots", "Choose a strategy", "Fund wallet", "Subscribe", "Monitor"];

export default function Home() {
  return <main>
      <header className="topbar">
        <div className="topbar-left">
          <BrandLogo />
          <MobileMenuToggle targetId="landing-nav" label="Menu" />
        </div>
        <nav id="landing-nav" className="topbar-nav" data-open="false">
          <a href="#how-it-works">How it works</a>
          <a href="#trust">Platform</a>
        </nav>
        <div className="nav-actions">
          <Link className="login-link" href="/login">Log in</Link>
          <Link className="button button-small" href="/register">Create account</Link>
        </div>
      </header>
    <section className="hero wrap">
      <div className="hero-copy"><div className="eyebrow"><i /> A clearer way to explore strategies</div><h1>Explore automated trading strategies <em>with confidence.</em></h1><p>Discover trading robots, compare strategies and risk information, and manage your subscriptions from one platform.</p><div className="hero-actions"><Link className="button" href="/robots">Explore robots <span>→</span></Link><Link className="button button-quiet" href="/register">Create account</Link></div><p className="microcopy">Trading involves risk and losses are possible. No return is guaranteed.</p></div>
      <div className="hero-card"><div className="card-top"><div><span className="label">MARKET OVERVIEW</span><h2>BTC / USD</h2></div><span className="market-status"><i /> Market view</span></div><div className="chart"><div className="chart-grid"/><svg viewBox="0 0 560 230" preserveAspectRatio="none" aria-label="Illustrative market chart preview"><defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#76e2bd" stopOpacity=".22"/><stop offset="1" stopColor="#76e2bd" stopOpacity="0"/></linearGradient></defs><path d="M0 177 C38 160 47 180 75 149 S119 169 145 132 S191 155 220 113 S259 133 291 110 S337 126 358 86 S400 116 432 70 S474 102 493 59 S527 84 560 35 V230 H0Z" fill="url(#fill)"/><path d="M0 177 C38 160 47 180 75 149 S119 169 145 132 S191 155 220 113 S259 133 291 110 S337 126 358 86 S400 116 432 70 S474 102 493 59 S527 84 560 35" fill="none" stroke="#76e2bd" strokeWidth="3"/></svg><div className="chart-tag">Illustrative preview</div></div><div className="chart-foot"><span>Market data availability depends on provider configuration</span><span>View chart ↗</span></div></div>
    </section>
    <section className="steps-section" id="how-it-works"><div className="wrap"><div className="section-heading"><div><span className="label">GETTING STARTED</span><h2>A simple path to explore</h2></div><p>Understand the strategy and subscription terms before you choose.</p></div><div className="steps">{steps.map((step, index) => <div className="step" key={step}><span className="step-number">0{index + 1}</span><span>{step}</span>{index < steps.length - 1 && <b>→</b>}</div>)}</div></div></section>
    <section className="trust-section wrap" id="trust"><div><span className="label">BUILT AROUND CLARITY</span><h2>Useful information.<br/>Straightforward choices.</h2></div><div className="trust-grid"><article><span>01</span><h3>Transparent pricing</h3><p>Review plan pricing and duration before subscribing.</p></article><article><span>02</span><h3>Clear risk information</h3><p>Compare strategies with risk information in context.</p></article><article><span>03</span><h3>Account control</h3><p>Manage subscriptions and account security in one place.</p></article></div></section>
    <footer className="footer wrap"><BrandLogo /><span>Past performance does not guarantee future results. Trading involves risk and losses are possible.</span><Link href="/robots">Explore robots →</Link></footer>
  </main>;
}
