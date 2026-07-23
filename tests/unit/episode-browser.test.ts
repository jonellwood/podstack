import { describe, expect, it } from 'vitest';
import {
	filterEpisodes,
	isEpisodeEligible,
	type EpisodeBrowserOptions
} from '../../src/lib/domain/library/episode-browser';
import type { Episode, EpisodeState, Subscription } from '../../src/lib/types/domain';

const now = '2026-01-01T00:00:00.000Z';
const episodes: Episode[] = [
	{
		id: 'a',
		podcastId: 'podcast',
		identityKey: 'a',
		title: 'Alpha begins',
		descriptionHtml: '',
		publishedAt: '2025-01-01T00:00:00.000Z',
		enclosureUrl: 'https://example.com/a.mp3',
		episodeType: 'full',
		createdAt: now,
		updatedAt: now
	},
	{
		id: 'b',
		podcastId: 'podcast',
		identityKey: 'b',
		title: 'Bonus interlude',
		descriptionHtml: '',
		publishedAt: '2025-01-02T00:00:00.000Z',
		enclosureUrl: 'https://example.com/b.mp3',
		episodeType: 'bonus',
		createdAt: now,
		updatedAt: now
	},
	{
		id: 'c',
		podcastId: 'podcast',
		identityKey: 'c',
		title: 'Closing chapter',
		descriptionHtml: '',
		publishedAt: '2025-01-03T00:00:00.000Z',
		enclosureUrl: 'https://example.com/c.mp3',
		episodeType: 'full',
		createdAt: now,
		updatedAt: now
	}
];

const subscription: Subscription = {
	id: 'subscription',
	podcastId: 'podcast',
	mode: 'binge',
	status: 'active',
	startEpisodeId: 'b',
	startPublishedAt: episodes[1].publishedAt,
	playbackSpeed: 1,
	skipIntroSeconds: 0,
	skipOutroSeconds: 0,
	completionPercent: 0.9,
	includeTrailers: false,
	includeBonus: false,
	postCatchUpMode: 'ask',
	accumulationRule: 'manual',
	accumulationValue: 3,
	createdAt: now,
	updatedAt: now
};

const playedState: EpisodeState = {
	episodeId: 'c',
	progressSeconds: 100,
	played: true,
	excluded: false,
	updatedAt: now
};

describe('episode browser', () => {
	it('searches, filters played state, and sorts newest first', () => {
		const options: EpisodeBrowserOptions = {
			query: 'chapter',
			played: 'played',
			sort: 'newest'
		};
		expect(filterEpisodes(episodes, new Map([['c', playedState]]), options)).toEqual([episodes[2]]);
	});

	it('does not mutate the input order', () => {
		filterEpisodes(episodes, new Map(), { query: '', played: 'all', sort: 'newest' });
		expect(episodes.map((episode) => episode.id)).toEqual(['a', 'b', 'c']);
	});
});

describe('binge eligibility', () => {
	it('excludes episodes before the start boundary and disabled bonus types', () => {
		expect(isEpisodeEligible(episodes[0], subscription)).toBe(false);
		expect(isEpisodeEligible(episodes[1], subscription)).toBe(false);
	});

	it('excludes played episodes and includes eligible unplayed episodes', () => {
		expect(isEpisodeEligible(episodes[2], subscription, playedState)).toBe(false);
		expect(isEpisodeEligible(episodes[2], subscription)).toBe(true);
	});
});
