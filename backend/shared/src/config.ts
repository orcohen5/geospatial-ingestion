import "dotenv/config";
import path from "node:path";

const cwd = process.cwd();
const rootDirEnv = process.env.ROOT_DIR;
const parts = cwd.split(path.sep);
const backendIndex = parts.lastIndexOf("backend");
const uiIndex = parts.lastIndexOf("ui");
const packageIndex = Math.max(backendIndex, uiIndex);
const inferredRoot =
  packageIndex > 0 ? parts.slice(0, packageIndex).join(path.sep) : cwd;
const rootDir = rootDirEnv ?? inferredRoot;

export const config = {
  env: process.env.NODE_ENV ?? "development",
  apiPort: Number(process.env.API_PORT ?? 3000),
  rabbitUrl: process.env.RABBIT_URL ?? "amqp://localhost:5672",
  queueName: process.env.QUEUE_NAME ?? "geo.metadata.processing",
  redisUrl: process.env.REDIS_URL ?? "redis://localhost:6379",
  dbUrl:
    process.env.DB_URL ??
    "postgres://postgres:postgres@localhost:5433/geospatial",
  incomingDir: process.env.INCOMING_DIR ?? path.join(rootDir, "data", "incoming"),
  processedDir: process.env.PROCESSED_DIR ?? path.join(rootDir, "data", "processed"),
  failedDir: process.env.FAILED_DIR ?? path.join(rootDir, "data", "failed"),
  duplicatesDir: process.env.DUPLICATES_DIR ?? path.join(rootDir, "data", "duplicates"),
  fileStableMs: Number(process.env.FILE_STABLE_MS ?? 1000),
  maxRetries: Number(process.env.MAX_RETRIES ?? 3),
  metadataCacheTtlSeconds: Number(process.env.META_TTL_SECONDS ?? 86400)
};
