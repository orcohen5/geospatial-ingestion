import chokidar from "chokidar";
import path from "node:path";
import { config, getChannel, waitForStableFile } from "@geospatial/shared";

type QueuePayload = {
  filename: string;
  fullPath: string;
  receivedAt: string;
};

async function publishFile(filePath: string): Promise<void> {
  await waitForStableFile(filePath, config.fileStableMs);
  const channel = await getChannel();
  const payload: QueuePayload = {
    filename: path.basename(filePath),
    fullPath: filePath,
    receivedAt: new Date().toISOString()
  };
  channel.sendToQueue(config.queueName, Buffer.from(JSON.stringify(payload)), {
    persistent: true
  });
  console.log(`[watcher] queued ${payload.filename}`);
}

async function start(): Promise<void> {
  await getChannel();
  const watcher = chokidar.watch(config.incomingDir, {
    ignoreInitial: true,
    awaitWriteFinish: {
      stabilityThreshold: config.fileStableMs,
      pollInterval: 200
    }
  });
  watcher.on("add", (filePath) => {
    publishFile(filePath).catch((error) => {
      console.error("[watcher] failed to publish", error);
    });
  });
  console.log(`[watcher] watching ${config.incomingDir}`);
}

start().catch((error) => {
  console.error("[watcher] fatal", error);
  process.exit(1);
});
