# VukaPay Mini-App frontend

A standalone, backend-connected React frontend for the Django Vukapay mini-app. It uses Vite for development and builds, and preserves the Vukapay look across desktop and mobile screens.

## Frontend summary

- **React + Vite:** component-based UI, reactive state, and a production build pipeline.
- **Main views:** wallet overview, send/off-ramp, buy/on-ramp, and transaction activity.
- **Demo mode:** creates and stores sample orders locally without contacting the payment backend.
- **API mode:** connects to a Django API for order creation, health checks, and status refreshes.
- **User experience:** responsive sidebar/navigation, search and filtering, light/dark theme, modals, and status toasts.

## What is included

- Overview with sample wallet balance, token/network selector, and activity.
- On-ramp form that requests an STK Push from the Django backend.
- Off-ramp form that requests an M-Pesa B2C payout and requires a crypto transaction hash.
- Activity list, per-order status refresh, light/dark theme, and mobile navigation.
- Demo mode that never calls the payment backend or sends money.

Wallet balances, market prices, and token/network selectors are illustrative only. This mini-app does not connect a blockchain wallet, verify crypto deposits, calculate token exchange rates, or settle smart contracts.

## Run the frontend

Install dependencies and start the Vite development server:

```bash
npm install
npm run dev
```

Open the URL shown by Vite, typically <http://localhost:5173>. It starts in **Demo mode**. Demo orders are clearly marked, remain local to this browser, and do not call Safaricom or the Django backend.

Create a production build with:

```bash
npm run build
```

## Connect to Django

1. Follow `django_VUKAPAY/README.md` to install dependencies and configure the backend.
2. Set `VUKAPAY_FRONTEND_ORIGIN=http://127.0.0.1:4173` in the Django `.env` so the backend allows this exact browser origin.
3. Keep the backend in `MPESA_MODE=mock` while developing, run migrations, and start Django at `http://127.0.0.1:8000`.
4. In the frontend, select **Connect wallet** → **Connection settings**, enter `http://127.0.0.1:8000/api/v1` and the development API key, then select **Connect API**.
5. To leave API mode, open Connection settings and select **Use demo mode**.

The API base URL is stored in this browser's local storage; the API key is held in page memory only and is cleared on reload. Refreshing the page returns the UI to Demo mode, so reconnect with the key when needed.

### Important key and payment safety

The Django API's `X-API-Key` is a backend credential. Do not put a shared production API key in frontend code, deploy it to a public browser, or enter it on an untrusted device. The connection UI is intended for local development with a private test key. A production frontend should call a trusted server-side proxy/BFF that authenticates users and keeps provider/API secrets on the server.

The off-ramp screen only records the submitted transaction hash; the Django MVP does not verify it on-chain. Keep off-ramp disabled unless a trusted upstream service verifies deposit ownership, amount, token, network, and finality before allowing a payout.

## Frontend behavior

The frontend stores orders created in this browser so it can render Activity. It does not expose a backend endpoint for listing all orders; the **Refresh** button fetches the latest status of orders this browser created while connected to the API. Backend callback notifications determine final order status.

For cross-origin requests, the Django backend must allow the exact origin in `VUKAPAY_FRONTEND_ORIGIN`. Use HTTPS for deployed frontend and backend origins. For local development, use the same host spelling as configured (for example `127.0.0.1` rather than `localhost`).
