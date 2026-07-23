export interface PodcastSearchResult {
	id: number;
	title: string;
	author: string;
	description: string;
	feedUrl: string;
	websiteUrl?: string;
	artworkUrl?: string;
	language?: string;
	episodeCount?: number;
	explicit: boolean;
}

interface PodcastIndexFeed {
	id?: unknown;
	title?: unknown;
	author?: unknown;
	ownerName?: unknown;
	description?: unknown;
	url?: unknown;
	originalUrl?: unknown;
	link?: unknown;
	image?: unknown;
	artwork?: unknown;
	language?: unknown;
	episodeCount?: unknown;
	explicit?: unknown;
	dead?: unknown;
}

function text(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function publicHttpUrl(value: unknown): string | undefined {
	const candidate = text(value);
	if (!candidate) return undefined;
	try {
		const url = new URL(candidate);
		return ['http:', 'https:'].includes(url.protocol) ? url.toString() : undefined;
	} catch {
		return undefined;
	}
}

export function normalizePodcastIndexFeeds(value: unknown): PodcastSearchResult[] {
	if (!value || typeof value !== 'object') return [];
	const feeds = (value as { feeds?: unknown }).feeds;
	if (!Array.isArray(feeds)) return [];

	return feeds.flatMap((feed): PodcastSearchResult[] => {
		if (!feed || typeof feed !== 'object') return [];
		const source = feed as PodcastIndexFeed;
		const id = typeof source.id === 'number' ? source.id : Number(source.id);
		const title = text(source.title);
		const feedUrl = publicHttpUrl(source.url) ?? publicHttpUrl(source.originalUrl);
		if (!Number.isFinite(id) || !title || !feedUrl || Number(source.dead) === 1) return [];
		const episodeCount = Number(source.episodeCount);
		return [
			{
				id,
				title,
				author: text(source.author) ?? text(source.ownerName) ?? 'Unknown creator',
				description: text(source.description) ?? '',
				feedUrl,
				websiteUrl: publicHttpUrl(source.link),
				artworkUrl: publicHttpUrl(source.image) ?? publicHttpUrl(source.artwork),
				language: text(source.language),
				episodeCount: Number.isFinite(episodeCount) && episodeCount >= 0 ? episodeCount : undefined,
				explicit: source.explicit === true || Number(source.explicit) === 1
			}
		];
	});
}
