export const POSE_CACHE_NAME: string;
export const POSE_WASM_BASE: string;
export const POSE_ASSETS: Array<{ id: string; url: string; size: number; retain: boolean }>;

export class PoseTimeoutError extends Error {}

export interface PoseDownloadProgress {
  loadedBytes: number;
  totalBytes: number;
  percent: number;
}

export function downloadPoseAssets(options?: {
  assets?: Array<{ id: string; url: string; size: number; retain: boolean }>;
  fetchImpl?: typeof fetch;
  cacheStorage?: CacheStorage;
  onProgress?: (p: PoseDownloadProgress) => void;
  idleTimeoutMs?: number;
}): Promise<{ modelBuffer: Uint8Array | null; fromCache: string[]; totalBytes: number }>;

export interface PoseLoaderState {
  phase: "idle" | "downloading" | "compiling" | "ready" | "error";
  percent: number;
  loadedBytes: number;
  totalBytes: number;
  startedAt: number | null;
  error: unknown;
}

export interface PoseLoader<T> {
  getState(): PoseLoaderState;
  subscribe(listener: (state: PoseLoaderState) => void): () => void;
  load(): Promise<T>;
  preload(): void;
}

export function createPoseLoader<T>(options: {
  download: (onProgress: (p: PoseDownloadProgress) => void) => Promise<{ modelBuffer: Uint8Array | null }>;
  create: (modelBuffer: Uint8Array | null) => Promise<T>;
  createTimeoutMs?: number;
  now?: () => number;
}): PoseLoader<T>;
