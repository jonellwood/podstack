import { createHash } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { normalizePodcastIndexFeeds } from '$lib/domain/discovery/podcast-index';

const API_URL = 'https://api.podcastindex.org/api/1.0/search/byterm';

export class PodcastIndexConfigurationError extends Error {}

export function createPodcastIndexAuthorization(
	apiKey: string,
	apiSecret: string,
	authDate: string
): string {
	return createHash('sha1').update(`${apiKey}${apiSecret}${authDate}`).digest('hex');
}

export async function searchPodcastIndex(query: string, requestFetch = fetch) {
	const apiKey = env.PODCAST_INDEX_API_KEY;
	const apiSecret = env.PODCAST_INDEX_API_SECRET;
	if (!apiKey || !apiSecret) {
		throw new PodcastIndexConfigurationError(
			'Podcast search is not configured on this deployment.'
		);
	}

	const authDate = Math.floor(Date.now() / 1000).toString();
	const authorization = createPodcastIndexAuthorization(apiKey, apiSecret, authDate);
	const url = new URL(API_URL);
	url.searchParams.set('q', query);
	url.searchParams.set('max', '20');
	url.searchParams.set('clean', '1');

	const response = await requestFetch(url, {
		headers: {
			Accept: 'application/json',
			'User-Agent': 'Podstack/0.1',
			'X-Auth-Date': authDate,
			'X-Auth-Key': apiKey,
			Authorization: authorization
		},
		signal: AbortSignal.timeout(8_000)
	});
	if (!response.ok) {
		throw new Error(
			response.status === 401
				? 'Podcast Index rejected the configured credentials.'
				: `Podcast Index returned status ${response.status}.`
		);
	}
	return normalizePodcastIndexFeeds(await response.json());
}
