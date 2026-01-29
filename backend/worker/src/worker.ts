import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import {
  config,
  deriveGeo,
  getChannel,
  ensureSchema,
  moveToDatedFolder,
  parseContent,
  recordFailure,
  redis,
  redisKeys,
  upsertAsset,
  validateMetadata,
  type ProcessedAsset
} from "@geospatial/shared";
import { ZodError } from "zod";

type QueuePayload = {
  filename: string;
  fullPath: string;
  receivedAt: string;
};

async function handleMessage(payload: QueuePayload): Promise<void> {
  const content = await fs.readFile(payload.fullPath, "utf8");
  const hash = crypto.createHash("sha256").update(content).digest("hex");
  const idempotencyKey = redisKeys.processing(hash);
  const setResult = await redis.set(idempotencyKey, "processing", "EX", 86400, "NX");
  if (!setResult) {
    if (await fileExists(payload.fullPath)) {
      const duplicatePath = await moveToDatedFolder(
        payload.fullPath,
        config.duplicatesDir,
        new Date()
      );
      await recordFailure({
        filename: payload.filename,
        filePath: duplicatePath,
        receivedAt: payload.receivedAt,
        assetId: null,
        errorReason: "Duplicate content (hash match)"
      });
    }
    console.log(`[worker] duplicate skipped ${payload.filename}`);
    return;
  }

  let parsed: ProcessedAsset | null = null;
  let shouldClearProcessingKey = false;
  let assetId: string | null = null;
  let failedPath = payload.fullPath;
  const processedAt = new Date();

  try {
    const ext = path.extname(payload.fullPath).toLowerCase();
    const raw = parseContent(content, ext);
    assetId = getAssetId(raw);
    const metadata = validateMetadata(raw);
    const derived = deriveGeo(metadata.bbox);
    const finalPath = await moveToDatedFolder(payload.fullPath, config.processedDir, processedAt);
    parsed = {
      ...metadata,
      ...derived,
      filePath: finalPath,
      status: "processed",
      processedAt: processedAt.toISOString()
    };
    await upsertAsset(parsed);
    await redis.set(redisKeys.status(metadata.assetId), "processed", "EX", 86400);
    await redis.set(
      redisKeys.meta(metadata.assetId),
      JSON.stringify(parsed),
      "EX",
      config.metadataCacheTtlSeconds
    );
    await redis.set(idempotencyKey, "done", "EX", 604800);
    console.log(`[worker] processed ${metadata.assetId}`);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    const isValidationError =
      error instanceof ZodError || errorMessage.startsWith("Invalid bounding box");
    const summary = summarizeError(error);

    if (isValidationError) {
      console.warn(`[worker] validation failed ${payload.filename}: ${summary}`);
    } else {
      console.error(`[worker] failed ${payload.filename}: ${summary}`, error);
    }

    if (!isValidationError) {
      const retryKey = redisKeys.retry(hash);
      const retryCount = await redis.incr(retryKey);
      if (retryCount <= config.maxRetries) {
        await redis.expire(retryKey, 3600);
        shouldClearProcessingKey = true;
        throw error;
      }
      await redis.expire(retryKey, 3600);
    }
    await redis.set(idempotencyKey, "failed", "EX", 86400);
    if (assetId) {
      await redis.set(redisKeys.status(assetId), "failed", "EX", 86400);
    } else {
      await redis.set(redisKeys.status(payload.filename), "failed", "EX", 86400);
    }
    if (await fileExists(payload.fullPath)) {
      failedPath = await moveToDatedFolder(payload.fullPath, config.failedDir, processedAt);
    }
    await recordFailure({
      filename: payload.filename,
      filePath: failedPath,
      receivedAt: payload.receivedAt,
      assetId,
      errorReason: errorMessage
    });
    parsed = null;
  } finally {
    if (shouldClearProcessingKey) {
      await redis.del(idempotencyKey);
    }
  }
}

function getAssetId(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const value = (raw as Record<string, unknown>).assetId;
  return typeof value === "string" && value.length > 0 ? value : null;
}

function summarizeError(error: unknown): string {
  if (error instanceof ZodError) {
    const details = error.errors
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ");
    return `invalid schema (${error.errors.length} issue${error.errors.length > 1 ? "s" : ""}) - ${details}`;
  }
  return error instanceof Error ? error.message : "Unknown error";
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function start(): Promise<void> {
  await ensureSchema();
  const channel = await getChannel();
  await channel.prefetch(5);
  await channel.consume(
    config.queueName,
    async (message) => {
      if (!message) return;
      const payload = JSON.parse(message.content.toString()) as QueuePayload;
      try {
        await handleMessage(payload);
        channel.ack(message);
      } catch (error) {
        console.error("[worker] requeue", error);
        channel.nack(message, false, true);
      }
    },
    { noAck: false }
  );
  console.log(`[worker] consuming ${config.queueName}`);
}

start().catch((error) => {
  console.error("[worker] fatal", error);
  process.exit(1);
});
