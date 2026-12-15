"use client";

import Link from "next/link";
import { useState } from "react";

type Mode = "verify" | "reset" | "forgot" | "resend";

export default function AuthFlowForm({ mode, token = "", sent = false }: { mode: Mode; token?: string; sent?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [verificationCode, setVerificationCode] = useState(token);
  const [issuedCode, setIssuedCode] = useState("");
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    const code = issuedCode || verificationCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Could not copy the code. Please copy it manually.");
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);
    const endpoint = mode === "verify" ? "/api/auth/verify-email" : mode === "reset" ? "/api/auth/reset-password" : mode === "resend" ? "/api/auth/resend-verification" : "/api/auth/forgot-password";
    const code = verificationCode.trim();
    const body = mode === "verify" ? { token: code } : mode === "reset"
      ? { token, password: String(form.get("password") ?? "") }
      : { email: String(form.get("email") ?? "") };
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json() as { error?: string; verificationCode?: string };
      if (!response.ok) {
        setError(result.error ?? "This request could not be completed.");
        return;
      }
      if (result.verificationCode) setIssuedCode(result.verificationCode);
      setNotice(mode === "verify" ? "Your email is verified. You can now sign in." : mode === "reset" ? "Your password has been updated. You can sign in with the new password." : mode === "resend" ? "If this address needs verification, a new code/link will be sent." : "If that email belongs to an account, a password reset link will be sent.");
    } catch {
      setError("Unable to reach GuanemX. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sent && mode === "verify") return <div className="auth-flow-message"><p>Check your email for a verification code/link. If it did not arrive, you can request another one below. You can also paste the code here to verify.</p><AuthFlowForm mode="verify" token={token} /><AuthFlowForm mode="resend" /><Link href="/login">Continue to sign in</Link></div>;
  if ((mode === "reset") && !token) return <div className="auth-flow-message"><p>This password reset link is missing or invalid.</p><Link href="/forgot-password">Request another link</Link></div>;

  return <form className="auth-form" onSubmit={submit}>
    {mode === "verify" && <label className="auth-field">Verification code<input type="text" name="token" value={verificationCode} onChange={(e) => setVerificationCode(e.target.value)} autoComplete="one-time-code" required /><small>Paste the code from your email, or open the verification link.</small></label>}
    {mode === "verify" && (issuedCode || verificationCode) && <div className="finance-actions"><button type="button" className="button button-quiet" onClick={() => void copyCode()}>{copied ? "Copied" : "Copy verification code"}</button></div>}
    {(mode === "forgot" || mode === "resend") && <label className="auth-field">Email address<input type="email" name="email" autoComplete="email" maxLength={254} required /></label>}
    {mode === "reset" && <label className="auth-field">New password
      <div className="password-input-wrap">
        <input type={showPassword ? "text" : "password"} name="password" autoComplete="new-password" minLength={12} maxLength={72} required />
        <button type="button" className="password-toggle" onClick={() => setShowPassword((v) => !v)} aria-pressed={showPassword} aria-label={showPassword ? "Hide password" : "Show password"}>
          {showPassword ? "Hide" : "Show"}
        </button>
      </div>
      <small>Use 12 to 72 characters.</small>
    </label>}
    {error && <p className="auth-error" role="alert">{error}</p>}
    {notice && <p className="finance-success" role="status">{notice} {issuedCode && <> Verification code: <code>{issuedCode}</code></>} <Link href="/login">Sign in</Link></p>}
    {!notice && <button className="button auth-submit" disabled={busy}>{busy ? "Please wait…" : mode === "verify" ? "Verify email" : mode === "reset" ? "Save new password" : mode === "resend" ? "Resend verification code/link" : "Send reset link"}</button>}
    {mode === "forgot" && <div className="auth-switch"><Link href="/login">Back to sign in</Link></div>}
  </form>;
}
