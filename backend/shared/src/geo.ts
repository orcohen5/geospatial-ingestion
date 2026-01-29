import { z } from "zod";
import type { BoundingBox, GeoMetadataDerived, GeoMetadataInput } from "./types.js";

const bboxSchema = z.object({
  minLat: z.number(),
  minLon: z.number(),
  maxLat: z.number(),
  maxLon: z.number()
});

export const metadataSchema = z.object({
  assetId: z.string().min(1),
  timestamp: z.string().datetime(),
  bbox: bboxSchema,
  resolution: z.number().optional(),
  source: z.string().optional()
});

export function validateBoundingBox(bbox: BoundingBox): string[] {
  const errors: string[] = [];
  if (bbox.minLat >= bbox.maxLat) {
    errors.push("minLat must be less than maxLat.");
  }
  if (bbox.minLon >= bbox.maxLon) {
    errors.push("minLon must be less than maxLon.");
  }
  if (bbox.minLat < -90 || bbox.maxLat > 90) {
    errors.push("Latitude must be between -90 and 90.");
  }
  if (bbox.minLon < -180 || bbox.maxLon > 180) {
    errors.push("Longitude must be between -180 and 180.");
  }
  return errors;
}

export function deriveGeo(bbox: BoundingBox): GeoMetadataDerived {
  const centerLat = (bbox.minLat + bbox.maxLat) / 2;
  const centerLon = (bbox.minLon + bbox.maxLon) / 2;
  const areaApprox = Math.abs((bbox.maxLat - bbox.minLat) * (bbox.maxLon - bbox.minLon));
  return { centerLat, centerLon, areaApprox };
}

export function validateMetadata(input: unknown): GeoMetadataInput {
  const parsed = metadataSchema.parse(input);
  const bboxErrors = validateBoundingBox(parsed.bbox);
  if (bboxErrors.length > 0) {
    throw new Error(`Invalid bounding box: ${bboxErrors.join(" ")}`);
  }
  return parsed;
}
