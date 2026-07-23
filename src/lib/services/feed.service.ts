import type { ParsedFeed } from '$lib/domain/feeds/parser';
import { normalizeFeedUrl } from '$lib/domain/feeds/identity';
import { parseFeed } from '$lib/domain/feeds/parser';

interface FeedDocument {
	xml: string;
	resolvedUrl: string;
}

async function fetchWithTimeout(url: string, timeoutMs = 12_000): Promise<Response> {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), timeoutMs);
	try {
		return await fetch(url, {
			signal: controller.signal,
			headers: { Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.1' }
		});
	} finally {
		clearTimeout(timeout);
	}
}

async function readResponse(response: Response): Promise<FeedDocument> {
	if (!response.ok) throw new Error(`Feed request failed with status ${response.status}.`);
	const xml = await response.text();
	if (xml.length > 10_000_000) throw new Error('This feed is too large to import safely.');
	return {
		xml,
		resolvedUrl: response.headers.get('x-podstack-final-url') ?? response.url
	};
}

export async function fetchFeedDocument(feedUrl: string): Promise<FeedDocument> {
	const normalizedUrl = normalizeFeedUrl(feedUrl);

	try {
		return await readResponse(await fetchWithTimeout(normalizedUrl));
	} catch (directError) {
		try {
			const proxyUrl = `/api/feed?url=${encodeURIComponent(normalizedUrl)}`;
			return await readResponse(await fetchWithTimeout(proxyUrl));
		} catch (proxyError) {
			const message =
				proxyError instanceof Error ? proxyError.message : 'The feed could not be fetched.';
			throw new Error(message, { cause: directError });
		}
	}
}

export async function loadFeed(feedUrl: string): Promise<ParsedFeed> {
	const normalizedUrl = normalizeFeedUrl(feedUrl);
	const document = await fetchFeedDocument(normalizedUrl);
	return parseFeed(document.xml, normalizedUrl, document.resolvedUrl);
}
