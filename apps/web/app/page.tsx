'use client';

import { useEffect, useState } from 'react';

const API = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4030';

type Product = {
  id: string; code: string; name: string; description: string;
  base_rate: string; deductible: string; max_coverage: string;
};
type Policy = {
  id: string; policy_number: string; product_name: string; status: string;
  insured_value: string; effective_from: string; effective_to: string;
};
type Quote = {
  id: string; user_id: string; policyholder_name: string; policyholder_email: string;
  product_name: string; insured_value: string; annual_premium: string; status: string;
};
type Claim = {
  id: string; claim_number: string; status: string; claimed_amount: string;
  description: string; incident_date: string; policy_number?: string;
};

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [email, setEmail] = useState('policyholder@insurecore.local');
  const [password, setPassword] = useState('InsureCore123!');
  const [token, setToken] = useState('');
  const [user, setUser] = useState<any>(null);
  const [message, setMessage] = useState('');
  const [amount, setAmount] = useState('500000');
  const [claims, setClaims] = useState<Claim[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [selectedQuote, setSelectedQuote] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('2026-01-01');
  const [effectiveTo, setEffectiveTo] = useState('2027-01-01');
  const [selectedPolicy, setSelectedPolicy] = useState('');
  const [incidentDate, setIncidentDate] = useState('2026-06-01');
  const [claimAmount, setClaimAmount] = useState('25000');
  const [claimDescription, setClaimDescription] = useState('Demo claim for assessment testing.');

  async function api(path: string, options: RequestInit = {}, authToken: string = token) {
    const headers = new Headers(options.headers || {});
    if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
    if (options.body) headers.set('Content-Type', 'application/json');
    const response = await fetch(`${API}${path}`, { ...options, headers });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error?.message || `Request failed (${response.status})`);
    return body.data;
  }

  async function loadProducts() {
    try { setProducts(await api('/api/v1/products')); }
    catch (error: any) { setMessage(error.message || 'API is not reachable. Start Docker Compose and refresh.'); }
  }

  async function login(e: any) {
    e.preventDefault();
    setMessage('Signing in...');
    try {
      const response = await fetch(`${API}/api/v1/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || 'Login failed');
      const authToken = body.data.token as string;
      setToken(authToken);
      setUser(body.data.user);
      localStorage.setItem('insurecore_token', authToken);
      setClaims([]); setPolicies([]); setQuotes([]); setSelectedPolicy('');
      setMessage(`Signed in as ${body.data.user.role}.`);
      // Load role-appropriate data immediately using the new token. Calling
      // the normal helpers here would use the previous (empty) React state.
      if (body.data.user.role === 'policyholder') {
        const [policyRows, claimRows] = await Promise.all([
          api('/api/v1/policies', {}, authToken),
          api('/api/v1/claims', {}, authToken)
        ]);
        setPolicies(policyRows);
        const firstActive = policyRows.find((p: Policy) => p.status === 'active');
        setSelectedPolicy(firstActive?.id || '');
        setClaims(claimRows);
        setMessage(`Signed in. ${policyRows.length} policy/policies and ${claimRows.length} claim(s) loaded.`);
      } else if (['agent', 'underwriter', 'administrator'].includes(body.data.user.role)) {
        const quoteRows = await api('/api/v1/quotes', {}, authToken);
        setQuotes(quoteRows.filter((q: Quote) => q.status === 'quoted'));
        setMessage(`Signed in. ${quoteRows.filter((q: Quote) => q.status === 'quoted').length} quote(s) available for issuance.`);
      }
    } catch (error: any) { setMessage(error.message); }
  }

  async function loadClaims() {
    try {
      const rows = await api('/api/v1/claims');
      setClaims(rows);
      setMessage(rows.length ? `${rows.length} claim(s) loaded.` : 'No claims found for this account yet. Create a policy and submit a claim below.');
    } catch (error: any) { setMessage(error.message); }
  }

  async function loadPolicies() {
    try {
      const rows = await api('/api/v1/policies');
      setPolicies(rows);
      if (rows.length) setSelectedPolicy(rows[0].id);
      setMessage(rows.length ? `${rows.length} policy/policies loaded.` : 'No policies found. A policy must be issued before a claim can be submitted.');
    } catch (error: any) { setMessage(error.message); }
  }

  async function loadQuotes() {
    try {
      const rows = await api('/api/v1/quotes');
      setQuotes(rows.filter((q: Quote) => q.status === 'quoted'));
      setMessage(rows.length ? 'Available quotes loaded for policy issuance.' : 'No quotes available. Sign in as policyholder and request a quote first.');
    } catch (error: any) { setMessage(error.message); }
  }

  async function requestQuote(productId: string) {
    try {
      const q = await api('/api/v1/quotes', {
        method: 'POST', body: JSON.stringify({ productId, insuredValue: Number(amount) })
      });
      setMessage(`Quote created successfully. Annual premium: ₹${Number(q.annual_premium).toLocaleString('en-IN')}. Sign in as an Agent or Underwriter to issue the policy.`);
    } catch (error: any) { setMessage(error.message); }
  }

  async function issuePolicy(e: any) {
    e.preventDefault();
    if (!selectedQuote) { setMessage('Select a quote first.'); return; }
    const quote = quotes.find(q => q.id === selectedQuote);
    if (!quote) { setMessage('Selected quote is no longer available. Reload quotes.'); return; }
    try {
      const issued = await api('/api/v1/policies/issue', {
        method: 'POST',
        body: JSON.stringify({ quoteId: selectedQuote, policyholderId: quote.user_id, effectiveFrom, effectiveTo })
      });
      setMessage(`Policy ${issued.policy_number} issued successfully for ${quote.policyholder_email}. Ask that policyholder to sign in and submit a claim.`);
      setSelectedQuote('');
      await loadQuotes();
    } catch (error: any) { setMessage(error.message); }
  }

  async function submitClaim(e: any) {
    e.preventDefault();
    if (!selectedPolicy) { setMessage('Load your policies and select an active policy first.'); return; }
    try {
      const claim = await api('/api/v1/claims', {
        method: 'POST',
        body: JSON.stringify({
          policyId: selectedPolicy, incidentDate,
          description: claimDescription, claimedAmount: Number(claimAmount)
        })
      });
      setMessage(`Claim submitted successfully: ${claim.claim_number}`);
      await loadClaims();
    } catch (error: any) { setMessage(error.message); }
  }

  function signOut() {
    setToken(''); setUser(null); setClaims([]); setPolicies([]); setQuotes([]);
    localStorage.removeItem('insurecore_token');
    setMessage('Signed out.');
  }

  useEffect(() => {
    loadProducts();
    const savedToken = localStorage.getItem('insurecore_token');
    if (!savedToken) return;
    (async () => {
      try {
        const me = await api('/api/v1/me', {}, savedToken);
        setToken(savedToken);
        setUser({ id: me.sub, email: me.email, role: me.role, name: me.name || me.email });
        if (me.role === 'policyholder') {
          const [policyRows, claimRows] = await Promise.all([
            api('/api/v1/policies', {}, savedToken), api('/api/v1/claims', {}, savedToken)
          ]);
          setPolicies(policyRows);
          setSelectedPolicy(policyRows.find((p: Policy) => p.status === 'active')?.id || '');
          setClaims(claimRows);
        } else if (['agent', 'underwriter', 'administrator'].includes(me.role)) {
          const quoteRows = await api('/api/v1/quotes', {}, savedToken);
          setQuotes(quoteRows.filter((q: Quote) => q.status === 'quoted'));
        }
      } catch {
        localStorage.removeItem('insurecore_token');
      }
    })();
  }, []);

  const isPolicyholder = user?.role === 'policyholder';
  const canIssue = ['agent', 'underwriter', 'administrator'].includes(user?.role);

  return (
    <main className="min-h-screen">
      <header className="bg-navy text-white px-8 py-5 flex justify-between items-center">
        <div><div className="text-2xl font-bold">InsureCore</div><div className="text-slate-300 text-sm">Insurance policy & claims operations</div></div>
        <span className="text-sm">Project 12 · Assessment Portal</span>
      </header>
      <section className="max-w-6xl mx-auto p-6">
        <div className="rounded-2xl bg-gradient-to-r from-navy to-teal text-white p-8 mb-6">
          <p className="uppercase tracking-widest text-xs text-teal-100">Digital insurance workspace</p>
          <h1 className="text-3xl font-bold mt-2">Protect what matters.</h1>
          <p className="mt-3 max-w-2xl text-slate-100">Explore synthetic insurance products, request quotes, issue policies, and manage claims workflows.</p>
        </div>

        <div className="grid md:grid-cols-3 gap-4 mb-6">
          <a href="#products" className="bg-white rounded-xl p-5 shadow-sm border hover:border-teal cursor-pointer block"><div className="font-bold">Insurance products</div><p className="text-sm text-slate-500 mt-2">Browse products and request a quote.</p><span className="text-teal text-sm mt-3 inline-block">Go to products →</span></a>
          <a href="#policy-lifecycle" className="bg-white rounded-xl p-5 shadow-sm border hover:border-teal cursor-pointer block"><div className="font-bold">Policy lifecycle</div><p className="text-sm text-slate-500 mt-2">Load quotes and issue policies.</p><span className="text-teal text-sm mt-3 inline-block">Go to policy lifecycle →</span></a>
          <a href="#claims-operations" className="bg-white rounded-xl p-5 shadow-sm border hover:border-teal cursor-pointer block"><div className="font-bold">Claims operations</div><p className="text-sm text-slate-500 mt-2">Submit and view claims.</p><span className="text-teal text-sm mt-3 inline-block">Go to claims →</span></a>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <section id="products" className="bg-white rounded-xl p-6 shadow-sm border">
            <h2 className="font-bold text-xl mb-4">Insurance products</h2>
            <label className="text-sm text-slate-600">Insured value (INR)</label>
            <input className="border rounded-lg p-2 w-full mt-1 mb-4" type="number" min="1" value={amount} onChange={e => setAmount(e.target.value)} />
            <div className="space-y-3">
              {products.map(p => <div key={p.id} className="border rounded-lg p-4">
                <div className="flex justify-between"><b>{p.name}</b><span className="text-xs text-teal">{p.code}</span></div>
                <p className="text-sm text-slate-500 my-2">{p.description}</p>
                <p className="text-xs text-slate-500">Base rate {p.base_rate} · Deductible ₹{Number(p.deductible).toLocaleString('en-IN')}</p>
                <button disabled={!isPolicyholder} onClick={() => requestQuote(p.id)} className="mt-3 bg-teal text-white px-4 py-2 rounded-lg text-sm disabled:opacity-40 disabled:cursor-not-allowed">Request quote</button>
              </div>)}
            </div>
            {!isPolicyholder && <p className="text-xs text-slate-500 mt-3">Sign in as a policyholder to request a quote.</p>}
          </section>

          <section className="bg-white rounded-xl p-6 shadow-sm border">
            <h2 className="font-bold text-xl mb-4">Secure sign in</h2>
            {!user ? <form onSubmit={login} className="space-y-3">
              <input className="border rounded-lg p-3 w-full" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" required />
              <input className="border rounded-lg p-3 w-full" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" required />
              <button className="bg-navy text-white rounded-lg px-5 py-3 w-full">Sign in</button>
            </form> : <div>
              <p className="text-sm">Signed in: <b>{user.name}</b></p><p className="text-sm text-slate-500">{user.role}</p>
              <button onClick={signOut} className="border rounded-lg px-4 py-2 mt-4">Sign out</button>
              {isPolicyholder && <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={loadPolicies} className="bg-navy text-white rounded-lg px-4 py-2">Load my policies</button>
                <button onClick={loadClaims} className="bg-teal text-white rounded-lg px-4 py-2">Load my claims</button>
              </div>}
              {canIssue && <button onClick={loadQuotes} className="bg-navy text-white rounded-lg px-4 py-2 mt-3">Load quotes to issue policies</button>}
            </div>}
            <p role="status" aria-live="polite" className="text-sm mt-4 text-teal-700 min-h-6">{message}</p>
            <div className="mt-5 bg-slate-50 rounded-lg p-3 text-xs text-slate-500">Demo password: InsureCore123! · Role-specific emails are listed below.</div>
          </section>
        </div>

        <section id="policy-lifecycle" className="bg-white rounded-xl p-6 shadow-sm border mt-6">
          <h2 className="font-bold text-xl">Policy lifecycle</h2>
          <p className="text-sm text-slate-500 mt-1">A quote must be created by a policyholder and issued by an agent or underwriter before a claim can be filed.</p>
          {canIssue && <form onSubmit={issuePolicy} className="grid md:grid-cols-2 gap-3 mt-4">
            <label className="text-sm">Available quote
              <select className="border rounded-lg p-3 w-full mt-1" value={selectedQuote} onChange={e => setSelectedQuote(e.target.value)}>
                <option value="">Select a quote</option>
                {quotes.map(q => <option key={q.id} value={q.id}>{q.policyholder_name} · {q.product_name} · ₹{Number(q.annual_premium).toLocaleString('en-IN')}</option>)}
              </select>
            </label>
            <label className="text-sm">Effective from<input className="border rounded-lg p-3 w-full mt-1" type="date" value={effectiveFrom} onChange={e => setEffectiveFrom(e.target.value)} required /></label>
            <label className="text-sm">Effective to<input className="border rounded-lg p-3 w-full mt-1" type="date" value={effectiveTo} onChange={e => setEffectiveTo(e.target.value)} required /></label>
            <div className="flex items-end"><button className="bg-teal text-white rounded-lg px-5 py-3">Issue selected policy</button></div>
          </form>}
          {isPolicyholder && <div className="mt-4"><button onClick={loadPolicies} className="bg-navy text-white rounded-lg px-4 py-2">Refresh my policies</button>
            {policies.map(p => <div key={p.id} className="border rounded-lg p-3 mt-2 text-sm">{p.policy_number} · {p.product_name} · {p.status} · ₹{Number(p.insured_value).toLocaleString('en-IN')}</div>)}
          </div>}
          {!user && <p className="text-sm text-slate-500 mt-3">Sign in with an Agent or Underwriter account to issue a policy.</p>}
        </section>

        <section id="claims-operations" className="bg-white rounded-xl p-6 shadow-sm border mt-6">
          <h2 className="font-bold text-xl">Claims operations</h2>
          <p className="text-sm text-slate-500 mt-1">Submit a claim against an active policy, then load the claim list to see its status.</p>
          {isPolicyholder ? <form onSubmit={submitClaim} className="grid md:grid-cols-2 gap-3 mt-4">
            <label className="text-sm">Policy
              <select className="border rounded-lg p-3 w-full mt-1" value={selectedPolicy} onChange={e => setSelectedPolicy(e.target.value)} required>
                <option value="">Select an active policy</option>
                {policies.filter(p => p.status === 'active').map(p => <option key={p.id} value={p.id}>{p.policy_number} · {p.product_name}</option>)}
              </select>
            </label>
            <label className="text-sm">Incident date<input className="border rounded-lg p-3 w-full mt-1" type="date" min={policies.find(p => p.id === selectedPolicy)?.effective_from?.slice(0, 10)} max={policies.find(p => p.id === selectedPolicy)?.effective_to?.slice(0, 10)} value={incidentDate} onChange={e => setIncidentDate(e.target.value)} required /></label>
            <label className="text-sm">Claim amount (INR)<input className="border rounded-lg p-3 w-full mt-1" type="number" min="1" value={claimAmount} onChange={e => setClaimAmount(e.target.value)} required /></label>
            <label className="text-sm md:col-span-2">Incident description<textarea className="border rounded-lg p-3 w-full mt-1" minLength={10} value={claimDescription} onChange={e => setClaimDescription(e.target.value)} required /></label>
            <div><button className="bg-teal text-white rounded-lg px-5 py-3">Submit claim</button></div>
          </form> : <p className="text-sm text-slate-500 mt-3">Sign in as the policyholder to submit a claim. Claims officers can sign in to review/assess claims through the API.</p>}
          {claims.length > 0 && <div className="overflow-x-auto mt-5"><h3 className="font-semibold mb-2">My claims</h3><table className="w-full text-sm text-left"><thead><tr className="border-b"><th className="p-2">Claim number</th><th className="p-2">Policy</th><th className="p-2">Incident date</th><th className="p-2">Amount</th><th className="p-2">Status</th></tr></thead><tbody>{claims.map(c => <tr className="border-b" key={c.id}><td className="p-2">{c.claim_number}</td><td className="p-2">{c.policy_number || '—'}</td><td className="p-2">{String(c.incident_date).slice(0,10)}</td><td className="p-2">₹{Number(c.claimed_amount).toLocaleString('en-IN')}</td><td className="p-2">{c.status}</td></tr>)}</tbody></table></div>}
        </section>

        <section className="bg-white rounded-xl p-6 shadow-sm border mt-6">
          <h2 className="font-bold text-lg">Demo accounts</h2>
          <div className="grid md:grid-cols-3 gap-2 text-sm text-slate-600 mt-3">
            <p>Policyholder: policyholder@insurecore.local</p><p>Agent: agent@insurecore.local</p><p>Underwriter: underwriter@insurecore.local</p><p>Claims officer: claims@insurecore.local</p><p>Finance: finance@insurecore.local</p><p>Admin: admin@insurecore.local</p>
          </div>
          <p className="text-xs text-slate-500 mt-2">Password for all demo accounts: InsureCore123!</p>
        </section>
        <footer className="text-center text-xs text-slate-400 py-8">Educational demonstration · Synthetic data only · Not an insurance provider</footer>
      </section>
    </main>
  );
}
