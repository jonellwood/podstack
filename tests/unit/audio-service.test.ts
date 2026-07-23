import 'fake-indexeddb/auto';
import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../src/lib/db/dexie';
import { AudioService } from '../../src/lib/services/audio.service';
import { playerState } from '../../src/lib/stores/player.store';
import type { Episode, Podcast, Subscription } from '../../src/lib/types/domain';

const now = '2026-01-01T00:00:00.000Z';
const podcast: Podcast = {
	id: 'podcast',
	feedUrl: 'https://example.com/feed.xml',
	resolvedFeedUrl: 'https://example.com/feed.xml',
	title: 'Test Show',
	author: 'Test Studio',
	description: '',
	lastRefreshedAt: now,
	createdAt: now,
	updatedAt: now
};
const episodes: Episode[] = [
	{
		id: 'episode-1',
		podcastId: podcast.id,
		identityKey: 'one',
		title: 'First',
		descriptionHtml: '',
		publishedAt: '2025-01-01T00:00:00.000Z',
		durationSeconds: 100,
		enclosureUrl: 'https://example.com/one.mp3',
		episodeType: 'full',
		createdAt: now,
		updatedAt: now
	},
	{
		id: 'episode-2',
		podcastId: podcast.id,
		identityKey: 'two',
		title: 'Second',
		descriptionHtml: '',
		publishedAt: '2025-01-02T00:00:00.000Z',
		durationSeconds: 120,
		enclosureUrl: 'https://example.com/two.mp3',
		episodeType: 'full',
		createdAt: now,
		updatedAt: now
	}
];
const subscription: Subscription = {
	id: 'subscription',
	podcastId: podcast.id,
	mode: 'binge',
	status: 'active',
	startEpisodeId: episodes[0].id,
	startPublishedAt: episodes[0].publishedAt,
	playbackSpeed: 1.25,
	skipIntroSeconds: 30,
	skipOutroSeconds: 0,
	completionPercent: 0.9,
	includeTrailers: false,
	includeBonus: true,
	postCatchUpMode: 'ask',
	accumulationRule: 'manual',
	accumulationValue: 3,
	createdAt: now,
	updatedAt: now
};

function mockAudio(): HTMLAudioElement {
	const audio = document.createElement('audio');
	let paused = true;
	Object.defineProperty(audio, 'paused', { get: () => paused });
	Object.defineProperty(audio, 'duration', { value: 100, writable: true });
	audio.load = vi.fn();
	audio.play = vi.fn(async () => {
		paused = false;
		audio.dispatchEvent(new Event('playing'));
	});
	audio.pause = vi.fn(() => {
		paused = true;
		audio.dispatchEvent(new Event('pause'));
	});
	return audio;
}

async function settle(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 10));
}

describe.sequential('AudioService', () => {
	beforeEach(async () => {
		await db.delete();
		await db.open();
		await db.podcasts.put(podcast);
		await db.episodes.bulkPut(episodes);
		await db.subscriptions.put(subscription);
	});

	afterEach(async () => {
		await db.delete();
	});

	it('applies intro skip and persists progress on pause', async () => {
		const service = new AudioService();
		const audio = mockAudio();
		service.attach(audio);
		await service.loadEpisode(episodes[0].id, false);
		audio.dispatchEvent(new Event('loadedmetadata'));
		expect(audio.currentTime).toBe(30);
		expect(audio.playbackRate).toBe(1.25);

		audio.currentTime = 50;
		audio.dispatchEvent(new Event('timeupdate'));
		audio.pause();
		await settle();

		const state = await db.episodeStates.get(episodes[0].id);
		expect(state?.progressSeconds).toBe(50);
		expect(state?.played).toBe(false);
	});

	it('marks completion and loads the next eligible episode', async () => {
		const service = new AudioService();
		const audio = mockAudio();
		service.attach(audio);
		await service.loadEpisode(episodes[0].id, false);
		audio.currentTime = 100;
		audio.dispatchEvent(new Event('ended'));

		await vi.waitFor(async () => {
			expect((await db.episodeStates.get(episodes[0].id))?.played).toBe(true);
			expect(get(playerState).episode?.id).toBe(episodes[1].id);
		});
	});
});
