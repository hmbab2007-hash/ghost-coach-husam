import test from "node:test";
import assert from "node:assert/strict";
import { createPoseLoader, downloadPoseAssets, PoseTimeoutError } from "../src/poseLoader.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function streamResponse(bytes, chunkSize = 4, delayMs = 0) {
  let offset = 0;
  return {
    ok: true,
    status: 200,
    clone() { return streamResponse(bytes, chunkSize, 0); },
    body: {
      getReader() {
        return {
          async read() {
            if (delayMs) await sleep(delayMs);
            if (offset >= bytes.length) return { done: true, value: undefined };
            const value = bytes.slice(offset, offset + chunkSize);
            offset += value.length;
            return { done: false, value };
          },
        };
      },
      async cancel() {},
    },
    async arrayBuffer() { return bytes.buffer; },
  };
}

function fakeCacheStorage() {
  const store = new Map();
  return {
    store,
    async open() {
      return {
        async match(url) { return store.get(url) ?? undefined; },
        async put(url, res) { store.set(url, res); },
        async delete(url) { return store.delete(url); },
      };
    },
  };
}

const ASSETS = [
  { id: "wasm", url: "https://cdn.example/wasm.wasm", size: 12, retain: false },
  { id: "model", url: "https://cdn.example/model.task", size: 8, retain: true },
];

test("slow download reports real byte progress and returns model bytes", async () => {
  const percents = [];
  const fetchImpl = async (url) =>
    streamResponse(new Uint8Array(url.endsWith("wasm") ? 12 : 8).fill(7), 4, 5);
  const { modelBuffer, totalBytes } = await downloadPoseAssets({
    assets: ASSETS,
    fetchImpl,
    cacheStorage: fakeCacheStorage(),
    onProgress: (p) => percents.push(p.percent),
  });
  assert.equal(totalBytes, 20);
  assert.equal(modelBuffer.length, 8);
  assert.ok(percents.length > 2, "progress updates during download");
  assert.equal(percents.at(-1), 100);
  assert.ok(percents.some((p) => p > 0 && p < 100), "intermediate real progress");
});

test("failed asset keeps finished assets cached; retry downloads only missing", async () => {
  const cacheStorage = fakeCacheStorage();
  const fetched = [];
  let modelFails = true;
  const fetchImpl = async (url) => {
    fetched.push(url);
    if (url.endsWith("model.task") && modelFails) throw new Error("network down");
    return streamResponse(new Uint8Array(url.endsWith("wasm") ? 12 : 8).fill(3), 12);
  };
  await assert.rejects(
    downloadPoseAssets({ assets: ASSETS, fetchImpl, cacheStorage }),
    /network down/,
  );
  assert.ok(cacheStorage.store.has(ASSETS[0].url), "wasm stayed cached after failure");
  assert.ok(!cacheStorage.store.has(ASSETS[1].url), "failed model not cached");

  fetched.length = 0;
  modelFails = false;
  const { modelBuffer, fromCache } = await downloadPoseAssets({
    assets: ASSETS,
    fetchImpl,
    cacheStorage,
  });
  assert.deepEqual(fetched, [ASSETS[1].url], "retry fetched only the missing model");
  assert.deepEqual(fromCache, ["wasm"]);
  assert.equal(modelBuffer.length, 8);
});

test("second visit reads everything from persistent cache, zero network", async () => {
  const cacheStorage = fakeCacheStorage();
  const fetchImpl = async (url) =>
    streamResponse(new Uint8Array(url.endsWith("wasm") ? 12 : 8).fill(5), 12);
  await downloadPoseAssets({ assets: ASSETS, fetchImpl, cacheStorage });
  let networkCalls = 0;
  const { fromCache } = await downloadPoseAssets({
    assets: ASSETS,
    fetchImpl: async () => { networkCalls += 1; throw new Error("should not fetch"); },
    cacheStorage,
  });
  assert.equal(networkCalls, 0);
  assert.deepEqual(fromCache.sort(), ["model", "wasm"]);
});

test("compile timeout keeps work alive; retry reattaches without recompiling", async () => {
  let createCalls = 0;
  const loader = createPoseLoader({
    download: async (onProgress) => {
      onProgress({ loadedBytes: 10, totalBytes: 10, percent: 100 });
      return { modelBuffer: new Uint8Array(3) };
    },
    create: async () => {
      createCalls += 1;
      await sleep(25);
      return { landmarker: true };
    },
    createTimeoutMs: 15,
  });
  await assert.rejects(loader.load(), PoseTimeoutError);
  assert.equal(loader.getState().phase, "compiling", "work still running after timeout");
  const value = await loader.load(); // reattaches, longer wait this time via same work
  assert.deepEqual(value, { landmarker: true });
  assert.equal(createCalls, 1, "no second competing compile");
  assert.equal(loader.getState().phase, "ready");
  assert.equal(loader.getState().percent, 100);
});

test("real failure clears work; retry downloads from cache and recreates", async () => {
  let downloads = 0;
  let creates = 0;
  const loader = createPoseLoader({
    download: async () => {
      downloads += 1;
      return { modelBuffer: new Uint8Array(3) };
    },
    create: async () => {
      creates += 1;
      if (creates === 1) throw new Error("compile failed");
      return { ok: true };
    },
    createTimeoutMs: 5000,
  });
  await assert.rejects(loader.load(), /compile failed/);
  assert.equal(loader.getState().phase, "error");
  assert.deepEqual(await loader.load(), { ok: true });
  assert.equal(downloads, 2, "retry re-runs download step (assets come from cache)");
  assert.equal(creates, 2);
});

test("preload is singleton and failure never becomes unhandled rejection", async () => {
  let downloads = 0;
  const loader = createPoseLoader({
    download: async () => {
      downloads += 1;
      await sleep(10);
      throw new Error("offline");
    },
    create: async () => ({}),
    createTimeoutMs: 5000,
  });
  loader.preload();
  loader.preload();
  loader.preload();
  await sleep(30);
  assert.equal(downloads, 1);
  assert.equal(loader.getState().phase, "error");
});
