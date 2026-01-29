# Geospatial Ingestion

Backend pipeline and minimal UI for ingesting geospatial metadata files. The system watches a folder, publishes file jobs to a queue, processes and validates metadata, caches status in Redis, persists records in Postgres, and exposes a small API/UI.

## Architecture Overview
- **File watcher** (`backend/watcher/src/file-watcher.ts`): watches `data/incoming`, waits for files to settle, and publishes jobs to RabbitMQ.
- **Worker** (`backend/worker/src/worker.ts`): consumes queue messages, parses/validates files, computes derived geospatial fields, moves files to dated folders, stores results in Postgres, and updates Redis.
- **API** (`backend/api/src/server.ts`): exposes asset data with filters and a bounding box query.
- **Shared lib** (`backend/shared/src/`): common config, validation, storage, queue, and db utilities.
- **UI** (`ui/app`): minimal React app listing processed assets.

## Architecture Diagram
![Architecture Diagram](docs/architecture.svg)

## Project Structure
- `backend/shared`: shared library used by the other backend packages.
- `backend/api`: REST API service.
- `backend/worker`: queue consumer + processor.
- `backend/watcher`: filesystem watcher + publisher.
- `ui/app`: React UI.

## File Processing Flow
1. Files land in `data/incoming`.
2. Watcher waits for a stable size and enqueues `{ filename, fullPath, receivedAt }` to RabbitMQ queue `geo.metadata.processing`.
3. Worker consumes the message, parses file content, validates schema and bounding boxes, derives `center` + `areaApprox`.
4. Worker moves the file to `data/processed/YYYY/MM/DD` (or `data/failed/YYYY/MM/DD` after retry exhaustion).
5. Duplicate content files are moved to `data/duplicates/YYYY/MM/DD`.
6. Worker stores metadata in Postgres and caches status + metadata in Redis.

## Redis Usage
- `geo:processing:<hash>`: idempotency + in-progress markers (`processing` → `done`).
- `geo:status:<assetId>`: short-lived status tracking (`processed` or `failed`).
- `geo:meta:<assetId>`: cached asset metadata for API reads.
- `geo:retry:<hash>`: retry counters with TTL.

## Parsing & Validation
- Supported file types: `.json` and `.txt`.
- `.txt` format: one `key=value` (or `key: value`) per line. BBox fields are `minLat`, `minLon`, `maxLat`, `maxLon`.
- Bounding box rules: `min < max`, latitude in `[-90, 90]`, longitude in `[-180, 180]`.
- Derived values: center point and approximate area in degree².

## API Endpoints
- `GET /assets` (optional `?date=YYYY-MM-DD`)
- `GET /assets/:id`
- `GET /assets/within?minLat&minLon&maxLat&maxLon`
- `GET /failures` (recent failed files)

## Running Locally
### Prerequisites
- Node.js 18+
- Docker (for RabbitMQ + Redis + Postgres)

### OS Notes
- Works on Windows, macOS, and Linux as long as Node.js and Docker are available.
- Ensure ports `5672`, `15672`, `6379`, and `5433` are free (or change them via env vars).

### Start Infrastructure
```
docker compose up -d
```
This starts RabbitMQ, Redis, and Postgres.

### Install Dependencies
```
npm install
```

### Start Backend Services + UI
```
npm run dev
```

### Watch Mode (optional)
If you want live-reload watchers for development:
```
npm run dev:watch --workspace backend/api
npm run dev:watch --workspace backend/worker
npm run dev:watch --workspace backend/watcher
npm run dev:watch --workspace backend/shared
npm run dev:watch --workspace ui/app
```

### Environment Overrides (optional)
Set any of the following env vars for the backend:
`API_PORT`, `RABBIT_URL`, `REDIS_URL`, `QUEUE_NAME`, `INCOMING_DIR`, `PROCESSED_DIR`,
`FAILED_DIR`, `DUPLICATES_DIR`, `DB_URL`, `FILE_STABLE_MS`, `MAX_RETRIES`, `META_TTL_SECONDS`.

Default Postgres connection:
`postgres://postgres:postgres@localhost:5433/geospatial`

## Sample Files
All examples (valid + invalid) are stored in `data/examples/`.
To process a file, copy it into `data/incoming/` (the watcher only processes new files).

Example (PowerShell):
```
Copy-Item data\examples\asset-001.json data\incoming\
```

Example (macOS/Linux):
```
cp data/examples/asset-001.json data/incoming/
```

## Assumptions & Trade-offs
- Postgres is the source of truth; Redis is transient only.
- Area is approximate in degree² to keep logic simple.
- Retry strategy is capped by `MAX_RETRIES`; exhausted files are moved to `data/failed`.
- The UI is intentionally minimal.
