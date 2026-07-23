import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { db, PodstackDatabase } from '../../src/lib/db/dexie';
import { removeSubscription } from '../../src/lib/services/library.service';
import type { Subscription } from '../../src/lib/types/domain';

const databaseNames: string[] = [];

afterEach(async () => {
	await Promise.all(
		databaseNames.splice(0).map(async (name) => {
			const database = new PodstackDatabase(name);
			await database.delete();
		})
	);
});

describe('PodstackDatabase', () => {
	it('opens the current schema with local-first domain tables', async () => {
		const name = `podstack-test-${crypto.randomUUID()}`;
		databaseNames.push(name);
		const database = new PodstackDatabase(name);
		await database.open();

		expect(database.verno).toBe(5);
		expect(database.tables.map((table) => table.name).sort()).toEqual([
			'episodeStates',
			'episodes',
			'podcasts',
			'queueItems',
			'settings',
			'subscriptions'
		]);
		database.close();
	});

	it('unsubscribes without deleting history unless explicitly requested', async () => {
		await db.delete();
		await db.open();
		const now = new Date().toISOString();
		const subscription: Subscription = {
			id: 'subscription',
			podcastId: 'podcast',
			mode: 'binge',
			status: 'active',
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
		await db.episodes.put({
			id: 'episode',
			podcastId: 'podcast',
			identityKey: 'episode',
			title: 'Episode',
			descriptionHtml: '',
			publishedAt: now,
			enclosureUrl: 'https://example.com/audio.mp3',
			createdAt: now,
			updatedAt: now
		});
		await db.subscriptions.put(subscription);
		await db.episodeStates.put({
			episodeId: 'episode',
			progressSeconds: 20,
			played: true,
			excluded: false,
			updatedAt: now
		});
		await db.queueItems.put({
			id: 'queue',
			episodeId: 'episode',
			position: 1,
			lane: 'binge',
			source: 'binge-refill',
			locked: false,
			createdAt: now,
			updatedAt: now
		});

		await removeSubscription(subscription, true);
		expect(await db.episodeStates.get('episode')).toBeDefined();
		expect(await db.queueItems.count()).toBe(0);

		await db.subscriptions.put(subscription);
		await removeSubscription(subscription, false);
		expect(await db.episodeStates.get('episode')).toBeUndefined();
		await db.delete();
	});
});
