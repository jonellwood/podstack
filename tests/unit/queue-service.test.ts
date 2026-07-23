import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/lib/db/dexie';
import {
	hydrateQueue,
	moveQueueItem,
	refillSubscriptionQueue
} from '../../src/lib/services/queue.service';
import type { Episode, Podcast, Subscription } from '../../src/lib/types/domain';

const now = '2026-01-01T00:00:00.000Z';
const podcast: Podcast = {
	id: 'queue-podcast',
	feedUrl: 'https://example.com/queue.xml',
	resolvedFeedUrl: 'https://example.com/queue.xml',
	title: 'Queue Show',
	author: 'Studio',
	description: '',
	lastRefreshedAt: now,
	createdAt: now,
	updatedAt: now
};
const subscription: Subscription = {
	id: 'queue-subscription',
	podcastId: podcast.id,
	mode: 'binge',
	status: 'active',
	startEpisodeId: 'queue-1',
	startPublishedAt: '2025-01-01T00:00:00.000Z',
	playbackSpeed: 1,
	skipIntroSeconds: 0,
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
const episodes: Episode[] = [1, 2, 3].map((number) => ({
	id: `queue-${number}`,
	podcastId: podcast.id,
	identityKey: `${number}`,
	title: `Episode ${number}`,
	descriptionHtml: '',
	publishedAt: `2025-01-0${number}T00:00:00.000Z`,
	enclosureUrl: `https://example.com/${number}.mp3`,
	episodeType: 'full',
	createdAt: now,
	updatedAt: now
}));

describe.sequential('persistent queue', () => {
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

	it('refills oldest first atomically without duplicates', async () => {
		await refillSubscriptionQueue(subscription.id, 2);
		await refillSubscriptionQueue(subscription.id, 2);
		const queue = await hydrateQueue();
		expect(queue.map((entry) => entry.episode.id)).toEqual(['queue-1', 'queue-2']);
		expect(queue.every((entry) => entry.item.source === 'binge-refill')).toBe(true);
	});

	it('persists manual reordering and locks the moved item', async () => {
		await refillSubscriptionQueue(subscription.id, 3);
		const before = await hydrateQueue();
		await moveQueueItem(before[2].item.id, -1);
		const after = await hydrateQueue();
		expect(after.map((entry) => entry.episode.id)).toEqual(['queue-1', 'queue-3', 'queue-2']);
		expect(after[1].item.locked).toBe(true);
	});

	it('rebuilds auto items newest first when a show becomes current', async () => {
		await refillSubscriptionQueue(subscription.id, 2);
		await db.subscriptions.put({ ...subscription, mode: 'current' });
		await refillSubscriptionQueue(subscription.id, 1);
		const queue = await hydrateQueue();
		expect(queue.map((entry) => entry.episode.id)).toEqual(['queue-3']);
		expect(queue[0].item.lane).toBe('current');
	});
});
