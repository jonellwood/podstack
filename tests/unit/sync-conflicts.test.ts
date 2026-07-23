import { describe, expect, it } from 'vitest';
import { mergeEpisodeProgress, newestByTimestamp } from '$lib/domain/sync/conflicts';
import type { EpisodeState } from '$lib/types/domain';

function state(overrides: Partial<EpisodeState>): EpisodeState {
	return {
		episodeId: 'episode-1',
		progressSeconds: 0,
		played: false,
		excluded: false,
		updatedAt: '2026-07-23T12:00:00.000Z',
		...overrides
	};
}

describe('sync conflict rules', () => {
	it('uses last-write-wins for ordinary timestamped records', () => {
		const local = { value: 'local', updatedAt: '2026-07-23T12:00:00.000Z' };
		const remote = { value: 'remote', updatedAt: '2026-07-23T12:01:00.000Z' };
		expect(newestByTimestamp(local, remote)).toBe(remote);
	});

	it('does not move progress backward when a newer device is stale', () => {
		const local = state({
			progressSeconds: 900,
			updatedAt: '2026-07-23T12:00:00.000Z'
		});
		const remote = state({
			progressSeconds: 300,
			updatedAt: '2026-07-23T13:00:00.000Z'
		});
		expect(mergeEpisodeProgress(local, remote).progressSeconds).toBe(900);
	});

	it('keeps completion monotonic across devices', () => {
		const local = state({
			progressSeconds: 1800,
			played: true,
			completedAt: '2026-07-23T12:30:00.000Z'
		});
		const remote = state({
			progressSeconds: 200,
			updatedAt: '2026-07-23T13:00:00.000Z'
		});
		const merged = mergeEpisodeProgress(local, remote);
		expect(merged.played).toBe(true);
		expect(merged.progressSeconds).toBe(1800);
		expect(merged.completedAt).toBe(local.completedAt);
	});
});
