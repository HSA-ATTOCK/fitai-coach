// Offline support. Only files that hold nothing personal are kept here: the
// app's code, the offline page and the app's empty pages. People's records are
// kept by lib/offline, and API answers are never kept.
const PAGES = "fitai-pages-v1";
const FILES = "fitai-files-v1";
const MAX_FILES = 300;
const OFFLINE = "/offline.html";
// These pages fill themselves with data in the browser.
const APP_PAGES = [
  "/dashboard",
  "/exercise",
  "/exercise/build",
  "/workout",
  "/food-history",
  "/progress",
  "/profile",
];
// Weak connections get the kept page after this time.
const PATIENCE = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((cache) => cache.add(new Request(OFFLINE, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("fitai-") && key !== PAGES && key !== FILES)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function keep(cacheName, key, response) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(key, response);

    if (cacheName === FILES) {
      const keys = await cache.keys();
      // The oldest files come first.
      await Promise.all(
        keys.slice(0, Math.max(0, keys.length - MAX_FILES)).map((old) => cache.delete(old)),
      );
    }
  } catch {
    // The device is out of space. The app still works online.
  }
}

async function page(event, url) {
  const isApp = APP_PAGES.includes(url.pathname);
  const network = fetch(event.request).then((response) => {
    if (isApp && response.ok && !response.redirected && response.type === "basic") {
      event.waitUntil(keep(PAGES, url.pathname, response.clone()));
    }
    return response;
  });
  // The kept page may be shown before this fails.
  network.catch(() => undefined);

  const saved = isApp && (await caches.match(url.pathname));

  try {
    if (!saved) return await network;
    if (!self.navigator.onLine) return saved;

    const late = new Promise((resolve) => setTimeout(() => resolve(saved), PATIENCE));
    return await Promise.race([network, late]);
  } catch {
    return saved || (await caches.match(OFFLINE)) || Response.error();
  }
}

async function file(event) {
  const saved = await caches.match(event.request);
  if (saved) return saved;

  const response = await fetch(event.request);
  if (response.ok && response.type === "basic") {
    event.waitUntil(keep(FILES, event.request, response.clone()));
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") event.respondWith(page(event, url));
  // Files whose names change whenever their content does.
  else if (url.pathname.startsWith("/_next/static/")) event.respondWith(file(event));
});

async function keepPage(path) {
  const response = await fetch(path, { credentials: "same-origin" });
  // A redirect means that nobody is logged in, or that the setup is not done.
  if (!response.ok || response.redirected) return;

  const html = await response.clone().text();
  await keep(PAGES, path, response);

  // The code that the page needs.
  const files = new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g));
  await Promise.all(
    [...files].map(async (name) => {
      if (await caches.match(name)) return;
      const file = await fetch(name);
      if (file.ok) await keep(FILES, name, file);
    }),
  );
}

// Sent after the app has opened, so that every page also opens offline.
self.addEventListener("message", (event) => {
  if (event.data !== "keep-pages") return;

  event.waitUntil(
    Promise.all(APP_PAGES.map((path) => keepPage(path).catch(() => undefined))),
  );
});
