# Architecture Overview

## Overview

Hotel Rate Comparator compares hotel rates across multiple external suppliers using Temporal workflows for reliable orchestration.

## Components

### Frontend (`frontend/`)
- **React + TypeScript + Vite** single-page application.
- Sends search requests to the backend Express API via `src/services/hotelApi.ts`.
- Renders search inputs (`src/components/SearchForm/`) and rate comparison results (`src/components/HotelResults/`).
- Contains **no** Temporal SDK dependencies.

### Backend (`backend/`)
- **Express API (`src/server.ts`, `src/routes/`, `src/controllers/`, `src/services/`):** Validates incoming requests (with `zod`) and triggers Temporal workflows via `@temporalio/client`.
- **Suppliers (`src/suppliers/`):** Adapters (`supplierA.ts`, `supplierB.ts`) responsible for communicating with external hotel supplier APIs.
- **Temporal Orchestration (`src/temporal/`):**
  - `workflows.ts` — Deterministic workflow definitions using `@temporalio/workflow`. **Important:** Workflow code runs in Temporal's isolated V8 sandbox bundled by `@temporalio/worker` and must not perform direct network I/O, filesystem access, or import Node-only modules.
  - `activities.ts` — Temporal activity functions that invoke supplier HTTP calls and handle side effects.
  - `worker.ts` — Registers workflows and activities with Temporal Server and polls the task queue (`hotel-search-queue`).
  - `client.ts` — Creates and exports the Temporal client connection used by the Express service layer.

## Request Flow

1. User submits hotel search criteria from the React UI.
2. Frontend calls the Express API (`POST /api/...`).
3. Express validates input and delegates to `hotelService`, which starts/executes a Temporal workflow via `temporal/client.ts`.
4. Temporal Worker executes the workflow (`workflows.ts`), which fans out to supplier activities (`activities.ts` -> `suppliers/supplierA.ts`, `suppliers/supplierB.ts`).
5. Aggregated and compared hotel rates are returned to the frontend.
