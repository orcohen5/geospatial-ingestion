import pg from "pg";
import { config } from "./config.js";
import type { ProcessedAsset } from "./types.js";

const { Pool } = pg;

let pool: pg.Pool | null = null;

export function getDb(): pg.Pool {
  if (pool) return pool;
  pool = new Pool({ connectionString: config.dbUrl });
  return pool;
}

export async function ensureSchema(): Promise<void> {
  const database = getDb();
  await database.query(`
    CREATE TABLE IF NOT EXISTS assets (
      asset_id TEXT PRIMARY KEY,
      timestamp TIMESTAMPTZ NOT NULL,
      min_lat DOUBLE PRECISION NOT NULL,
      min_lon DOUBLE PRECISION NOT NULL,
      max_lat DOUBLE PRECISION NOT NULL,
      max_lon DOUBLE PRECISION NOT NULL,
      center_lat DOUBLE PRECISION NOT NULL,
      center_lon DOUBLE PRECISION NOT NULL,
      area_approx DOUBLE PRECISION NOT NULL,
      resolution DOUBLE PRECISION,
      source TEXT,
      file_path TEXT NOT NULL,
      status TEXT NOT NULL,
      processed_at TIMESTAMPTZ NOT NULL
    );
  `);
  await database.query(`
    CREATE TABLE IF NOT EXISTS failed_files (
      id SERIAL PRIMARY KEY,
      filename TEXT NOT NULL,
      asset_id TEXT,
      file_path TEXT NOT NULL,
      error_reason TEXT NOT NULL,
      received_at TIMESTAMPTZ,
      failed_at TIMESTAMPTZ NOT NULL
    );
  `);
}

export async function upsertAsset(asset: ProcessedAsset): Promise<void> {
  const database = getDb();
  await database.query(
    `
      INSERT INTO assets (
        asset_id,
        timestamp,
        min_lat,
        min_lon,
        max_lat,
        max_lon,
        center_lat,
        center_lon,
        area_approx,
        resolution,
        source,
        file_path,
        status,
        processed_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      ON CONFLICT(asset_id) DO UPDATE SET
        timestamp=excluded.timestamp,
        min_lat=excluded.min_lat,
        min_lon=excluded.min_lon,
        max_lat=excluded.max_lat,
        max_lon=excluded.max_lon,
        center_lat=excluded.center_lat,
        center_lon=excluded.center_lon,
        area_approx=excluded.area_approx,
        resolution=excluded.resolution,
        source=excluded.source,
        file_path=excluded.file_path,
        status=excluded.status,
        processed_at=excluded.processed_at;
    `,
    [
      asset.assetId,
      asset.timestamp,
      asset.bbox.minLat,
      asset.bbox.minLon,
      asset.bbox.maxLat,
      asset.bbox.maxLon,
      asset.centerLat,
      asset.centerLon,
      asset.areaApprox,
      asset.resolution ?? null,
      asset.source ?? null,
      asset.filePath,
      asset.status,
      asset.processedAt
    ]
  );
}

export async function recordFailure(input: {
  filename: string;
  filePath: string;
  receivedAt?: string;
  assetId?: string | null;
  errorReason: string;
}): Promise<void> {
  const database = getDb();
  await database.query(
    `
      INSERT INTO failed_files (
        filename,
        asset_id,
        file_path,
        error_reason,
        received_at,
        failed_at
      ) VALUES ($1, $2, $3, $4, $5, $6);
    `,
    [
      input.filename,
      input.assetId ?? null,
      input.filePath,
      input.errorReason,
      input.receivedAt ?? null,
      new Date().toISOString()
    ]
  );
}
