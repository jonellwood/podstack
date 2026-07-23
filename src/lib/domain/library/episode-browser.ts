import type { Episode, EpisodeState, Subscription } from '$lib/types/domain';

export type PlayedFilter = 'all' | 'unplayed' | 'played';
export type EpisodeSort = 'oldest' | 'newest';

export interface EpisodeBrowserOptions {
	query: string;
	played: PlayedFilter;
	sort: EpisodeSort;
}

export function isEpisodeAfterStart(episode: Episode, subscription: Subscription): boolean {
	if (!subscription.startPublishedAt) return true;
	if (episode.publishedAt > subscription.startPublishedAt) return true;
	if (episode.publishedAt < subscription.startPublishedAt) return false;
	return !subscription.startEpisodeId || episode.id >= subscription.startEpisodeId;
}

export function isEpisodeEligible(
	episode: Episode,
	subscription: Subscription,
	state?: EpisodeState
): boolean {
	if (!isEpisodeAfterStart(episode, subscription) || state?.excluded || state?.played) return false;
	if (episode.episodeType === 'trailer' && !subscription.includeTrailers) return false;
	if (episode.episodeType === 'bonus' && !subscription.includeBonus) return false;
	return true;
}

export function filterEpisodes(
	episodes: Episode[],
	states: ReadonlyMap<string, EpisodeState>,
	options: EpisodeBrowserOptions
): Episode[] {
	const query = options.query.trim().toLocaleLowerCase();
	const direction = options.sort === 'oldest' ? 1 : -1;

	return episodes
		.filter((episode) => {
			const state = states.get(episode.id);
			if (options.played === 'played' && !state?.played) return false;
			if (options.played === 'unplayed' && state?.played) return false;
			if (query && !episode.title.toLocaleLowerCase().includes(query)) return false;
			return true;
		})
		.toSorted(
			(a, b) =>
				direction *
				(new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime() ||
					a.identityKey.localeCompare(b.identityKey))
		);
}
