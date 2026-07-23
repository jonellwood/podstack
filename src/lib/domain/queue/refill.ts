export interface RefillCandidate {
	episodeId: string;
	publishedAt: string;
	completed: boolean;
	excluded: boolean;
}

export type RefillMode = 'binge' | 'current';

export function selectQueueRefill(
	candidates: RefillCandidate[],
	queuedEpisodeIds: ReadonlySet<string>,
	lookahead: number,
	mode: RefillMode = 'binge'
): string[] {
	if (lookahead <= 0) return [];
	const direction = mode === 'binge' ? 1 : -1;

	return candidates
		.filter(
			(candidate) =>
				!candidate.completed && !candidate.excluded && !queuedEpisodeIds.has(candidate.episodeId)
		)
		.toSorted(
			(a, b) =>
				direction *
				(new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime() ||
					a.episodeId.localeCompare(b.episodeId))
		)
		.slice(0, lookahead)
		.map((candidate) => candidate.episodeId);
}
