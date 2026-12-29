// Pose-model loading for NIVALIA.
//
// Why this exists: the tracking coach is ~20 MB of wasm + lite model.
// Loading it only after the user enters an exercise, with a 25 s timeout
// per step, made slow phones fail with "model took too long" even though
// the download was still progressing. This loader instead:
//   * starts preloading from the home/sports screens, before any exercise;
//   * downloads the three immutable assets in parallel with REAL byte
//     progress (no fake shimmer percentage);
//   * stores them in a dedicated persistent Cache Storage bucket, so a
//     retry — or tomorrow's visit — never re-downloads a finished asset;
//   * gives slow networks a long leash (idle timeout, not total timeout);
//   * keeps the in-flight compile on timeout, so pressing retry reattaches
//     to the same work instead of starting a second competing compile.

export const POSE_CACHE_NAME = "nivalia-pose-v1";

const WASM_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
export const POSE_WASM_BASE = WASM_BASE;

// pose_landmarker_lite is the lightest MediaPipe pose model (float16).
export const POSE_ASSETS = [
  { id: "wasm-js", url: `${WASM_BASE}/vision_wasm_internal.js`, size: 345233, retain: false },
  { id: "wasm", url: `${WASM_BASE}/vision_wasm_internal.wasm`, size: 13793926, retain: false },
  {
    id: "model",
    url: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
    size: 5777746,
    retain: true,
  },
];

export class PoseTimeoutError extends Error {
  constructor(message = "pose model load timed out") {
    super(message);
    this.name = "PoseTimeoutError";
  }
}

function concatChunks(chunks, total) {
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Download (or read from persistent cache) every pose asset in parallel.
 * Completed assets stay cached even if another asset fails, so a retry
 * only fetches what is missing. Returns the model bytes for
 * `modelAssetBuffer`, which avoids MediaPipe downloading the model again.
 */
export async function downloadPoseAssets({
  assets = POSE_ASSETS,
  fetchImpl = globalThis.fetch,
  cacheStorage = globalThis.caches,
  onProgress = () => undefined,
  idleTimeoutMs = 45000,
} = {}) {
  const totalBytes = assets.reduce((sum, a) => sum + (a.size || 0), 0);
  const loadedById = new Map(assets.map((a) => [a.id, 0]));
  const fromCache = [];
  let cache = null;
  try {
    cache = cacheStorage ? await cacheStorage.open(POSE_CACHE_NAME) : null;
  } catch {
    cache = null; // Cache Storage unavailable (private mode): still download.
  }

  const report = () => {
    const loadedBytes = [...loadedById.values()].reduce((s, n) => s + n, 0);
    onProgress({
      loadedBytes,
      totalBytes,
      percent: totalBytes > 0 ? Math.min(100, Math.floor((loadedBytes / totalBytes) * 100)) : 0,
    });
  };
  report();

  const downloadOne = async (asset) => {
    let response = null;
    let cached = false;
    if (cache) {
      try {
        response = await cache.match(asset.url);
        cached = !!response;
      } catch {
        response = null;
      }
    }
    if (cached) fromCache.push(asset.id);

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    let idleTimer = null;
    const armIdle = () => {
      if (!controller || idleTimeoutMs <= 0) return;
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => controller.abort(new PoseTimeoutError("pose asset download stalled")), idleTimeoutMs);
    };
    const disarmIdle = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = null;
    };

    let cachePut = null;
    try {
      if (!response) {
        armIdle();
        response = await fetchImpl(asset.url, controller ? { signal: controller.signal } : undefined);
        if (!response || !response.ok) {
          throw new Error(`pose asset ${asset.id} failed: HTTP ${response ? response.status : "no response"}`);
        }
        if (cache) {
          // Store a clone while we stream the original for progress.
          try {
            cachePut = cache.put(asset.url, response.clone()).catch(() => undefined);
          } catch {
            cachePut = null;
          }
        }
      }

      // Cached non-retained assets (wasm) need no re-read: trust the
      // immutable versioned size and count them complete immediately.
      if (cached && !asset.retain) {
        loadedById.set(asset.id, asset.size || 0);
        report();
        try { await response.body?.cancel?.(); } catch { /* ignore */ }
        return null;
      }

      const chunks = asset.retain ? [] : null;
      let received = 0;
      if (response.body && typeof response.body.getReader === "function") {
        const reader = response.body.getReader();
        for (;;) {
          armIdle();
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            received += value.byteLength;
            if (chunks) chunks.push(value);
            loadedById.set(asset.id, Math.min(received, asset.size || received));
            report();
          }
        }
      } else {
        armIdle();
        const buffer = new Uint8Array(await response.arrayBuffer());
        received = buffer.byteLength;
        if (chunks) chunks.push(buffer);
        loadedById.set(asset.id, Math.min(received, asset.size || received));
        report();
      }
      disarmIdle();

      if (asset.size && received < asset.size * 0.9) {
        // Truncated body: do not leave a poisoned copy in the cache.
        if (cache) {
          try { await cache.delete(asset.url); } catch { /* ignore */ }
        }
        throw new Error(`pose asset ${asset.id} incomplete: ${received}/${asset.size} bytes`);
      }
      loadedById.set(asset.id, asset.size || received);
      report();
      if (cachePut) await cachePut;
      return chunks ? concatChunks(chunks, received) : null;
    } catch (err) {
      disarmIdle();
      if (cachePut) await cachePut.catch(() => undefined);
      // A stalled/failed asset must not stay half-cached.
      if (!cached && cache) {
        try { await cache.delete(asset.url); } catch { /* ignore */ }
      }
      throw err;
    }
  };

  const results = await Promise.allSettled(assets.map(downloadOne));
  const failure = results.find((r) => r.status === "rejected");
  if (failure) throw failure.reason;
  const modelIndex = assets.findIndex((a) => a.retain);
  return {
    modelBuffer: modelIndex >= 0 ? results[modelIndex].value : null,
    fromCache,
    totalBytes,
  };
}

/**
 * Singleton loader with observable state. `download(onProgress)` returns
 * the model buffer; `create(modelBuffer)` builds the landmarker.
 * A timeout does NOT discard the in-flight work: the next load() call
 * reattaches to it. A real failure clears the work so retry starts again
 * (with finished assets still in persistent cache).
 */
export function createPoseLoader({
  download,
  create,
  createTimeoutMs = 120000,
  now = () => Date.now(),
} = {}) {
  let state = {
    phase: "idle", // idle | downloading | compiling | ready | error
    percent: 0,
    loadedBytes: 0,
    totalBytes: 0,
    startedAt: null,
    error: null,
  };
  const listeners = new Set();
  let workPromise = null;
  let readyValue = null;

  const setState = (patch) => {
    state = { ...state, ...patch };
    for (const listener of listeners) {
      try { listener(state); } catch { /* ignore */ }
    }
  };

  const startWork = () => {
    setState({ phase: "downloading", percent: 0, loadedBytes: 0, error: null, startedAt: now() });
    const work = (async () => {
      const { modelBuffer } = await download((p) => {
        setState({
          phase: "downloading",
          loadedBytes: p.loadedBytes,
          totalBytes: p.totalBytes,
          // Download is 0-90% of the journey; compiling is the rest.
          percent: Math.min(90, Math.floor(p.percent * 0.9)),
        });
      });
      setState({ phase: "compiling", percent: Math.max(state.percent, 90) });
      const value = await create(modelBuffer);
      readyValue = value;
      setState({ phase: "ready", percent: 100, error: null });
      return value;
    })();
    const tracked = work.catch((err) => {
      if (workPromise === tracked) workPromise = null;
      setState({ phase: "error", error: err });
      throw err;
    });
    workPromise = tracked;
    // Prevent unhandled rejection when a preload fails with nobody waiting.
    workPromise.catch(() => undefined);
    return workPromise;
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    load() {
      if (readyValue) return Promise.resolve(readyValue);
      const work = workPromise ?? startWork();
      if (!createTimeoutMs || createTimeoutMs <= 0) return work;
      // Race only the *waiting*, never the work itself: on timeout the
      // download/compile keeps going and a retry reattaches to it.
      return Promise.race([
        work,
        new Promise((_, reject) =>
          setTimeout(() => reject(new PoseTimeoutError()), createTimeoutMs),
        ),
      ]);
    },
    // Fire-and-forget preload from home/sports; failures surface later
    // in the stage with a real retry, never as an unhandled rejection.
    preload() {
      if (readyValue || workPromise) return;
      startWork();
    },
  };
}
