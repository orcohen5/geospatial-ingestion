export type AssetRecord = {
  asset_id: string;
  timestamp: string;
  status: string;
};

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export async function fetchAssets(): Promise<AssetRecord[]> {
  const response = await fetch(`${API_URL}/assets`);
  if (!response.ok) {
    throw new Error(`API error ${response.status}`);
  }
  return response.json();
}
