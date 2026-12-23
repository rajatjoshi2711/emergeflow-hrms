export const ASSET_TYPES = ["laptop", "monitor", "mouse"] as const;
export type AssetTypeCode = (typeof ASSET_TYPES)[number];
export const ASSET_LABEL: Record<AssetTypeCode, string> = { laptop: "Laptop", monitor: "Monitor", mouse: "Mouse" };
export const MAX_ASSET_TEXT = 200;
export const MAX_SPECS_LENGTH = 1000;
export const MAX_NOTE_LENGTH = 1000;
