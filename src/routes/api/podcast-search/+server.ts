import { error, json } from '@sveltejs/kit';
import { PodcastIndexConfigurationError, searchPodcastIndex } from '$lib/server/podcast-index';
import type { PodcastSearchResult } from '$lib/domain/discovery/podcast-index';
import type { RequestHandler } from './$types';

const cache = new Map<string, { expiresAt: number; results: PodcastSearchResult[] }>();
const requests = new Map<string, number[]>();
const CACHE_MS = 5 * 60_000;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 30;

function enforceRateLimit(address: string): void {
	const now = Date.now();
	const recent = (requests.get(address) ?? []).filter((time) => now - time < RATE_WINDOW_MS);
	if (recent.length >= RATE_LIMIT) error(429, 'Too many searches. Give the tape deck a minute.');
	recent.push(now);
	requests.set(address, recent);
}

export const GET: RequestHandler = async ({ url, fetch, getClientAddress, setHeaders }) => {
	const query = (url.searchParams.get('q') ?? '').trim().replace(/\s+/g, ' ');
	if (query.length < 2) error(400, 'Enter at least two characters.');
	if (query.length > 100) error(400, 'Search terms must be 100 characters or fewer.');
	enforceRateLimit(getClientAddress());

	const cacheKey = query.toLocaleLowerCase();
	const cached = cache.get(cacheKey);
	if (cached && cached.expiresAt > Date.now()) {
		setHeaders({ 'cache-control': 'private, max-age=60', 'x-podstack-cache': 'hit' });
		return json({ results: cached.results });
	}

	try {
		const results = await searchPodcastIndex(query, fetch);
		cache.set(cacheKey, { expiresAt: Date.now() + CACHE_MS, results });
		if (cache.size > 100) cache.delete(cache.keys().next().value ?? '');
		setHeaders({ 'cache-control': 'private, max-age=60', 'x-podstack-cache': 'miss' });
		return json({ results });
	} catch (cause) {
		if (cause instanceof PodcastIndexConfigurationError) error(503, cause.message);
		error(
			502,
			cause instanceof Error && cause.name === 'TimeoutError'
				? 'Podcast Index search timed out.'
				: cause instanceof Error
					? cause.message
					: 'Podcast search failed.'
		);
	}
};
