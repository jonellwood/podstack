import type { PodcastSearchResult } from '$lib/domain/discovery/podcast-index';

export async function searchPodcasts(query: string): Promise<PodcastSearchResult[]> {
	const response = await fetch(`/api/podcast-search?q=${encodeURIComponent(query.trim())}`);
	const body = (await response.json().catch(() => undefined)) as
		{ results?: PodcastSearchResult[]; message?: string } | undefined;
	if (!response.ok) {
		throw new Error(body?.message ?? 'Podcast search failed.');
	}
	return body?.results ?? [];
}
