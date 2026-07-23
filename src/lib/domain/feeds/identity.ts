export function normalizeFeedUrl(value: string): string {
	const url = new URL(value.trim());
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw new Error('Feed URLs must use HTTP or HTTPS.');
	}
	url.hash = '';
	return url.toString();
}

export function stableHash(value: string): string {
	let hash = 5381;
	for (let index = 0; index < value.length; index += 1) {
		hash = (hash * 33) ^ value.charCodeAt(index);
	}
	return (hash >>> 0).toString(36);
}

export function podcastIdForFeed(feedUrl: string): string {
	return `podcast_${stableHash(normalizeFeedUrl(feedUrl).toLowerCase())}`;
}

interface EpisodeIdentityInput {
	guid?: string;
	enclosureUrl: string;
	title: string;
	publishedAt: string;
}

export function episodeIdentity(input: EpisodeIdentityInput): string {
	const guid = input.guid?.trim();
	if (guid && guid.length >= 4) return `guid:${guid}`;

	const enclosure = input.enclosureUrl.trim().toLowerCase();
	const title = input.title.trim().replace(/\s+/g, ' ').toLowerCase();
	return `fallback:${stableHash(`${enclosure}|${title}|${input.publishedAt}`)}`;
}
