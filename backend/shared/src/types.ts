export type BoundingBox = {
  minLat: number;
  minLon: number;
  maxLat: number;
  maxLon: number;
};

export type GeoMetadataInput = {
  assetId: string;
  timestamp: string;
  bbox: BoundingBox;
  resolution?: number;
  source?: string;
};

export type GeoMetadataDerived = {
  centerLat: number;
  centerLon: number;
  areaApprox: number;
};

export type ProcessedAsset = GeoMetadataInput &
  GeoMetadataDerived & {
    filePath: string;
    status: "processed" | "failed";
    processedAt: string;
  };
