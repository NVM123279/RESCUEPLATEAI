# RescuePlate AI — Deployment & Setup Guide

RescuePlate AI uses a split deployment architecture:
- **Frontend:** Vite + React SPA deployed on **Vercel** (`src/`, `index.html`, [vercel.json](vercel.json))
- **Backend:** Express + TypeScript API & Gemini AI agents deployed on **Railway** ([server.ts](server.ts), [railway.json](railway.json))

---

## 1. Prerequisites

- **Node.js** `22+` and **npm** `10+`
- A **Google Gemini API Key** (`GEMINI_API_KEY`)
- A **Railway** account (for the Express backend)
- A **Vercel** account (for the Vite frontend)

---

## 2. Local Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file from [.env.example](.env.example):
   ```bash
   cp .env.example .env
   ```

3. Fill in your local `.env` values:
   ```env
   GEMINI_API_KEY="your-gemini-api-key"
   AUTH_SECRET="any-local-dev-secret"
   ADMIN_ACCESS_CODE="your-admin-access-code"
   ```
   *(Leave `VITE_API_BASE_URL` empty locally so the frontend calls the same-origin Express + Vite dev server on port `3000`.)*

4. Start the full-stack dev server:
   ```bash
   npm run dev
   ```
   The app and API will be available at `http://localhost:3000`.

---

## 3. Backend Deployment (Railway)

Deploy the **root directory** (`/`) of this repository to Railway. [railway.json](railway.json) is already configured to run `npm start` (`tsx server.ts`) and check `/health`.

### Required Railway Environment Variables

| Variable | Example / Value | Purpose |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Disables Vite dev middleware and runs Express in production mode |
| `FRONTEND_ORIGIN` | `https://your-app.vercel.app` | Comma-separated list of allowed Vercel origins for CORS (no trailing slash) |
| `GEMINI_API_KEY` | `AIza...` | Required for Gemini AI food classification, matching, verification, and forecasting |
| `AUTH_SECRET` | *(32+ char random string)* | Signs JWT session tokens; keeps user sessions valid across restarts |
| `ADMIN_ACCESS_CODE` | *(your chosen code)* | Required for Admin portal login (`/api/auth/admin-login`) |

### Optional Railway Environment Variables & Storage

| Variable | Example / Value | Purpose |
| :--- | :--- | :--- |
| `DATA_DIR` | `/data` | Directory where `rescueplate.json` is stored (defaults to `./data`) |
| `PORT` | *(auto-injected by Railway)* | Express automatically binds to `process.env.PORT` (fallback `3000`) |

> **Important for Data Persistence:** By default, [server/store.ts](server/store.ts) stores data in a JSON file (`rescueplate.json`). Railway containers have ephemeral filesystems, so **mount a Railway Volume** (e.g., at `/data`) and set `DATA_DIR=/data` to preserve users, donations, and missions across redeploys.

### Verify Backend Health
Once deployed, open:
```text
https://<your-railway-domain>.up.railway.app/health
```
You should receive JSON with `"status": "ok"` and `"geminiConfigured": true`.

---

## 4. Frontend Deployment (Vercel)

Deploy the **root directory** (`/`) of this repository to Vercel. [vercel.json](vercel.json) is configured for Vite (`npm run build` → `dist/`).

### Required Vercel Environment Variables

| Variable | Example / Value | Purpose |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `https://<your-railway-domain>.up.railway.app` | Points all `/api/*` requests from the frontend to your Railway backend (no trailing slash) |

### Optional Frontend Environment Variables

| Variable | Purpose |
| :--- | :--- |
| `VITE_GOOGLE_MAPS_API_KEY` | Google Maps API key (if using map features) |
| `VITE_SUPABASE_URL` | Supabase project URL (if enabled) |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon key (if enabled) |

> **Important:** Vite injects `VITE_*` variables at **build time**. After adding or changing `VITE_API_BASE_URL` in Vercel (**Settings → Environment Variables**), you must trigger a **Redeploy** for the change to take effect.

---

## 5. Post-Deployment Verification & Troubleshooting

- **`405 Method Not Allowed` on Vercel:**
  `VITE_API_BASE_URL` is missing or empty in Vercel, or you didn't redeploy after setting it. Without `VITE_API_BASE_URL`, `POST`/`PATCH` requests hit Vercel's static host instead of Railway.
- **CORS Errors in Browser Console:**
  Ensure `FRONTEND_ORIGIN` on Railway exactly matches your Vercel URL (e.g. `https://your-app.vercel.app`, no trailing slash). If you use Vercel preview URLs, include them comma-separated in `FRONTEND_ORIGIN`.
- **Users Logged Out After Railway Restart:**
  Set a fixed `AUTH_SECRET` in Railway environment variables; otherwise [server/auth.ts](server/auth.ts) generates a temporary secret on each boot.
- **AI Endpoints Return `503`:**
  Verify `GEMINI_API_KEY` is set in Railway and check `/health` to confirm `"geminiConfigured": true`.
