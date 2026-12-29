// NIVALIA service worker: app shell cache so Android can install the PWA.
// Network-first for pages/API so training data is never stale. The pose
// model + wasm are immutable versioned files in their OWN persistent
// cache: shell updates must never evict them, or the ~20 MB tracking
// coach would re-download after every deploy.
const CACHE = "nivalia-v3";
const POSE_CACHE = "nivalia-pose-v1";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["./", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== POSE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.pathname.includes("/api/")) return;
  const isModelAsset =
    (url.hostname === "cdn.jsdelivr.net" && url.pathname.includes("@mediapipe/tasks-vision")) ||
    (url.hostname === "storage.googleapis.com" && url.pathname.includes("pose_landmarker"));
  if (isModelAsset) {
    e.respondWith(
      caches.open(POSE_CACHE).then((cache) =>
        cache.match(e.request).then((hit) =>
          hit ||
          fetch(e.request).then((res) => {
            if (res.ok) cache.put(e.request, res.clone()).catch(() => undefined);
            return res;
          })
        )
      )
    );
    return;
  }
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok && url.origin === self.location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => undefined);
      }
      return res;
    }).catch(() => caches.match(e.request).then((hit) => hit || caches.match("./")))
  );
});
