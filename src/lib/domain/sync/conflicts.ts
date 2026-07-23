import type { EpisodeState } from '$lib/types/domain';

export function newestByTimestamp<T extends { updatedAt: string }>(local: T, remote: T): T {
	return new Date(remote.updatedAt).getTime() > new Date(local.updatedAt).getTime()
		? remote
		: local;
}

export function mergeEpisodeProgress(local: EpisodeState, remote: EpisodeState): EpisodeState {
	const newest = newestByTimestamp(local, remote);
	const played = local.played || remote.played;
	const progressSeconds = played
		? Math.max(local.progressSeconds, remote.progressSeconds)
		: Math.max(local.progressSeconds, remote.progressSeconds);
	const completedAt = [local.completedAt, remote.completedAt]
		.filter((value): value is string => value !== undefined)
		.toSorted()
		.at(-1);

	return {
		...newest,
		episodeId: local.episodeId,
		progressSeconds,
		durationSecondsObserved: Math.max(
			local.durationSecondsObserved ?? 0,
			remote.durationSecondsObserved ?? 0
		),
		played,
		completedAt: played ? completedAt : undefined,
		excluded: newest.excluded,
		starred: local.starred || remote.starred,
		downloaded: local.downloaded || remote.downloaded,
		lastPlayedAt: [local.lastPlayedAt, remote.lastPlayedAt]
			.filter((value): value is string => value !== undefined)
			.toSorted()
			.at(-1),
		updatedAt:
			new Date(remote.updatedAt).getTime() > new Date(local.updatedAt).getTime()
				? remote.updatedAt
				: local.updatedAt
	};
}
