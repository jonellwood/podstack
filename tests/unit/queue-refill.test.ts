import { describe, expect, it } from 'vitest';
import { selectQueueRefill, type RefillCandidate } from '../../src/lib/domain/queue/refill';

const episodes: RefillCandidate[] = [
	{ episodeId: 'newest', publishedAt: '2026-03-03T12:00:00Z', completed: false, excluded: false },
	{ episodeId: 'oldest', publishedAt: '2026-01-01T12:00:00Z', completed: false, excluded: false },
	{ episodeId: 'played', publishedAt: '2026-01-02T12:00:00Z', completed: true, excluded: false },
	{ episodeId: 'excluded', publishedAt: '2026-01-03T12:00:00Z', completed: false, excluded: true },
	{ episodeId: 'middle', publishedAt: '2026-02-02T12:00:00Z', completed: false, excluded: false }
];

describe('selectQueueRefill', () => {
	it('selects eligible episodes oldest first', () => {
		expect(selectQueueRefill(episodes, new Set(), 2)).toEqual(['oldest', 'middle']);
	});

	it('does not duplicate already queued episodes', () => {
		expect(selectQueueRefill(episodes, new Set(['oldest']), 2)).toEqual(['middle', 'newest']);
	});

	it('returns no candidates when lookahead is disabled', () => {
		expect(selectQueueRefill(episodes, new Set(), 0)).toEqual([]);
	});

	it('selects newest first for current shows', () => {
		expect(selectQueueRefill(episodes, new Set(), 2, 'current')).toEqual(['newest', 'middle']);
	});
});
