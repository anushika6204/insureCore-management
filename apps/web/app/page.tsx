"use client";

import { FormEvent, useState } from "react";

type Session = { accessToken: string; user: { email: string; role: string } };

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [view, setView] = useState("Overview");
  const [error, setError] = useState("");

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch(`${API}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || "Login failed");
      setSession(body.data);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Login failed"); }
  }

  if (!session) return (
    <main className="login">
      <form className="card login-card" onSubmit={login}>
        <div className="brand" style={{ color: "#17213a", marginBottom: 20 }}>Insure<span>Core</span></div>
        <h1>Welcome back</h1>
        <p>Sign in to your insurance workspace.</p>
        <label className="field">Email<input name="email" type="email" defaultValue="policyholder@insurecore.test" required /></label>
        <label className="field">Password<input name="password" type="password" defaultValue="Insure123!" minLength={8} required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" style={{ width: "100%", marginTop: 18 }} type="submit">Sign in</button>
      </form>
    </main>
  );

  const nav = ["Overview", "Policies", "Claims", "Documents", "Support"];
  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand">Insure<span>Core</span></div>
        <nav className="nav" aria-label="Main navigation">
          {nav.map(item => <button key={item} className={view === item ? "active" : ""} onClick={() => setView(item)}>{item}</button>)}
        </nav>
      </aside>
      <section className="main">
        <header className="topbar">
          <div><small>POLICYHOLDER WORKSPACE</small><h1>{view}</h1></div>
          <div className="avatar" title={session.user.email}>{session.user.email[0].toUpperCase()}</div>
        </header>
        <div className="metrics">
          <article className="card metric"><small>Active policies</small><strong>3</strong></article>
          <article className="card metric"><small>Open claims</small><strong>1</strong></article>
          <article className="card metric"><small>Annual premium</small><strong>$1,860</strong></article>
          <article className="card metric"><small>Coverage</small><strong>$265k</strong></article>
        </div>
        <div className="grid">
          <article className="card">
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <h2>{view === "Claims" ? "Recent claims" : "Your policies"}</h2>
              <button className="secondary">View all</button>
            </div>
            <table className="table">
              <thead><tr><th>Number</th><th>Product</th><th>Status</th><th>Value</th></tr></thead>
              <tbody>
                <tr><td>POL-2841</td><td>Home Safe</td><td><span className="status">Active</span></td><td>$250,000</td></tr>
                <tr><td>POL-7720</td><td>Auto Plus</td><td><span className="status">Active</span></td><td>$50,000</td></tr>
                <tr><td>CLM-1042</td><td>Collision</td><td><span className="status pending">In review</span></td><td>$3,200</td></tr>
              </tbody>
            </table>
          </article>
          <article className="card">
            <h2>Quick actions</h2>
            <p>Manage your insurance needs.</p>
            <div className="actions"><button className="primary">Get a quote</button><button className="secondary">Submit claim</button></div>
          </article>
        </div>
      </section>
    </main>
  );
}
