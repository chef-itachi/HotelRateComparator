# Hotel Rate Comparator

A full-stack hotel search app built with React, TypeScript, Express, and Temporal.

When you search for a city and check-in/check-out dates, the Express backend kicks off a Temporal workflow (`compareHotelRatesWorkflow`) that queries two mock suppliers (Supplier A and Supplier B) in parallel. Each supplier call has a 5-second timeout and automatic retries, and the workflow returns whichever available rate is cheapest.

## Repo Layout

- `frontend/` - React + TypeScript + Vite app (`SearchForm`, `HotelResults`, `hotelApi`)
- `backend/` - Express API (`/api/search-hotels`), mock supplier routes (`/supplierA/hotels`, `/supplierB/hotels`), and Temporal workflows, activities, and worker
- `backend/tests/` - Unit tests (`unit/`), Express API tests (`integration/`), and Temporal SDK workflow tests (`workflows/`)
- `docs/architecture.md` - Request flow and component breakdown

## Prerequisites

- Node.js (v26.14.0 LTS or compatible) and npm
- Temporal CLI (`temporal server start-dev`) or a Docker-based Temporal server

## Setup

Install dependencies for both packages:

```bash
npm --prefix frontend install
npm --prefix backend install
```

Create the backend environment file from the example:

```bash
cp backend/.env.example backend/.env
```

Default settings in `backend/.env.example`:

```env
PORT=3000
TEMPORAL_ADDRESS=localhost:7233
TEMPORAL_NAMESPACE=default
TEMPORAL_TASK_QUEUE=hotel-search-queue
FRONTEND_URL=http://localhost:5173
```

Optional overrides:
- `SUPPLIER_BASE_URL` (defaults to `http://localhost:${PORT}`)
- `SUPPLIER_TIMEOUT_MS` (defaults to `5000`)
- `SIMULATE_SUPPLIER_VARIANCE=true` (adds randomized delays, empty responses, and errors to the mock suppliers)

## Running Locally

Open four terminals in the project root:

1. **Temporal dev server** (gRPC on `localhost:7233`, Web UI on `http://localhost:8233`):
   ```bash
   temporal server start-dev
   ```

2. **Temporal worker**:
   ```bash
   npm --prefix backend run dev:worker
   ```

3. **Backend API & mock suppliers** (`http://localhost:3000`):
   ```bash
   npm run dev:backend
   ```

4. **Frontend** (`http://localhost:5173`):
   ```bash
   npm run dev:frontend
   ```

## Available Scripts

From the repo root:
- `npm run dev:frontend` - Start the Vite dev server
- `npm run dev:backend` - Start the Express API and mock suppliers (`tsx watch`)
- `npm run build:frontend` - Typecheck and build the frontend
- `npm run build:backend` - Compile the backend TypeScript

Inside `backend/`:
- `npm run dev` - Start Express (`tsx watch src/server.ts`)
- `npm run dev:worker` - Start the Temporal worker (`tsx watch src/temporal/worker.ts`)
- `npm run build` - Compile to `backend/dist/`
- `npm run start` - Run compiled server (`node dist/server.js`)
- `npm test` - Run all Jest unit, integration, and workflow tests
- `npm run test:watch` - Run Jest in watch mode

Inside `frontend/`:
- `npm run dev` - Start Vite dev server
- `npm run build` - Run `tsc -b && vite build`
- `npm run lint` - Run `oxlint`
- `npm run preview` - Preview the production build

## Testing Different Supplier Behaviors

The mock endpoints (`/supplierA/hotels` and `/supplierB/hotels`) accept `city`, `checkIn`, `checkOut`, and an optional `mode` query param (`normal`, `delay`, `timeout`, `empty`, `error`, or `flaky`):

```bash
curl "http://localhost:3000/supplierA/hotels?city=Paris"
curl "http://localhost:3000/supplierB/hotels?city=Paris&mode=delay"
```

You can also pass `simulateA` or `simulateB` in the `POST /api/search-hotels` JSON body, or search for `EmptyCity` / `ErrorCity` directly in the UI.

## Test Coverage

Run the backend test suite:

```bash
npm --prefix backend test
```

Covered scenarios:
- **Basic (`tests/unit/` and `tests/workflows/`)**:
  - Supplier A cheaper returns A's result; Supplier B cheaper returns B's result
  - Equal rates pick `Supplier A` deterministically
  - One supplier fails -> returns the other's result; both fail -> returns an error (`502` / `WorkflowFailedError`)
  - One returns empty -> uses the available result; both return empty -> `"No hotels found"`
- **Advanced (`tests/workflows/`)**:
  - Supplier takes >5s -> slow activity is cancelled (`TRY_CANCEL` + `CancellationScope.withTimeout`) and the workflow returns the faster supplier's result
  - Supplier A fails twice before succeeding -> recovers within Temporal's retry policy (`maximumAttempts: 3`)
  - Client cancels mid-request -> workflow stops cleanly in `CANCELLED` state and aborts in-flight activities

## Limitations & Assumptions

- **In-memory mock suppliers**: Supplier A and B live inside the Express app (`backend/src/suppliers/`) with hardcoded rates for `Paris` and `London` and generated fallback rates for other cities.
- **Tie-breaker**: When both suppliers have the exact same lowest price, `Supplier A` wins.
- **Per-supplier timeout**: Each supplier activity times out after `5000ms` (`SUPPLIER_TIMEOUT_MS`), so a hung supplier won't block the response if the other succeeds.
- **Workflow test binary**: `backend/tests/workflows/compareHotelRates.test.ts` looks for `~/.local/bin/temporal` first and falls back to `@temporalio/testing`'s default local dev server resolution.
