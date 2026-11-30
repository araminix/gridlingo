// Gridlingo's service worker: keeps the site in the browser so that lessons open with no connection.
//
// - A page (a navigation) is fetched from the network first, so a new version of the site is seen as soon as there is a
//   connection; without one, the copy kept here is shown, and for a page never opened the home page's, which draws any
//   address of the site.
// - Every other file is taken from the copy kept here when there is one (their names change when their content does),
//   and from the network otherwise.
// - The app says which files to keep for the reader's language ("keep"), and which files the current version has at all:
//   what is no longer among them is dropped.

const CACHE = "gridlingo-v1";
const scope = self.registration.scope;
const absolute = (file) => new URL(file, scope).href;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

async function keep(files, all) {
    const cache = await caches.open(CACHE);
    const have = new Set((await cache.keys()).map((request) => request.url));
    let complete = true;
    await Promise.all(
        files.map(async (file) => {
            const url = absolute(file);
            // The home page is fetched again each time: it names the current files
            if (have.has(url) && url !== scope) return;
            try {
                const response = await fetch(url, { cache: "no-cache" });
                if (response.ok) await cache.put(url, response);
                else complete = false;
            } catch {
                complete = false;
            }
        }),
    );
    if (complete) {
        const current = new Set(all.map(absolute));
        for (const request of await cache.keys()) if (!current.has(request.url)) await cache.delete(request);
    }
    return complete;
}

self.addEventListener("message", (event) => {
    const { type, files, all, lang } = event.data ?? {};
    if (type !== "keep" || !Array.isArray(files) || !Array.isArray(all)) return;
    event.waitUntil(keep(files, all).then((complete) => event.source?.postMessage({ type: "kept", complete, lang })));
});

self.addEventListener("fetch", (event) => {
    const { request } = event;
    if (request.method !== "GET" || !request.url.startsWith(scope)) return;
    if (request.mode === "navigate") {
        event.respondWith(
            fetch(request).catch(async () => {
                const cache = await caches.open(CACHE);
                return (await cache.match(request, { ignoreSearch: true, ignoreVary: true })) ?? (await cache.match(scope, { ignoreVary: true })) ?? Response.error();
            }),
        );
        return;
    }
    // Whatever headers the copy was fetched with (a server may answer "Vary: Origin"): the address alone names a file
    event.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(request, { ignoreVary: true })) ?? fetch(request)));
});
