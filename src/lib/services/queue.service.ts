import { db } from '$lib/db/dexie';
import { isEpisodeEligible } from '$lib/domain/library/episode-browser';
import { selectQueueRefill } from '$lib/domain/queue/refill';
import type { Episode, Podcast, QueueItem, Subscription } from '$lib/types/domain';

export interface HydratedQueueItem {
	item: QueueItem;
	episode: Episode;
	podcast?: Podcast;
}

function queueId(): string {
	return crypto.randomUUID();
}

export async function refillSubscriptionQueue(
	subscriptionId: string,
	lookahead = 5
): Promise<QueueItem[]> {
	return db.transaction(
		'rw',
		db.subscriptions,
		db.episodes,
		db.episodeStates,
		db.queueItems,
		async () => {
			const subscription = await db.subscriptions.get(subscriptionId);
			if (!subscription || subscription.status !== 'active') return [];

			const episodes = await db.episodes
				.where('podcastId')
				.equals(subscription.podcastId)
				.toArray();
			const episodeIds = new Set(episodes.map((episode) => episode.id));
			const [states, queuedItems] = await Promise.all([
				db.episodeStates.bulkGet(episodes.map((episode) => episode.id)),
				db.queueItems.toArray()
			]);
			const stateMap = new Map(
				states.filter((state) => state !== undefined).map((state) => [state.episodeId, state])
			);
			const eligibleEpisodes = episodes.filter((episode) =>
				isEpisodeEligible(episode, subscription, stateMap.get(episode.id))
			);
			const eligibleIds = new Set(eligibleEpisodes.map((episode) => episode.id));
			const expectedSource = subscription.mode === 'current' ? 'current-policy' : 'binge-refill';
			const staleIds = queuedItems
				.filter(
					(item) =>
						episodeIds.has(item.episodeId) &&
						item.source !== 'manual' &&
						!item.locked &&
						(!eligibleIds.has(item.episodeId) || item.source !== expectedSource)
				)
				.map((item) => item.id);
			if (staleIds.length > 0) await db.queueItems.bulkDelete(staleIds);
			const currentItems = queuedItems.filter((item) => !staleIds.includes(item.id));
			const queuedEpisodeIds = new Set(currentItems.map((item) => item.episodeId));
			const alreadyQueuedForShow = currentItems.filter((item) =>
				episodeIds.has(item.episodeId)
			).length;
			const needed = Math.max(0, lookahead - alreadyQueuedForShow);
			const candidates = eligibleEpisodes.map((episode) => ({
				episodeId: episode.id,
				publishedAt: episode.publishedAt,
				completed: false,
				excluded: false
			}));
			const selectedIds = selectQueueRefill(
				candidates,
				queuedEpisodeIds,
				needed,
				subscription.mode
			);
			const now = new Date().toISOString();
			const maxPosition = currentItems.reduce((max, item) => Math.max(max, item.position), 0);
			const additions = selectedIds.map((episodeId, index): QueueItem => ({
				id: queueId(),
				episodeId,
				position: maxPosition + (index + 1) * 100,
				lane: subscription.mode === 'current' ? 'current' : 'binge',
				source: subscription.mode === 'current' ? 'current-policy' : 'binge-refill',
				locked: false,
				createdAt: now,
				updatedAt: now
			}));
			if (additions.length > 0) await db.queueItems.bulkAdd(additions);
			return additions;
		}
	);
}

export async function ensureEpisodeQueued(
	episodeId: string,
	source: QueueItem['source'] = 'manual'
): Promise<QueueItem> {
	const existing = await db.queueItems.where('episodeId').equals(episodeId).first();
	if (existing) return existing;
	const maxPosition = (await db.queueItems.orderBy('position').last())?.position ?? 0;
	const now = new Date().toISOString();
	const item: QueueItem = {
		id: queueId(),
		episodeId,
		position: maxPosition + 100,
		lane: source === 'manual' ? 'manual' : source === 'current-policy' ? 'current' : 'binge',
		source,
		locked: source === 'manual',
		createdAt: now,
		updatedAt: now
	};
	await db.queueItems.add(item);
	return item;
}

export async function hydrateQueue(): Promise<HydratedQueueItem[]> {
	const items = await db.queueItems.orderBy('position').toArray();
	const episodes = await db.episodes.bulkGet(items.map((item) => item.episodeId));
	const podcastIds = [
		...new Set(
			episodes.filter((episode) => episode !== undefined).map((episode) => episode.podcastId)
		)
	];
	const podcasts = await db.podcasts.bulkGet(podcastIds);
	const podcastMap = new Map(
		podcasts.filter((podcast) => podcast !== undefined).map((podcast) => [podcast.id, podcast])
	);
	return items.flatMap((item, index) => {
		const episode = episodes[index];
		return episode ? [{ item, episode, podcast: podcastMap.get(episode.podcastId) }] : [];
	});
}

export async function removeQueueItem(itemId: string): Promise<void> {
	await db.queueItems.delete(itemId);
}

export async function removeEpisodeFromQueue(episodeId: string): Promise<void> {
	await db.queueItems.where('episodeId').equals(episodeId).delete();
}

export async function nextQueueItemAfter(episodeId: string): Promise<QueueItem | undefined> {
	const items = await db.queueItems.orderBy('position').toArray();
	const index = items.findIndex((item) => item.episodeId === episodeId);
	return index >= 0 ? items[index + 1] : items[0];
}

export async function firstQueueItem(): Promise<QueueItem | undefined> {
	return db.queueItems.orderBy('position').first();
}

export async function firstQueueItemForPodcast(podcastId: string): Promise<QueueItem | undefined> {
	const episodeIds = new Set(
		(await db.episodes.where('podcastId').equals(podcastId).primaryKeys()) as string[]
	);
	const items = await db.queueItems.orderBy('position').toArray();
	return items.find((item) => episodeIds.has(item.episodeId));
}

export async function clearAutomaticQueueForSubscription(subscriptionId: string): Promise<void> {
	const subscription = await db.subscriptions.get(subscriptionId);
	if (!subscription) return;
	const episodeIds = new Set(
		(await db.episodes.where('podcastId').equals(subscription.podcastId).primaryKeys()) as string[]
	);
	const automaticIds = (await db.queueItems.toArray())
		.filter((item) => episodeIds.has(item.episodeId) && item.source !== 'manual')
		.map((item) => item.id);
	if (automaticIds.length > 0) await db.queueItems.bulkDelete(automaticIds);
}

export async function moveQueueItem(itemId: string, direction: -1 | 1): Promise<void> {
	await db.transaction('rw', db.queueItems, async () => {
		const items = await db.queueItems.orderBy('position').toArray();
		const selected = items.find((item) => item.id === itemId);
		if (!selected) return;
		const laneItems = items.filter((item) => item.lane === selected.lane);
		const index = laneItems.findIndex((item) => item.id === itemId);
		const swapIndex = index + direction;
		if (index < 0 || swapIndex < 0 || swapIndex >= laneItems.length) return;
		const item = laneItems[index];
		const other = laneItems[swapIndex];
		const now = new Date().toISOString();
		await db.queueItems.bulkPut([
			{ ...item, position: other.position, locked: true, updatedAt: now },
			{ ...other, position: item.position, updatedAt: now }
		]);
	});
}

export async function clearCompletedQueueItems(): Promise<number> {
	const items = await db.queueItems.toArray();
	const states = await db.episodeStates.bulkGet(items.map((item) => item.episodeId));
	const completedIds = items.filter((_, index) => states[index]?.played).map((item) => item.id);
	await db.queueItems.bulkDelete(completedIds);
	return completedIds.length;
}

export async function refillAllSubscriptions(): Promise<void> {
	const subscriptions: Subscription[] = await db.subscriptions
		.where('status')
		.equals('active')
		.toArray();
	for (const subscription of subscriptions) {
		await refillSubscriptionQueue(subscription.id, subscription.mode === 'current' ? 1 : 5);
	}
}
