import { useEffect, useState } from "react";
import { fetchAssets, type AssetRecord } from "./api";

export default function App() {
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const formatter = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "medium"
  });

  async function loadAssets() {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchAssets();
      setAssets(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load assets.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadAssets();
  }, []);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      loadAssets();
    }, 15000);
    return () => clearInterval(interval);
  }, [autoRefresh]);

  return (
    <div className="page">
      <header className="header">
        <div>
          <h1>Geospatial Assets</h1>
          <p>Processed assets from the ingestion pipeline.</p>
        </div>
        <div className="controls">
          <label className="toggle">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(event) => setAutoRefresh(event.target.checked)}
            />
            Auto-refresh
          </label>
          <button onClick={loadAssets} disabled={isLoading}>
            {isLoading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </header>
      {error && <div className="error">{error}</div>}
      <section className="table">
        <div className="row head">
          <span>Asset ID</span>
          <span>Timestamp</span>
          <span>Status</span>
        </div>
        {assets.map((asset) => (
          <div className="row" key={asset.asset_id}>
            <span>{asset.asset_id}</span>
            <span>{formatter.format(new Date(asset.timestamp))}</span>
            <span className={`status status-${asset.status}`}>{asset.status}</span>
          </div>
        ))}
        {assets.length === 0 && !isLoading && (
          <div className="empty">No processed assets yet.</div>
        )}
      </section>
    </div>
  );
}
