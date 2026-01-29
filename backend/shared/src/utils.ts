import fs from "node:fs/promises";

export async function waitForStableFile(filePath: string, stableMs: number): Promise<void> {
  const first = await fs.stat(filePath);
  await delay(stableMs);
  const second = await fs.stat(filePath);
  if (first.size !== second.size || first.mtimeMs !== second.mtimeMs) {
    await waitForStableFile(filePath, stableMs);
  }
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
