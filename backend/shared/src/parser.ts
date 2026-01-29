import fs from "node:fs/promises";
import path from "node:path";

export async function parseFile(filePath: string): Promise<unknown> {
  const content = await fs.readFile(filePath, "utf8");
  const ext = path.extname(filePath).toLowerCase();
  return parseContent(content, ext);
}

export function parseContent(content: string, ext: string): unknown {
  if (ext === ".json") {
    return JSON.parse(content);
  }
  if (ext === ".txt") {
    return parseKeyValue(content);
  }
  throw new Error(`Unsupported file type: ${ext}`);
}

function parseKeyValue(content: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
  for (const line of lines) {
    const [rawKey, ...rawValue] = line.split(/[:=]/);
    if (!rawKey || rawValue.length === 0) continue;
    const key = rawKey.trim();
    const value = rawValue.join(":").trim();
    if (["minLat", "minLon", "maxLat", "maxLon"].includes(key)) {
      result.bbox = result.bbox ?? {};
      (result.bbox as Record<string, unknown>)[key] = Number(value);
    } else if (["resolution"].includes(key)) {
      result[key] = Number(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}
