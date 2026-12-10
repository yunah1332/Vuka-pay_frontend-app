(() => {
  "use strict";

  const ORDERS_STORAGE = "elementpay-mini-orders-v1";
  const API_URL_STORAGE = "elementpay-mini-api-url";
  const THEME_STORAGE = "elementpay-mini-theme";
  const MAX_ORDERS = 100;
  const MAX_AMOUNT_KES = 250000;
  let orderLoadWarning = "";

  const state = {
    apiKey: "",
    apiBaseUrl: localStorage.getItem(API_URL_STORAGE)
      || window.ELEMENTPAY_CONFIG?.apiBaseUrl
      || "http://127.0.0.1:8000/api/v1",
    mode: "demo",
    activeFilter: "all",
    transactionsOnly: "all",
    pageSize: 10,
    search: "",
    orders: loadOrders(),
  };

  const byId = (id) => document.getElementById(id);
  const statusLabels = {
    pending: "Pending",
    processing: "Processing",
    completed: "Completed",
    failed: "Failed",
  };

  function loadOrders() {
    try {
      const saved = JSON.parse(localStorage.getItem(ORDERS_STORAGE) || "[]");
      if (!Array.isArray(saved)) {
        orderLoadWarning = "Saved activity had an unexpected format, so this page starts with an empty list.";
        return [];
      }
      return saved.filter((order) => order && typeof order.id === "string").slice(0, MAX_ORDERS);
    } catch (error) {
      console.error("Could not load locally saved ElementPay orders.", error);
      orderLoadWarning = "Saved activity could not be read, so this page starts with an empty list.";
      return [];
    }
  }

  function persistOrders() {
    try {
      localStorage.setItem(ORDERS_STORAGE, JSON.stringify(state.orders.slice(0, MAX_ORDERS)));
    } catch {
      showToast("Storage unavailable", "Orders are kept in this tab only.", "error");
    }
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character]);
  }

  function normalizePhone(value) {
    let digits = String(value || "").replace(/[\s()+-]/g, "");
    if (/^0[17]\d{8}$/.test(digits)) digits = `254${digits.slice(1)}`;
    else if (/^[17]\d{8}$/.test(digits)) digits = `254${digits}`;
    return /^254[17]\d{8}$/.test(digits) ? digits : null;
  }

  function setMode(mode) {
    state.mode = mode;
    byId("mode-label").textContent = mode === "api" ? "API CONNECTED" : "DEMO MODE";
    document.querySelector(".mode-badge").classList.toggle("connected", mode === "api");
    byId("connect-button").innerHTML = mode === "api"
      ? '<span class="wallet-icon">◈</span> API connected'
      : '<span class="wallet-icon">◈</span> Connect wallet';
  }

  function setView(viewName) {
    const validViews = ["overview", "send", "buy", "activity"];
    const view = validViews.includes(viewName) ? viewName : "overview";
    document.querySelectorAll(".view-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `view-${view}`);
    });
    document.querySelectorAll(".nav-link[data-view]").forEach((button) => {
      button.classList.toggle("active", button.dataset.view === view);
    });
    const titles = { overview: "Overview", send: "Send money", buy: "Buy crypto", activity: "Activity" };
    byId("page-title").textContent = titles[view];
    byId("sidebar").classList.remove("open");
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (window.location.hash !== `#${view}`) history.replaceState(null, "", `#${view}`);
  }

  function showToast(title, message, type = "info") {
    const toast = document.createElement("div");
    toast.className = `toast${type === "error" ? " error" : ""}`;
    toast.innerHTML = `<span aria-hidden="true">${type === "error" ? "!" : "✦"}</span><p><strong>${escapeHtml(title)}</strong>${escapeHtml(message)}</p>`;
    byId("toast-region").append(toast);
    window.setTimeout(() => toast.remove(), 4800);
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

  function getTxName(order) {
    return order.flow === "offramp" ? "Send to M-Pesa" : "Buy crypto";
  }

  function getTxSubtitle(order) {
    const mode = order.demo ? "Demo · " : "";
    return `${mode}${order.flow === "offramp" ? "Off-ramp" : "On-ramp"} · +${escapeHtml(order.phone_number || "")}`;
  }

  function orderMarkup(order) {
    const status = statusLabels[order.status] ? order.status : "pending";
    const reference = order.reference || order.id;
    return `<div class="transaction-row">
      <div class="transaction-name"><span class="tx-symbol ${order.flow === "offramp" ? "offramp" : ""}">${order.flow === "offramp" ? "↗" : "↙"}</span><span class="tx-copy"><strong>${escapeHtml(getTxName(order))}</strong><small>${getTxSubtitle(order)}</small></span></div>
      <span class="tx-reference" title="${escapeHtml(reference)}">${escapeHtml(reference)}</span>
      <span class="tx-amount">KES ${formatAmount(order.amount_kes)}</span>
      <span class="status-pill status-${status}">${statusLabels[status]}</span>
      <span class="tx-date">${escapeHtml(formatDate(order.created_at))}</span>
    </div>`;
  }

  function filteredOrders(filter = "all") {
    let orders = state.orders;
    if (filter !== "all") orders = orders.filter((order) => order.flow === filter);
    if (state.search) {
      const search = state.search.toLowerCase();
      orders = orders.filter((order) => [
        order.reference,
        order.phone_number,
        order.flow,
        order.status,
      ].some((value) => String(value || "").toLowerCase().includes(search)));
    }
    return orders;
  }

  function renderTransactions() {
    const overviewOrders = filteredOrders(state.activeFilter).slice(0, state.pageSize);
    byId("transaction-list").innerHTML = overviewOrders.map(orderMarkup).join("");
    byId("empty-transactions").hidden = overviewOrders.length > 0;
    byId("tx-count").textContent = String(filteredOrders(state.activeFilter).length);
    const footer = byId("transaction-footer");
    if (filteredOrders(state.activeFilter).length > overviewOrders.length) {
      footer.hidden = false;
      footer.textContent = `Showing ${overviewOrders.length} of ${filteredOrders(state.activeFilter).length} orders`;
    } else {
      footer.hidden = true;
    }

    const activityOrders = filteredOrders(state.transactionsOnly);
    byId("activity-list").innerHTML = activityOrders.map(orderMarkup).join("");
    byId("activity-empty").hidden = activityOrders.length > 0;

    byId("activity-total").textContent = String(state.orders.length);
    byId("activity-completed").textContent = String(
      state.orders.filter((order) => order.status === "completed").length,
    );
    byId("activity-pending").textContent = String(
      state.orders.filter((order) => ["pending", "processing"].includes(order.status)).length,
    );
  }

  function showDialog(dialog) {
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  function closeDialog(dialog) {
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  function showOrderResult(order, providerResponse = null) {
    const isDemo = Boolean(order.demo);
    const completed = order.status === "completed";
    const failed = order.status === "failed";
    byId("result-mark").textContent = failed ? "!" : completed ? "✓" : "↗";
    byId("result-flow-label").textContent = isDemo ? "DEMO ORDER" : "PAYMENT REQUEST";
    byId("result-title").textContent = isDemo
      ? "Demo order created"
      : failed
        ? "Request could not start"
        : "Request submitted";
    byId("result-description").textContent = isDemo
      ? "This was a demonstration only. No STK Push was sent and no M-Pesa payment or crypto payout occurred."
      : failed
        ? order.failure_reason || "The payment provider rejected this request."
        : order.flow === "onramp"
          ? "Check your phone for the STK prompt. Approve it in M-Pesa, then refresh Activity to see the callback status."
          : "Your payout request was accepted for processing. This is not confirmation that funds have arrived.";
    const details = [
      ["Type", order.flow === "offramp" ? "Off-ramp · B2C payout" : "On-ramp · STK Push"],
      ["Amount", `KES ${formatAmount(order.amount_kes)}`],
      ["Phone", `+${order.phone_number || ""}`],
      ["Reference", order.reference || order.id],
      ["Status", statusLabels[order.status] || "Pending"],
    ];
    if (order.checkout_request_id) details.push(["Checkout ID", order.checkout_request_id]);
    if (order.provider_transaction_id) details.push(["Receipt", order.provider_transaction_id]);
    if (providerResponse?.ResponseDescription && isDemo) {
      details.push(["Note", providerResponse.ResponseDescription]);
    }
    byId("result-details").innerHTML = details.map(([label, value]) => (
      `<div class="result-detail-row"><span>${escapeHtml(label)}</span><strong title="${escapeHtml(value)}">${escapeHtml(value)}</strong></div>`
    )).join("");
    showDialog(byId("result-modal"));
  }

  function createDemoOrder(flow, amount, phone) {
    const now = new Date().toISOString();
    const suffix = Math.random().toString(36).slice(2, 10).toUpperCase();
    const order = {
      id: `demo-${Date.now()}-${suffix}`,
      reference: `EP-DEMO-${suffix}`,
      flow,
      amount_kes: amount,
      phone_number: phone,
      status: "pending",
      created_at: now,
      demo: true,
    };
    state.orders.unshift(order);
    state.orders = state.orders.slice(0, MAX_ORDERS);
    persistOrders();
    renderTransactions();
    return order;
  }

  async function submitOrder(form, flow) {
    const submit = form.querySelector('button[type="submit"]');
    const phone = normalizePhone(form.elements.phone_number.value);
    const amount = Number(form.elements.amount_kes.value);
    const cryptoHash = flow === "offramp" ? form.elements.crypto_tx_hash.value.trim() : "";

    if (!phone) {
      showToast("Check the phone number", "Enter a valid Kenyan mobile number, such as 0712345678.", "error");
      form.elements.phone_number.focus();
      return;
    }
    if (!Number.isInteger(amount) || amount < 1 || amount > MAX_AMOUNT_KES) {
      showToast("Check the amount", "Use a whole KES amount between 1 and 250,000.", "error");
      form.elements.amount_kes.focus();
      return;
    }
    if (flow === "offramp" && !cryptoHash) {
      showToast("Transaction hash required", "Use the hash for your verified crypto deposit.", "error");
      form.elements.crypto_tx_hash.focus();
      return;
    }

    submit.disabled = true;
    const originalContent = submit.innerHTML;
    submit.textContent = state.mode === "api" ? "Contacting backend…" : "Preparing demo…";
    try {
      if (state.mode === "demo") {
        const order = createDemoOrder(flow, amount, phone);
        showOrderResult(order);
        form.reset();
        return;
      }

      const payload = { amount_kes: amount, phone_number: phone };
      if (flow === "offramp") payload.crypto_tx_hash = cryptoHash;
      const response = await fetch(`${state.apiBaseUrl}/${flow}/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": state.apiKey,
        },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const errorMessage = result.detail || result.error || `Backend returned HTTP ${response.status}.`;
        throw new Error(errorMessage);
      }
      if (!result.order) throw new Error("The backend response did not include an order.");

      const order = { ...result.order, demo: false };
      const index = state.orders.findIndex((saved) => saved.id === order.id);
      if (index >= 0) state.orders[index] = order;
      else state.orders.unshift(order);
      state.orders = state.orders.slice(0, MAX_ORDERS);
      persistOrders();
      renderTransactions();
      showOrderResult(order, result.provider_response);
      form.reset();
    } catch (error) {
      const message = error instanceof TypeError
        ? "Could not reach the API. Check the URL, that Django is running, and its CORS/reverse-proxy setup."
        : error.message;
      showToast("Payment request failed", message, "error");
    } finally {
      submit.disabled = false;
      submit.innerHTML = originalContent;
    }
  }

  async function refreshOrders() {
    if (state.mode !== "api") {
      showToast("Demo mode", "Demo orders are examples only and do not receive provider callbacks.");
      return;
    }
    const apiOrders = state.orders.filter((order) => !order.demo && order.id);
    if (!apiOrders.length) {
      showToast("Nothing to refresh", "Create an API order first; this browser only tracks orders submitted here.");
      return;
    }
    const button = byId("refresh-orders");
    button.disabled = true;
    button.querySelector("span").textContent = "…";
    let updated = 0;
    try {
      for (const order of apiOrders) {
        const response = await fetch(`${state.apiBaseUrl}/orders/${encodeURIComponent(order.id)}/`, {
          headers: { "X-API-Key": state.apiKey },
        });
        if (!response.ok) continue;
        const data = await response.json();
        if (data.order) {
          Object.assign(order, data.order);
          updated += 1;
        }
      }
      persistOrders();
      renderTransactions();
      showToast("Activity refreshed", `${updated} order${updated === 1 ? "" : "s"} checked with the backend.`);
    } catch {
      showToast("Refresh failed", "The API could not be reached. Check the connection settings.", "error");
    } finally {
      button.disabled = false;
      button.querySelector("span").textContent = "↻";
    }
  }

  async function connectApi(event) {
    event.preventDefault();
    const urlField = byId("api-url");
    const keyField = byId("api-key");
    let baseUrl;
    try {
      const parsed = new URL(urlField.value.trim());
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("invalid protocol");
      baseUrl = parsed.toString().replace(/\/+$/, "");
    } catch {
      showToast("Check the API URL", "Enter a complete URL such as http://127.0.0.1:8000/api/v1.", "error");
      return;
    }
    const key = keyField.value.trim();
    if (!key) {
      showToast("API key required", "Enter the API key configured in the Django backend.", "error");
      keyField.focus();
      return;
    }
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    submit.disabled = true;
    submit.textContent = "Checking API…";
    try {
      const response = await fetch(`${baseUrl}/health/`);
      if (!response.ok) throw new Error(`Health check returned HTTP ${response.status}.`);
      state.apiBaseUrl = baseUrl;
      state.apiKey = key;
      localStorage.setItem(API_URL_STORAGE, baseUrl);
      setMode("api");
      keyField.value = "";
      closeDialog(byId("settings-modal"));
      showToast("API connected", "New orders will be sent to your Django backend.");
    } catch (error) {
      const message = error instanceof TypeError
        ? "Could not reach the health endpoint. Check the API URL and backend CORS/reverse-proxy setup."
        : error.message;
      showToast("Connection failed", message, "error");
    } finally {
      submit.disabled = false;
      submit.textContent = "Connect API";
    }
  }

  function init() {
    setMode("demo");
    byId("api-url").value = state.apiBaseUrl;
    renderTransactions();
    if (orderLoadWarning) showToast("Saved activity unavailable", orderLoadWarning, "error");
    const initialView = window.location.hash.slice(1);
    setView(initialView);

    document.querySelectorAll("[data-view]").forEach((button) => {
      button.addEventListener("click", () => setView(button.dataset.view));
    });
    document.querySelectorAll("[data-go]").forEach((button) => {
      button.addEventListener("click", () => setView(button.dataset.go));
    });
    byId("mobile-menu").addEventListener("click", () => byId("sidebar").classList.toggle("open"));
    byId("connect-button").addEventListener("click", () => {
      if (state.mode === "api") {
        byId("api-url").value = state.apiBaseUrl;
        byId("api-key").value = "";
      }
      showDialog(byId("settings-modal"));
    });
    byId("open-settings").addEventListener("click", () => showDialog(byId("settings-modal")));
    byId("settings-form").addEventListener("submit", connectApi);
    byId("use-demo").addEventListener("click", () => {
      state.apiKey = "";
      setMode("demo");
      closeDialog(byId("settings-modal"));
      showToast("Demo mode enabled", "Orders made in demo mode do not move money.");
    });
    byId("onramp-form").addEventListener("submit", (event) => {
      event.preventDefault();
      submitOrder(event.currentTarget, "onramp");
    });
    byId("offramp-form").addEventListener("submit", (event) => {
      event.preventDefault();
      submitOrder(event.currentTarget, "offramp");
    });
    byId("result-done").addEventListener("click", () => closeDialog(byId("result-modal")));
    byId("refresh-orders").addEventListener("click", refreshOrders);
    byId("transaction-search").addEventListener("input", (event) => {
      state.search = event.target.value.trim();
      renderTransactions();
    });
    byId("page-size").addEventListener("change", (event) => {
      state.pageSize = Number(event.target.value) || 10;
      renderTransactions();
    });
    byId("filter-button").addEventListener("click", () => {
      state.activeFilter = state.activeFilter === "all" ? "onramp" : state.activeFilter === "onramp" ? "offramp" : "all";
      byId("filter-button").classList.toggle("is-filtered", state.activeFilter !== "all");
      byId("filter-state").textContent = state.activeFilter === "all" ? "" : state.activeFilter === "onramp" ? "●" : "●";
      renderTransactions();
      showToast("Transaction filter", state.activeFilter === "all" ? "Showing all flows." : `Showing ${state.activeFilter} orders.`);
    });
    document.querySelectorAll(".filter-tab").forEach((button) => {
      button.addEventListener("click", () => {
        state.transactionsOnly = button.dataset.filter;
        document.querySelectorAll(".filter-tab").forEach((tab) => tab.classList.toggle("active", tab === button));
        renderTransactions();
      });
    });
    byId("theme-toggle").addEventListener("click", () => {
      document.body.classList.toggle("light-theme");
      localStorage.setItem(THEME_STORAGE, document.body.classList.contains("light-theme") ? "light" : "dark");
    });
    byId("connect-button").addEventListener("contextmenu", (event) => event.preventDefault());
    byId("token-select").addEventListener("click", () => showToast("USDC on Base", "Token selection is illustrative in this mini-app."));
    byId("buy-token").addEventListener("click", () => showToast("USDC on Base", "Token selection is illustrative in this mini-app."));
    byId("wallet-short").textContent = "Wallet connection unavailable";

    if (localStorage.getItem(THEME_STORAGE) === "light") document.body.classList.add("light-theme");
    window.addEventListener("hashchange", () => setView(window.location.hash.slice(1)));
    document.querySelectorAll("dialog").forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) closeDialog(dialog);
      });
    });
  }

  init();
})();
