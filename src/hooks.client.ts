import { dev } from '$app/environment';

export async function init(): Promise<void> {
	if (!dev || !('serviceWorker' in navigator)) return;

	const registrations = await navigator.serviceWorker.getRegistrations();
	await Promise.all(registrations.map((registration) => registration.unregister()));

	const cacheKeys = await caches.keys();
	await Promise.all(
		cacheKeys.filter((key) => key.startsWith('podstack-')).map((key) => caches.delete(key))
	);
}
