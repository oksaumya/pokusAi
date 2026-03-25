# PokusAI — Proactive Assistant

A proactive suggestion engine that learns from behavioral history and surfaces ride and food recommendations before you ask. Two modules share a common intelligence layer: a **Ride Assistant** (Uber / Ola / Rapido) and a **Food Assistant** (Swiggy / Zomato).

---

## Tech Stack

| Layer | Technology | Why |
|---|---|---|
| **AI / ML** | Python · FastAPI · NumPy · Anthropic SDK | Pattern scoring + LLM reasoning |
| **Real-time backend** | Node.js · Next.js 14 · SSE · node:sqlite | Trigger loop, SSE stream, persistence |
| **Frontend** | TypeScript · React · Framer Motion · Tailwind | Animated suggestion cards |
| **Voice AI** | Web Speech API (`lang=en-IN`) | Voice-triggered scenarios |
| **LLM** | Claude Haiku (`claude-haiku-4-5-20251001`) | Natural language reasoning generation |
| **Traffic** | OpenRouteService API + deterministic mock | Live traffic with graceful fallback |

---

## Setup

### Prerequisites

- **Node.js ≥ 22** — required for the built-in `node:sqlite` module
- **Python ≥ 3.11**
- npm

### 1. Install dependencies

```bash
# Node
npm install

# Python
cd python && pip install -r requirements.txt && cd ..
```

### 2. Configure environment

Create `.env.local` in the project root:

```env
# Required for live traffic data (free, 2000 req/day)
OPENROUTESERVICE_API_KEY=your_key_here

# Required for LLM-generated reasoning in suggestion cards
# Get yours at https://console.anthropic.com
ANTHROPIC_API_KEY=your_key_here

DEMO_MODE=true
```

Both keys are optional — the system falls back gracefully if either is missing.

### 3. Run

Open two terminals:

```bash
# Terminal 1 — Python ML service (port 8000)
cd python && uvicorn main:app --port 8000 --reload

# Terminal 2 — Next.js app (port 3000)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The database seeds automatically on first startup — no manual steps needed.

---

## Demo Scenarios

Click a scenario in the left sidebar, or **say it aloud** using the voice trigger:

| Scenario | Simulated time | What fires | Voice trigger words |
|---|---|---|---|
| **Morning commute** | Mon 9:05 AM | Ride to Office · weekday pattern · traffic delay | "morning", "commute", "office" |
| **Saturday gym** | Sat 10:40 AM | Ride to Gym · calendar schedule signal | "gym", "saturday", "workout" |
| **Friday biryani** | Fri 8:15 PM | Order from Paradise Biryani House · delivery delay | "biryani", "friday", "dinner" |
| **Live mode** | Current time | Real-time — fires only if a pattern matches right now | "live", "now", "reset" |

<p align="center">
  <img src="public/img/pokus.png" alt="PokusAI dashboard — proactive suggestion cards" width="900">
</p>
The card appears within ~1 second of clicking (the Python service is called for pattern scoring and LLM reasoning before the SSE broadcast).

---

## Architecture

```
Browser ──────── Voice (Web Speech API)
   │                        │
   │              DemoScenarioSwitcher
   │                        │ POST /api/debug/scenario
   │                        ▼
   │             Next.js trigger loop (30s)
   │             ┌──────────┴──────────┐
   │         rideTrigger           foodTrigger
   │             │                     │
   │         getRideEvents()      getFoodEvents()  ← SQLite (node:sqlite)
   │             │                     │
   │             └─────────┬───────────┘
   │                       │ POST /analyze   ← Python ML service
   │                       │ POST /reasoning    (FastAPI :8000)
   │                       │
   │             ┌──────── ML Service ────────┐
   │             │  pattern_engine.py (NumPy) │
   │             │  reasoning.py (Claude API) │
   │             └───────────────────────────┘
   │                       │
   │              Insert suggestion to DB
   │              broadcast() → SSE clients
   │
   └──SSE── /api/suggestions/stream ──→ SuggestionFeed (React)
```

---

## Python ML Service (`python/`)

The Python service handles all AI/ML work. Next.js calls it over HTTP; if the service is down, both triggers fall back to the TypeScript implementation transparently.

### `POST /analyze` — Recency-weighted pattern scoring (NumPy)

Accepts raw event timestamps from the Node.js trigger loop and returns a confidence score.

```python
# pattern_engine.py
age_days   = (now - event.timestamp_ms) / 86_400_000
recency_w  = np.exp(-0.05 * age_days)        # half-life ≈ 14 days
time_w     = np.exp(-0.5 * (Δmin / 20) ** 2) # Gaussian σ = 20 min
score      = recency_w * time_w

confidence = min(np.sum(scores) / 1.5, 1.0)
```

The normalization constant (1.5) is calibrated so 5–7 weekly occurrences with typical jitter yield confidence 0.75–1.0, while 1–2 sparse occurrences stay below the threshold.

### `POST /reasoning` — LLM reasoning generation (Claude Haiku)

Generates a 1–2 sentence natural language explanation of why the suggestion fired. Falls back to template strings if `ANTHROPIC_API_KEY` is not set.

```python
# reasoning.py — prompt context includes:
# destination, match_count, confidence %, traffic delay, calendar signal
response = await client.messages.create(
    model="claude-haiku-4-5-20251001",
    max_tokens=120,
    messages=[{"role": "user", "content": prompt}]
)
```

---

## Confidence & Trigger Logic

### Thresholds

| Value | Action |
|---|---|
| ≥ 0.65 | Surface food suggestion |
| ≥ 0.55 | Surface ride suggestion |
| Calendar signal present | Bypass threshold (strong intent signal) |

### Cooldowns (per type)

| Last action | Suppression |
|---|---|
| Confirmed | 4 hours |
| Dismissed | 30 minutes |
| Ignored | 15 minutes |

### Signals used per tick

1. **Cooldown check** — skip if in cooldown window
2. **Active guard** — one active suggestion per type at a time
3. **"Already done today"** — skip if confirmed suggestion exists for today
4. **Calendar signal** (ride) — checks `recurring_schedules` ± 30 min, adds +0.15 confidence
5. **Pattern analysis** — Python ML service scores 60 days of history
6. **Traffic deviation** (ride) — delay > 15 min → +0.10 confidence, earlier departure time
7. **Delivery delay** (food) — ETA > historical avg + 12 min → expands window + warning badge
8. **LLM reasoning** — Python service generates explanation via Claude Haiku
9. **SSE broadcast** — suggestion pushed to all connected clients

### Dismissal feedback loop

3+ dismissals of the same type within 7 days → effective confidence reduced by 0.15 for that week.

---

## Seed Data

All data is generated deterministically (`seedrandom("pokusai-ride-v1")`, `seedrandom("pokusai-food-v1")`). The DB seeds once on first startup.

**Persona:** Urban Bangalore commuter, 60-day history with ~10% random noise.

### Ride patterns

| Pattern | Days | Time | Route | Platform | Frequency |
|---|---|---|---|---|---|
| Morning commute | Mon–Fri | 9:00 AM ± 10 min | Home → Office | Uber 60% / Ola 40% | 85% |
| Evening commute | Mon–Fri | 6:45 PM ± 15 min | Office → Home | Uber 70% / Rapido 30% | 75% |
| Gym trip | Saturday | 10:45 AM ± 10 min | Home → Gym | Rapido 70% / Ola 30% | 50% |
| Weekend outing | Sat/Sun | 2:30 PM ± 90 min | Home → Phoenix Marketcity | Uber 80% | 35% |

### Food patterns

| Pattern | Days | Time | Restaurant | Frequency |
|---|---|---|---|---|
| Weekday lunch | Mon–Fri | 12:45 PM ± 15 min | ID Fresh / Mainland China / Burger King | 70% |
| Monday dinner | Monday | 8:15 PM ± 15 min | Green Bowl / ID Fresh (lighter meals) | 65% |
| Tue–Thu dinner | Tue–Thu | 8:20 PM ± 20 min | Mainland China / Burger King / Barbeque Nation | 50% |
| **Friday biryani** | **Friday** | **8:30 PM ± 10 min** | **Paradise Biryani House** | **85%** |
| Weekend brunch | Sat/Sun | 11:00 AM ± 30 min | ID Fresh / Green Bowl | 65% |
| Weekend dinner | Sat/Sun | 8:30 PM ± 30 min | Barbeque Nation / Mainland China / Paradise | 80% |

### Locations (real Bangalore coordinates)

| Label | Area | Lat, Lng |
|---|---|---|
| Home | Koramangala | 12.9352, 77.6245 |
| Office | Indiranagar | 12.9784, 77.6408 |
| Gym | HSR Layout | 12.9254, 77.6263 |
| Phoenix Marketcity | Whitefield | 12.9961, 77.6964 |
| Kempegowda Airport | Devanahalli | 13.1986, 77.7066 |

---

## API Reference

### Next.js endpoints (port 3000)

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/suggestions/stream` | SSE stream — emits `suggestion` events |
| `POST` | `/api/confirm` | `{ suggestionId, type }` — marks confirmed, sets 4h cooldown |
| `POST` | `/api/dismiss` | `{ suggestionId, type }` — marks dismissed, sets 30 min cooldown |
| `POST` | `/api/edit` | `{ suggestionId, type, editedPayload }` — stores edited payload |
| `GET` | `/api/history/rides` | Last 50 ride history rows |
| `GET` | `/api/history/food` | Last 50 food history rows |
| `POST` | `/api/debug/scenario` | `{ scenario }` — switches demo time, triggers immediate tick |

### Python ML service endpoints (port 8000)

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Health check |
| `POST` | `/analyze` | Pattern scoring — returns `confidence`, `match_count`, `scores[]` |
| `POST` | `/reasoning` | LLM reasoning — returns `reasoning`, `source` (`llm` or `fallback`) |

FastAPI auto-docs at [http://localhost:8000/docs](http://localhost:8000/docs).

---

## Project Structure

```
├── python/                        ← AI/ML service
│   ├── main.py                    # FastAPI app
│   ├── pattern_engine.py          # NumPy recency-weighted scorer
│   ├── reasoning.py               # Claude API reasoning generator
│   ├── models.py                  # Pydantic schemas
│   └── requirements.txt
├── app/
│   ├── page.tsx                   # Dashboard (dark sidebar + light panel)
│   └── api/
│       ├── suggestions/stream/    # SSE endpoint
│       ├── confirm/ dismiss/ edit/
│       ├── history/rides/ food/
│       └── debug/scenario/        # Demo time override
├── components/
│   ├── SuggestionFeed.tsx         # SSE subscriber, reconnects on scenario change
│   ├── RideSuggestionCard.tsx     # Blue card — route, platform grid, reasoning
│   ├── FoodSuggestionCard.tsx     # Orange card — items, delivery delay, alternatives
│   ├── PlatformComparison.tsx     # Price/ETA grid (3-col ride, 2-col food)
│   ├── SuggestionReasoning.tsx    # Inline "why" block
│   ├── RideEditDrawer.tsx         # Slide-up edit panel
│   ├── FoodEditDrawer.tsx
│   ├── ConfirmedState.tsx         # Spring-animated checkmark, 4s auto-dismiss
│   ├── DemoScenarioSwitcher.tsx   # Dark sidebar with scenario list + voice input
│   ├── VoiceInput.tsx             # Web Speech API — en-IN, keyword matching
│   └── EmptyState.tsx             # Pulsing rings idle state
├── lib/
│   ├── ai/
│   │   └── mlServiceClient.ts     # HTTP client → Python service (5s timeout, fallback)
│   ├── db/
│   │   ├── client.ts              # SQLite singleton (node:sqlite, WAL mode)
│   │   ├── schema.ts              # CREATE TABLE + indexes
│   │   └── queries/               # rides, food, suggestions, feedback
│   ├── seed/
│   │   ├── patterns.ts            # Persona config, locations, restaurants
│   │   ├── rideSeeder.ts          # 60-day ride history + recurring schedules
│   │   └── foodSeeder.ts          # 60-day food order history
│   ├── analysis/                  # TypeScript fallback analyzers (used if Python is down)
│   │   ├── patternEngine.ts
│   │   ├── ridePatternAnalyzer.ts
│   │   └── foodPatternAnalyzer.ts
│   ├── triggers/
│   │   ├── triggerLoop.ts         # setInterval 30s
│   │   ├── rideTrigger.ts         # Calls Python /analyze + /reasoning
│   │   ├── foodTrigger.ts
│   │   ├── cooldownManager.ts
│   │   └── suggestionQueue.ts     # In-memory SSE pub/sub
│   ├── live/
│   │   ├── trafficClient.ts       # ORS API + 5-min cache + mock fallback
│   │   └── pricingMock.ts         # Deterministic surge pricing (seedrandom)
│   └── utils/
│       ├── timeUtils.ts           # getCurrentTime() with demo override
│       └── logger.ts
├── server/startup.ts              # DB init → seed → start trigger loop
└── instrumentation.ts             # Next.js hook → startup (nodejs runtime only)
```

---

## Assumptions & Trade-offs

- **Single process.** The SSE pub/sub and trigger loop use in-memory state. `npm run dev` / `next start` is fine; serverless (Vercel edge) is not.
- **No authentication.** Single-user persona. All history belongs to one simulated user.
- **Pricing is mock.** No real Uber/Ola/Rapido/Swiggy/Zomato API. Prices are deterministic within 5-minute windows.
- **Traffic is mock by default.** Real data requires an ORS key. Mock simulates Bangalore peak-hour delays (0–25 min, 8–10 AM and 5–8 PM).
- **LLM is optional.** Without `ANTHROPIC_API_KEY`, all reasoning falls back to template strings — no degradation in functionality.
- **No actual bookings.** Confirm/edit actions are stored in the feedback table only.
- **SQLite is local.** Delete `data/pokusai.db` to reset history and trigger a fresh re-seed.
