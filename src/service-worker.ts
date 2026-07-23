/// <reference lib="webworker" />

import { build, files, version } from '$service-worker';

const worker = self as unknown as ServiceWorkerGlobalScope;
const cacheName = `podstack-${version}`;
const appShell = [...build, ...files];
const appShellPaths = new Set(appShell);

worker.addEventListener('install', (event) => {
	event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(appShell)));
});

worker.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key !== cacheName).map((key) => caches.delete(key)))
			)
			.then(() => worker.clients.claim())
	);
});

worker.addEventListener('fetch', (event) => {
	if (event.request.method !== 'GET') return;

	const url = new URL(event.request.url);
	if (url.origin !== worker.location.origin) return;

	// Documents must prefer the network so a new deployment cannot hydrate stale HTML.
	// A cached document remains available only as an offline fallback.
	if (event.request.mode === 'navigate') {
		event.respondWith(
			fetch(event.request)
				.then((response) => {
					if (response.ok) {
						const copy = response.clone();
						void caches.open(cacheName).then((cache) => cache.put(event.request, copy));
					}
					return response;
				})
				.catch(async () => (await caches.match(event.request)) ?? Response.error())
		);
		return;
	}

	// Only hashed production assets and declared static files are safe for cache-first use.
	// In particular, never intercept Vite source modules or HMR requests during development.
	if (!appShellPaths.has(url.pathname)) return;

	event.respondWith(caches.match(event.request).then((cached) => cached ?? fetch(event.request)));
});
