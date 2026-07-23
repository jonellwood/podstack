export interface RefillCandidate {
	episodeId: string;
	publishedAt: string;
	completed: boolean;
	excluded: boolean;
}

export function selectQueueRefill(
	candidates: RefillCandidate[],
	queuedEpisodeIds: ReadonlySet<string>,
	lookahead: number
): string[] {
	if (lookahead <= 0) return [];

	return candidates
		.filter(
			(candidate) =>
				!candidate.completed && !candidate.excluded && !queuedEpisodeIds.has(candidate.episodeId)
		)
		.toSorted(
			(a, b) =>
				new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime() ||
				a.episodeId.localeCompare(b.episodeId)
		)
		.slice(0, lookahead)
		.map((candidate) => candidate.episodeId);
}
