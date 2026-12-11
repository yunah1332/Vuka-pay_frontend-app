import { useEffect, useMemo, useRef, useState } from "react";

const ORDERS_STORAGE = "vukapay-mini-orders-v1";
const API_URL_STORAGE = "vukapay-mini-api-url";
const THEME_STORAGE = "vukapay-mini-theme";
const MAX_ORDERS = 100;
const MAX_AMOUNT_KES = 250000;
const statusLabels = { pending: "Pending", processing: "Processing", completed: "Completed", failed: "Failed" };

function loadOrders() {
  try {
    const saved = JSON.parse(localStorage.getItem(ORDERS_STORAGE) || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((order) => order && typeof order.id === "string").slice(0, MAX_ORDERS);
  } catch {
    return [];
  }
}

function normalizePhone(value) {
  let digits = String(value || "").replace(/[\s()+-]/g, "");
  if (/^0[17]\d{8}$/.test(digits)) digits = `254${digits.slice(1)}`;
  else if (/^[17]\d{8}$/.test(digits)) digits = `254${digits}`;
  return /^254[17]\d{8}$/.test(digits) ? digits : null;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatAmount(amount) {
  return new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 }).format(Number(amount) || 0);
}

function Modal({ open, onClose, children, className = "" }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`modal ${className}`}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      {children}
    </dialog>
  );
}

function TransactionRow({ order }) {
  const status = statusLabels[order.status] ? order.status : "pending";
  const reference = order.reference || order.id;
  return (
    <div className="transaction-row">
      <div className="transaction-name">
        <span className={`tx-symbol ${order.flow === "offramp" ? "offramp" : ""}`}>
          {order.flow === "offramp" ? "↗" : "↙"}
        </span>
        <span className="tx-copy">
          <strong>{order.flow === "offramp" ? "Send to M-Pesa" : "Buy crypto"}</strong>
          <small>{order.demo ? "Demo · " : ""}{order.flow === "offramp" ? "Off-ramp" : "On-ramp"} · +{order.phone_number || ""}</small>
        </span>
      </div>
      <span className="tx-reference" title={reference}>{reference}</span>
      <span className="tx-amount">KES {formatAmount(order.amount_kes)}</span>
      <span className={`status-pill status-${status}`}>{statusLabels[status]}</span>
      <span className="tx-date">{formatDate(order.created_at)}</span>
    </div>
  );
}

function TransactionsCard({ orders, emptyType = "overview" }) {
  return (
    <div className="transactions-card">
      {emptyType === "overview" ? (
        <div className="transaction-head">
          <span>TRANSACTION</span><span>REFERENCE</span><span>AMOUNT</span><span>STATUS</span><span>DATE</span>
        </div>
      ) : (
        <div className="transaction-head">
          <span>TRANSACTION</span><span>REFERENCE</span><span>AMOUNT</span><span>STATUS</span><span>DATE</span>
        </div>
      )}
      {orders.map((order) => <TransactionRow key={order.id} order={order} />)}
      {orders.length === 0 && (
        <div className="empty-state">
          <span className="empty-icon">{emptyType === "overview" ? "↗" : "◷"}</span>
          <strong>{emptyType === "overview" ? "No transactions yet" : "Nothing to see yet"}</strong>
          <p>{emptyType === "overview" ? "Your payments will show up here once you get started." : "Your payment activity will appear here."}</p>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const initialView = ["overview", "send", "buy", "activity"].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : "overview";
  const [view, setView] = useState(initialView);
  const [orders, setOrders] = useState(loadOrders);
  const [mode, setMode] = useState("demo");
  const [apiKey, setApiKey] = useState("");
  const [apiBaseUrl, setApiBaseUrl] = useState(
    localStorage.getItem(API_URL_STORAGE) || "http://127.0.0.1:8000/api/v1",
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [result, setResult] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [search, setSearch] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [activeFilter, setActiveFilter] = useState("all");
  const [activityFilter, setActivityFilter] = useState("all");
  const [lightTheme, setLightTheme] = useState(localStorage.getItem(THEME_STORAGE) === "light");

  useEffect(() => {
    document.body.classList.toggle("light-theme", lightTheme);
    localStorage.setItem(THEME_STORAGE, lightTheme ? "light" : "dark");
  }, [lightTheme]);

  useEffect(() => {
    const handleHash = () => {
      const next = location.hash.slice(1);
      setView(["overview", "send", "buy", "activity"].includes(next) ? next : "overview");
    };
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []);

  useEffect(() => {
    localStorage.setItem(ORDERS_STORAGE, JSON.stringify(orders.slice(0, MAX_ORDERS)));
  }, [orders]);

  function go(nextView) {
    setView(nextView);
    setSidebarOpen(false);
    history.replaceState(null, "", `#${nextView}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function showToast(title, message, type = "info") {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((current) => [...current, { id, title, message, type }]);
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4800);
  }

  const filteredOverview = useMemo(() => {
    let next = orders;
    if (activeFilter !== "all") next = next.filter((order) => order.flow === activeFilter);
    if (search) {
      const term = search.toLowerCase();
      next = next.filter((order) => [order.reference, order.phone_number, order.flow, order.status]
        .some((value) => String(value || "").toLowerCase().includes(term)));
    }
    return next;
  }, [orders, activeFilter, search]);

  const activityOrders = useMemo(
    () => activityFilter === "all" ? orders : orders.filter((order) => order.flow === activityFilter),
    [orders, activityFilter],
  );

  async function submitOrder(event, flow) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const phone = normalizePhone(formData.get("phone_number"));
    const amount = Number(formData.get("amount_kes"));
    const cryptoHash = String(formData.get("crypto_tx_hash") || "").trim();
    if (!phone) {
      showToast("Check the phone number", "Enter a valid Kenyan mobile number.", "error");
      return;
    }
    if (!Number.isInteger(amount) || amount < 1 || amount > MAX_AMOUNT_KES) {
      showToast("Check the amount", "Use a whole KES amount between 1 and 250,000.", "error");
      return;
    }
    if (flow === "offramp" && !cryptoHash) {
      showToast("Transaction hash required", "Use the hash for your verified crypto deposit.", "error");
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
      if (mode === "demo") {
        const suffix = Math.random().toString(36).slice(2, 10).toUpperCase();
        const order = {
          id: `demo-${Date.now()}-${suffix}`,
          reference: `EP-DEMO-${suffix}`,
          flow,
          amount_kes: amount,
          phone_number: phone,
          status: "pending",
          created_at: new Date().toISOString(),
          demo: true,
        };
        setOrders((current) => [order, ...current].slice(0, MAX_ORDERS));
        setResult(order);
        form.reset();
        return;
      }

      const payload = { amount_kes: amount, phone_number: phone };
      if (flow === "offramp") payload.crypto_tx_hash = cryptoHash;
      const response = await fetch(`${apiBaseUrl}/${flow}/`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
        body: JSON.stringify(payload),
      });
      const resultData = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(resultData.detail || resultData.error || `Backend returned HTTP ${response.status}.`);
      if (!resultData.order) throw new Error("The backend response did not include an order.");
      const order = { ...resultData.order, demo: false };
      setOrders((current) => [order, ...current.filter((saved) => saved.id !== order.id)].slice(0, MAX_ORDERS));
      setResult({ ...order, providerResponse: resultData.provider_response });
      form.reset();
    } catch (error) {
      const message = error instanceof TypeError
        ? "Could not reach the API. Check the URL, Django, and CORS setup."
        : error.message;
      showToast("Payment request failed", message, "error");
    } finally {
      submitButton.disabled = false;
    }
  }

  async function refreshOrders() {
    if (mode !== "api") {
      showToast("Demo mode", "Demo orders do not receive provider callbacks.");
      return;
    }
    const apiOrders = orders.filter((order) => !order.demo && order.id);
    if (!apiOrders.length) {
      showToast("Nothing to refresh", "Create an API order first.");
      return;
    }
    let updated = 0;
    try {
      for (const order of apiOrders) {
        const response = await fetch(`${apiBaseUrl}/orders/${encodeURIComponent(order.id)}/`, {
          headers: { "X-API-Key": apiKey },
        });
        if (!response.ok) continue;
        const data = await response.json();
        if (data.order) {
          Object.assign(order, data.order);
          updated += 1;
        }
      }
      setOrders([...orders]);
      showToast("Activity refreshed", `${updated} order${updated === 1 ? "" : "s"} checked with the backend.`);
    } catch {
      showToast("Refresh failed", "The API could not be reached.", "error");
    }
  }

  async function connectApi(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const url = String(formData.get("api_url") || "").trim();
    const key = String(formData.get("api_key") || "").trim();
    let baseUrl;
    try {
      const parsed = new URL(url);
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
      baseUrl = parsed.toString().replace(/\/+$/, "");
    } catch {
      showToast("Check the API URL", "Enter a complete URL such as http://127.0.0.1:8000/api/v1.", "error");
      return;
    }
    if (!key) {
      showToast("API key required", "Enter the API key configured in the Django backend.", "error");
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const response = await fetch(`${baseUrl}/health/`);
      if (!response.ok) throw new Error(`Health check returned HTTP ${response.status}.`);
      setApiBaseUrl(baseUrl);
      setApiKey(key);
      localStorage.setItem(API_URL_STORAGE, baseUrl);
      setMode("api");
      setSettingsOpen(false);
      showToast("API connected", "New orders will be sent to your Django backend.");
    } catch (error) {
      showToast("Connection failed", error instanceof TypeError
        ? "Could not reach the health endpoint."
        : error.message, "error");
    } finally {
      submit.disabled = false;
    }
  }

  const title = { overview: "Overview", send: "Send money", buy: "Buy crypto", activity: "Activity" }[view];
  const activeFilterLabel = activeFilter === "all" ? "" : "●";

  return (
    <>
      <div className="app-shell">
        <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
          <button className="brand" onClick={() => go("overview")} aria-label="Vukapay home">
            <span className="brand-mark" aria-hidden="true"><span /></span>
            <span className="brand-name">Vuka<span>Pay</span></span>
          </button>
          <div className="workspace-label">WORKSPACE</div>
          <nav className="side-nav" aria-label="Main navigation">
            {[
              ["overview", "Overview", "▦"],
              ["send", "Send money", "↗"],
              ["buy", "Buy crypto", "＄"],
              ["activity", "Activity", "⌁"],
            ].map(([name, label, icon]) => (
              <button key={name} className={`nav-link ${view === name ? "active" : ""}`} onClick={() => go(name)}>
                <b aria-hidden="true">{icon}</b><span>{label}</span>
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="network-card">
              <span className="network-dot" /><span><small>NETWORK</small><strong>Base · USDC</strong></span><span className="network-chevron">⌄</span>
            </div>
            <button className="nav-link settings-link" onClick={() => setSettingsOpen(true)}>
              <b>⚙</b><span>Connection settings</span>
            </button>
            <div className="sidebar-user">
              <span className="avatar">J</span>
              <span className="user-copy"><strong>My wallet</strong><small>Wallet connection unavailable</small></span>
              <span className="online-dot" />
            </div>
          </div>
        </aside>

        <main className="main-content">
          <header className="topbar">
            <button className="mobile-menu" onClick={() => setSidebarOpen((open) => !open)} aria-label="Toggle navigation">☰</button>
            <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{title}</strong></div>
            <div className="top-actions">
              <span className={`mode-badge ${mode === "api" ? "connected" : ""}`}><span /><b>{mode === "api" ? "API CONNECTED" : "DEMO MODE"}</b></span>
              <button className="icon-button" onClick={() => setLightTheme((light) => !light)} aria-label="Toggle color theme">◐</button>
              <button className="connect-button" onClick={() => setSettingsOpen(true)}><span className="wallet-icon">◈</span>{mode === "api" ? "API connected" : "Connect wallet"}</button>
            </div>
          </header>

          <div className="content-wrap">
            {view === "overview" && (
              <section className="view-panel active">
                <div className="welcome-row">
                  <div><p className="eyebrow">YOUR MONEY, MOVING SIMPLY</p><h1>Welcome to Vukapay<span className="wave">✦</span></h1><p className="welcome-sub">Move between crypto and mobile money, without the fuss.</p></div>
                  <div className="welcome-date"><span className="status-pulse" /> Your wallet at a glance</div>
                </div>
                <div className="market-row">
                  <div className="market-chip"><span className="coin-icon bitcoin">₿</span><b>BTC</b><strong>$67,365.00</strong><span className="change up">↗ 1.07%</span></div>
                  <div className="market-chip"><span className="coin-icon ethereum">◆</span><b>ETH</b><strong>$2,053.39</strong><span className="change up">↗ 2.37%</span></div>
                  <div className="market-chip"><span className="coin-icon usdc">＄</span><b>USDC</b><strong>$1.00</strong><span className="change neutral">— 0.00%</span></div>
                  <span className="market-disclaimer">Sample prices · illustrative</span>
                </div>
                <section className="balance-card">
                  <div className="balance-content">
                    <div className="card-overline">WALLET BALANCE <span className="info-dot">i</span></div>
                    <div className="balance-amount"><span>KES</span> <strong>7,957.75</strong></div>
                    <div className="balance-crypto"><strong>61.688000</strong> USDC <span className="balance-note">· illustrative</span></div>
                    <div className="token-label">Select token &amp; network</div>
                    <button className="token-select" onClick={() => showToast("USDC on Base", "Token selection is illustrative.")}><span className="coin-icon usdc">＄</span><strong>USDC</strong><span className="chain-dot" /><span>Base</span><span className="select-chevron">⌄</span></button>
                    <div className="balance-actions">
                      <button className="button button-primary" onClick={() => go("send")}><span>↗</span> Spend crypto</button>
                      <button className="button button-green" onClick={() => go("buy")}><span>↙</span> Deposit crypto</button>
                    </div>
                  </div>
                  <div className="balance-art" aria-hidden="true"><div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" /><div className="art-core"><span className="brand-mark"><span /></span></div><div className="art-tag tag-top"><span className="network-dot" /> BASE NETWORK</div><div className="art-tag tag-bottom">MOVE MONEY <span>↗</span></div></div>
                  <div className="balance-corner"><span className="network-dot" /> CONNECTED NETWORK: BASE</div>
                </section>
                <div className="section-title-row"><div><p className="eyebrow">YOUR RECENT ACTIVITY</p><h2>Transactions</h2></div><button className="text-button" onClick={() => go("activity")}>View all <span>→</span></button></div>
                <div className="transactions-card">
                  <div className="transaction-toolbar">
                    <label className="search-box"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} type="search" placeholder="Search reference, phone..." /></label>
                    <button className={`filter-button ${activeFilter !== "all" ? "is-filtered" : ""}`} onClick={() => setActiveFilter(activeFilter === "all" ? "onramp" : activeFilter === "onramp" ? "offramp" : "all")}><span>▽</span> Filter <span>{activeFilterLabel}</span></button>
                    <div className="transaction-count"><button className="refresh-button" onClick={refreshOrders}><span>↻</span> Refresh</button><span>Show</span><select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}><option value="5">5</option><option value="10">10</option><option value="20">20</option></select><strong>{filteredOverview.length}</strong><span>transactions</span></div>
                  </div>
                  <div className="transaction-head"><span>TRANSACTION</span><span>REFERENCE</span><span>AMOUNT</span><span>STATUS</span><span>DATE</span></div>
                  {filteredOverview.slice(0, pageSize).map((order) => <TransactionRow key={order.id} order={order} />)}
                  {filteredOverview.length === 0 && <div className="empty-state"><span className="empty-icon">↗</span><strong>No transactions yet</strong><p>Your payments will show up here once you get started.</p></div>}
                  {filteredOverview.length > filteredOverview.slice(0, pageSize).length && <div className="transaction-footer">Showing {pageSize} of {filteredOverview.length} orders</div>}
                </div>
                <footer className="footer-note"><span className="footer-mark">◈</span> Vukapay <span>·</span> Simple payments, made for everyday life.</footer>
              </section>
            )}

            {(view === "send" || view === "buy") && (
              <section className="view-panel active">
                <div className="flow-heading">
                  <button className="back-link" onClick={() => go("overview")}>← Back to overview</button>
                  <p className="eyebrow">{view === "send" ? "SPEND CRYPTO" : "BUY CRYPTO"}</p>
                  <h1>{view === "send" ? "Send money" : "Deposit with M-Pesa"}<span className="heading-dot">.</span></h1>
                  <p>{view === "send" ? "Cash out to M-Pesa. Simple, clear, and tracked from start to finish." : "Start an STK Push on your phone and follow the prompt to pay."}</p>
                </div>
                <div className="flow-layout">
                  <form className="payment-card" onSubmit={(event) => submitOrder(event, view === "send" ? "offramp" : "onramp")}>
                    <div className="card-title-row"><span className={`flow-icon ${view === "send" ? "purple" : "blue"}`}>{view === "send" ? "↗" : "↙"}</span><div><h2>{view === "send" ? "Send to M-Pesa" : "Buy crypto"}</h2><p>{view === "send" ? "Off-ramp · Crypto to mobile money" : "On-ramp · Mobile money to crypto"}</p></div><span className="flow-step">01 / 02</span></div>
                    <label className="field-label" htmlFor={`${view}-phone`}>{view === "send" ? "Recipient phone number" : "M-Pesa phone number"}</label>
                    <div className="phone-input"><span>🇰🇪 +254</span><input id={`${view}-phone`} name="phone_number" type="tel" inputMode="tel" placeholder="7XX XXX XXX" required /></div>
                    <div className="field-hint">{view === "send" ? "Kenyan mobile numbers only." : "An STK Push will be sent to this number."}</div>
                    <div className="amount-heading"><label className="field-label" htmlFor={`${view}-amount`}>{view === "send" ? "Recipient gets" : "You pay"}</label><span className="currency-badge">KES <span>⌄</span></span></div>
                    <div className="amount-input"><input id={`${view}-amount`} name="amount_kes" type="number" min="1" max="250000" step="1" placeholder="0.00" required /><span>KES</span></div>
                    <div className="field-hint">Enter a whole amount between 1 and 250,000 KES.</div>
                    {view === "send" ? (
                      <>
                        <label className="field-label" htmlFor="crypto-hash">Verified crypto transaction hash</label>
                        <input className="text-input" id="crypto-hash" name="crypto_tx_hash" type="text" placeholder="0x... (provided by your wallet)" required />
                        <div className="demo-warning"><span>ⓘ</span><p><strong>Deposit verification matters.</strong> The backend records this hash but does not verify it on-chain.</p></div>
                      </>
                    ) : (
                      <>
                        <label className="field-label">Receive as</label>
                        <button className="token-select full-select" type="button" onClick={() => showToast("USDC on Base", "Token selection is illustrative.")}><span className="coin-icon usdc">＄</span><strong>USDC</strong><span className="chain-dot" /><span>Base network</span><span className="select-chevron">⌄</span></button>
                      </>
                    )}
                    <div className="cost-summary"><div><span>{view === "send" ? "Network" : "Exchange rate"}</span><strong>{view === "send" ? "Base · USDC" : "Provided by your payment service"}</strong></div><div><span>{view === "send" ? "Estimated fee" : "Network"}</span><strong>{view === "send" ? "Not available in this MVP" : "Base · USDC"}</strong></div></div>
                    <button className="button button-primary button-wide" type="submit">{view === "send" ? "Continue to send" : "Request STK Push"} <span>→</span></button>
                    <p className="form-disclaimer">{view === "send" ? "Never share your wallet recovery phrase." : "Confirm the prompt on your phone, then wait for M-Pesa confirmation."}</p>
                  </form>
                  <aside className="flow-side-card">
                    <div className={`side-illustration ${view === "send" ? "send-illustration" : "deposit-illustration"}`}>
                      {view === "send" ? <div className="phone-mock"><div className="phone-notch" /><span className="mini-check">✓</span><strong>Payment sent</strong><span className="mock-amount">KES 2,500</span><span className="mock-line" /><span className="mock-line short" /><span className="mock-pill">M-PESA</span></div> : <><div className="deposit-coin">＄</div><div className="deposit-path"><span /><span /><span /></div><div className="deposit-wallet"><span>◈</span><strong>USDC</strong><small>BASE NETWORK</small></div><div className="success-bubble">✓</div></>}
                    </div>
                    <p className="eyebrow">HOW IT WORKS</p><h3>{view === "send" ? "Crypto in. KES out." : "From M-Pesa to crypto."}</h3>
                    <ol className="steps-list"><li><span>1</span><div><strong>{view === "send" ? "Enter your number" : "Enter your M-Pesa number"}</strong><p>{view === "send" ? "Choose the number to receive funds." : "Use a Kenyan number that can receive an STK request."}</p></div></li><li><span>2</span><div><strong>{view === "send" ? "Confirm your deposit" : "Approve on your phone"}</strong><p>{view === "send" ? "Submit the hash after verification." : "Check amount and recipient before PIN."}</p></div></li><li><span>3</span><div><strong>Track your order</strong><p>See payment status in Activity.</p></div></li></ol>
                  </aside>
                </div>
              </section>
            )}

            {view === "activity" && (
              <section className="view-panel active">
                <div className="activity-heading"><div><p className="eyebrow">PAYMENTS AT A GLANCE</p><h1>Activity<span className="heading-dot">.</span></h1><p>Keep track of your on-ramp and off-ramp orders.</p></div><button className="button button-primary" onClick={() => go("buy")}>＋ New payment</button></div>
                <div className="activity-summary">
                  <div><span className="summary-icon purple">↗</span><div><small>TOTAL ORDERS</small><strong>{orders.length}</strong></div></div>
                  <div><span className="summary-icon green">✓</span><div><small>COMPLETED</small><strong>{orders.filter((order) => order.status === "completed").length}</strong></div></div>
                  <div><span className="summary-icon amber">◷</span><div><small>IN PROGRESS</small><strong>{orders.filter((order) => ["pending", "processing"].includes(order.status)).length}</strong></div></div>
                </div>
                <div className="activity-filter-row"><div><h2>All transactions</h2><p>Recent orders associated with this browser.</p></div><div className="filter-tabs">{[["all", "All"], ["onramp", "On-ramp"], ["offramp", "Off-ramp"]].map(([value, label]) => <button key={value} className={`filter-tab ${activityFilter === value ? "active" : ""}`} onClick={() => setActivityFilter(value)}>{label}</button>)}</div></div>
                <TransactionsCard orders={activityOrders} emptyType="activity" />
              </section>
            )}
          </div>
        </main>
      </div>

      <div className="toast-region" aria-live="polite">
        {toasts.map((toast) => <div key={toast.id} className={`toast ${toast.type === "error" ? "error" : ""}`}><span>{toast.type === "error" ? "!" : "✦"}</span><p><strong>{toast.title}</strong>{toast.message}</p></div>)}
      </div>

      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)}>
        <button className="modal-close" type="button" onClick={() => setSettingsOpen(false)}>×</button>
        <div className="modal-icon">⚙</div><p className="eyebrow">CONNECT YOUR BACKEND</p><h2>Connection settings</h2><p className="modal-copy">Connect this frontend to your Django API. The API key stays in memory only.</p>
        <form onSubmit={connectApi}>
          <label className="field-label" htmlFor="api-url">API base URL</label><input className="text-input" id="api-url" name="api_url" type="url" defaultValue={apiBaseUrl} placeholder="http://127.0.0.1:8000/api/v1" />
          <label className="field-label" htmlFor="api-key">API key <span className="optional-note">not saved</span></label><input className="text-input" id="api-key" name="api_key" type="password" autoComplete="off" placeholder="Your X-API-Key" />
          <div className="security-note"><span>🔒</span><p>Only enter your development key on a trusted device.</p></div>
          <div className="modal-actions"><button className="button button-quiet" type="button" onClick={() => { setApiKey(""); setMode("demo"); setSettingsOpen(false); showToast("Demo mode enabled", "Orders made in demo mode do not move money."); }}>Use demo mode</button><button className="button button-primary" type="submit">Connect API</button></div>
        </form>
      </Modal>

      <Modal open={Boolean(result)} onClose={() => setResult(null)} className="result-modal">
        {result && <>
          <button className="modal-close" type="button" onClick={() => setResult(null)}>×</button>
          <div className="result-mark">{result.status === "failed" ? "!" : result.status === "completed" ? "✓" : "↗"}</div>
          <p className="eyebrow">{result.demo ? "DEMO ORDER" : "PAYMENT REQUEST"}</p><h2>{result.demo ? "Demo order created" : result.status === "failed" ? "Request could not start" : "Request submitted"}</h2>
          <p className="result-description">{result.demo ? "This was a demonstration only. No payment or crypto payout occurred." : "Your payment request was submitted. Check Activity for status updates."}</p>
          <div className="result-details">
            {[["Type", result.flow === "offramp" ? "Off-ramp · B2C payout" : "On-ramp · STK Push"], ["Amount", `KES ${formatAmount(result.amount_kes)}`], ["Phone", `+${result.phone_number || ""}`], ["Reference", result.reference || result.id], ["Status", statusLabels[result.status] || "Pending"]].map(([label, value]) => <div className="result-detail-row" key={label}><span>{label}</span><strong>{value}</strong></div>)}
          </div>
          <button className="button button-primary button-wide" type="button" onClick={() => setResult(null)}>Done</button>
        </>}
      </Modal>
    </>
  );
}
