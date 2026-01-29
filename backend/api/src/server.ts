import express from "express";
import cors from "cors";
import { config, ensureSchema, getDb, redis, redisKeys } from "@geospatial/shared";

const app = express();
app.use(cors());
app.use(express.json());

await ensureSchema();

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/assets", async (req, res) => {
  const date = req.query.date?.toString();
  const db = getDb();
  if (date) {
    const result = await db.query(
      `
        SELECT * FROM assets
        WHERE date(timestamp) = date($1)
        ORDER BY timestamp DESC;
      `,
      [date]
    );
    res.json(result.rows);
    return;
  }
  const result = await db.query(`SELECT * FROM assets ORDER BY timestamp DESC;`);
  res.json(result.rows);
});

app.get("/assets/within", async (req, res) => {
  const minLat = Number(req.query.minLat);
  const minLon = Number(req.query.minLon);
  const maxLat = Number(req.query.maxLat);
  const maxLon = Number(req.query.maxLon);
  if (
    [minLat, minLon, maxLat, maxLon].some((value) => Number.isNaN(value)) ||
    minLat > maxLat ||
    minLon > maxLon
  ) {
    res.status(400).json({ error: "Invalid bounding box query." });
    return;
  }
  const db = getDb();
  const result = await db.query(
    `
      SELECT * FROM assets
      WHERE NOT (
        max_lat < $1 OR
        min_lat > $2 OR
        max_lon < $3 OR
        min_lon > $4
      )
      ORDER BY timestamp DESC;
    `,
    [minLat, maxLat, minLon, maxLon]
  );
  res.json(result.rows);
});

app.get("/assets/:id", async (req, res) => {
  const assetId = req.params.id;
  const cached = await redis.get(redisKeys.meta(assetId));
  if (cached) {
    res.json(JSON.parse(cached));
    return;
  }
  const db = getDb();
  const result = await db.query(`SELECT * FROM assets WHERE asset_id = $1`, [assetId]);
  const row = result.rows[0];
  if (!row) {
    res.status(404).json({ error: "Asset not found." });
    return;
  }
  res.json(row);
});

app.get("/failures", async (_req, res) => {
  const db = getDb();
  const result = await db.query(
    `SELECT * FROM failed_files ORDER BY failed_at DESC LIMIT 100;`
  );
  res.json(result.rows);
});

app.listen(config.apiPort, () => {
  console.log(`[api] listening on ${config.apiPort}`);
});
