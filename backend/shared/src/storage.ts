import fs from "node:fs/promises";
import path from "node:path";

export async function moveToDatedFolder(
  filePath: string,
  baseDir: string,
  processedAt: Date
): Promise<string> {
  const year = processedAt.getUTCFullYear().toString();
  const month = String(processedAt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(processedAt.getUTCDate()).padStart(2, "0");
  const targetDir = path.join(baseDir, year, month, day);
  await fs.mkdir(targetDir, { recursive: true });
  const filename = path.basename(filePath);
  const targetPath = path.join(targetDir, filename);
  await fs.rename(filePath, targetPath);
  return targetPath;
}
