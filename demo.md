# PokusAI — Proactive Assistant

## What It Does

PokusAI learns from your **real** Uber ride history and Swiggy order history, then proactively suggests rides and food orders before you ask — at the right time, with live pricing and ETAs.

---

## Setup

```bash
npm install
npx playwright install chromium
npm run dev
```

## Connect Your Accounts

### Uber (Rides)
```bash
# 1. Open login browser
curl -X POST http://localhost:3000/api/uber/auth

# 2. Log in with your Uber credentials in the Chrome window that opens

# 3. Import your ride history
curl -X POST http://localhost:3000/api/uber/import-trips

# 4. Check status
curl http://localhost:3000/api/uber/status
```

### Swiggy (Food)
```bash
# 1. Open login browser
curl -X POST http://localhost:3000/api/swiggy/auth

# 2. Log in with phone + OTP in the Chrome window that opens

# 3. Import your order history
curl -X POST http://localhost:3000/api/swiggy/import-orders

# 4. Check status
curl http://localhost:3000/api/swiggy/status
```

---

## How It Works

### 1. Behavior Learning
- Imports real ride/order history via Playwright browser automation
- NumPy-based pattern engine scores behavior with recency-weighted analysis (half-life ~14 days)
- Learns: frequent destinations, ordering times, preferred platforms, cuisine preferences

### 2. Proactive Triggers (30-second loop)
- **Ride triggers**: time-of-day patterns, calendar schedules, traffic deviations
- **Food triggers**: meal window detection, delivery delay alerts
- Confidence thresholds: rides ≥ 0.55, food ≥ 0.65
- Anti-annoyance: cooldowns (4h after confirm, 30min after dismiss), one active suggestion per type

### 3. Live Data Integration
- **Uber**: real surge pricing, ETAs scraped from Uber's web app
- **Swiggy**: real delivery ETAs, menu prices, restaurant availability
- 3-5 minute caching, graceful fallback to mock data if scraping fails

### 4. AI Reasoning
- Claude Haiku generates natural-language explanations for each suggestion
- Example: "You usually order biryani on Friday evenings — delivery is 15 min slower than usual, ordering now keeps you on schedule"

---

## Architecture

| Layer | Technology |
|-------|-----------|
| Frontend | React, Framer Motion, Tailwind CSS |
| Backend | Next.js 14, Node.js 22+, SQLite (node:sqlite) |
| AI/ML | Python FastAPI, NumPy, Claude Haiku |
| Automation | Playwright (Chrome channel) |
| Real-time | Server-Sent Events (SSE) |

---

## API Endpoints

### Platform Integration
| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/uber/auth` | GET/POST | Check status / launch login |
| `/api/uber/import-trips` | POST | Import ride history |
| `/api/uber/status` | GET | Integration overview |
| `/api/swiggy/auth` | GET/POST | Check status / launch login |
| `/api/swiggy/import-orders` | POST | Import order history |
| `/api/swiggy/status` | GET | Integration overview |

### App
| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/suggestions/stream` | GET | SSE stream for live suggestions |
| `/api/confirm` | POST | Confirm a suggestion |
| `/api/dismiss` | POST | Dismiss a suggestion |
| `/api/edit` | POST | Edit suggestion payload |
| `/api/history/rides` | GET | View ride history |
| `/api/history/food` | GET | View food order history |

---

## Data Flow

```
User connects Uber/Swiggy
  → Playwright scrapes real history
  → Stored in SQLite (tagged data_source: "scraped")
  → Pattern engine learns from real behavior
  → Every 30s: evaluate triggers
  → If confidence > threshold:
      → Fetch live pricing/ETA (Playwright scrape + cache)
      → Generate AI reasoning (Claude Haiku)
      → Stream suggestion via SSE
      → User confirms/edits/dismisses
      → Feedback stored → improves future suggestions
```
