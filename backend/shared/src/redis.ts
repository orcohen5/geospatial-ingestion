import Redis from "ioredis";
import { config } from "./config.js";

export const redis = new Redis(config.redisUrl);

export const redisKeys = {
  processing: (idempotencyKey: string) => `geo:processing:${idempotencyKey}`,
  status: (assetId: string) => `geo:status:${assetId}`,
  meta: (assetId: string) => `geo:meta:${assetId}`,
  retry: (idempotencyKey: string) => `geo:retry:${idempotencyKey}`
};
