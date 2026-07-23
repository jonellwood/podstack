import { db } from '$lib/db/dexie';
import type { ParsedFeed } from '$lib/domain/feeds/parser';
import type { Episode, EpisodeState, Subscription } from '$lib/types/domain';
import { reconcileSubscriptionLifecycle } from './lifecycle.service';
import { clearAutomaticQueueForSubscription, refillSubscriptionQueue } from './queue.service';

async function syncQueueWithLifecycle(subscription: Subscription): Promise<void> {
	if (subscription.status === 'active') {
		await refillSubscriptionQueue(subscription.id, subscription.mode === 'current' ? 1 : 5);
	} else {
		await clearAutomaticQueueForSubscription(subscription.id);
	}
}

export async function saveSubscription(
	feed: ParsedFeed,
	startEpisodeId: string
): Promise<Subscription> {
	const startEpisode = feed.episodes.find((episode) => episode.id === startEpisodeId);
	if (!startEpisode) throw new Error('Choose a valid starting episode.');

	const existing = await db.subscriptions.where('podcastId').equals(feed.podcast.id).first();
	const now = new Date().toISOString();
	const subscription: Subscription = {
		id: existing?.id ?? crypto.randomUUID(),
		podcastId: feed.podcast.id,
		mode: existing?.mode ?? 'binge',
		status: 'active',
		startEpisodeId,
		startPublishedAt: startEpisode.publishedAt,
		playbackSpeed: existing?.playbackSpeed ?? 1,
		skipIntroSeconds: existing?.skipIntroSeconds ?? 0,
		skipOutroSeconds: existing?.skipOutroSeconds ?? 0,
		completionPercent: existing?.completionPercent ?? 0.9,
		includeTrailers: existing?.includeTrailers ?? false,
		includeBonus: existing?.includeBonus ?? true,
		postCatchUpMode: existing?.postCatchUpMode ?? 'ask',
		accumulationRule: existing?.accumulationRule ?? 'manual',
		accumulationValue: existing?.accumulationValue ?? 3,
		createdAt: existing?.createdAt ?? now,
		updatedAt: now
	};

	await db.transaction('rw', db.podcasts, db.episodes, db.subscriptions, async () => {
		const storedPodcast = await db.podcasts.get(feed.podcast.id);
		await db.podcasts.put({
			...feed.podcast,
			createdAt: storedPodcast?.createdAt ?? feed.podcast.createdAt,
			updatedAt: now
		});
		await db.episodes.bulkPut(feed.episodes.map((episode) => ({ ...episode, updatedAt: now })));
		await db.subscriptions.put(subscription);
	});

	await refillSubscriptionQueue(subscription.id, subscription.mode === 'current' ? 1 : 5);
	return subscription;
}

export async function refreshStoredFeed(feed: ParsedFeed): Promise<void> {
	await db.transaction('rw', db.podcasts, db.episodes, async () => {
		const existingPodcast = await db.podcasts.get(feed.podcast.id);
		await db.podcasts.put({
			...feed.podcast,
			createdAt: existingPodcast?.createdAt ?? feed.podcast.createdAt
		});

		const existingEpisodes = await db.episodes.where('podcastId').equals(feed.podcast.id).toArray();
		const createdAtById = new Map(
			existingEpisodes.map((episode) => [episode.id, episode.createdAt])
		);
		await db.episodes.bulkPut(
			feed.episodes.map((episode) => ({
				...episode,
				createdAt: createdAtById.get(episode.id) ?? episode.createdAt
			}))
		);
	});
	const subscription = await db.subscriptions.where('podcastId').equals(feed.podcast.id).first();
	if (subscription) {
		const lifecycle = await reconcileSubscriptionLifecycle(subscription.id);
		if (lifecycle.subscription) await syncQueueWithLifecycle(lifecycle.subscription);
	}
}

export async function setEpisodesPlayed(episodes: Episode[], played: boolean): Promise<void> {
	const now = new Date().toISOString();
	await db.transaction('rw', db.episodeStates, async () => {
		const existing = await db.episodeStates.bulkGet(episodes.map((episode) => episode.id));
		await db.episodeStates.bulkPut(
			episodes.map((episode, index): EpisodeState => {
				const state = existing[index];
				return {
					episodeId: episode.id,
					progressSeconds: played ? (episode.durationSeconds ?? state?.progressSeconds ?? 0) : 0,
					durationSecondsObserved: state?.durationSecondsObserved,
					played,
					completedAt: played ? now : undefined,
					excluded: state?.excluded ?? false,
					starred: state?.starred,
					downloaded: state?.downloaded,
					lastPlayedAt: state?.lastPlayedAt,
					updatedAt: now
				};
			})
		);
	});
	const podcastIds = [...new Set(episodes.map((episode) => episode.podcastId))];
	for (const podcastId of podcastIds) {
		const subscription = await db.subscriptions.where('podcastId').equals(podcastId).first();
		if (subscription) {
			const lifecycle = await reconcileSubscriptionLifecycle(subscription.id);
			if (lifecycle.subscription) await syncQueueWithLifecycle(lifecycle.subscription);
		}
	}
}

export async function updateStartBoundary(
	subscription: Subscription,
	episode: Episode
): Promise<Subscription> {
	const updated: Subscription = {
		...subscription,
		startEpisodeId: episode.id,
		startPublishedAt: episode.publishedAt,
		status: 'active',
		updatedAt: new Date().toISOString()
	};
	await db.subscriptions.put(updated);
	const lifecycle = await reconcileSubscriptionLifecycle(updated.id);
	if (lifecycle.subscription) await syncQueueWithLifecycle(lifecycle.subscription);
	return lifecycle.subscription ?? updated;
}

export interface SubscriptionPreferences {
	mode: Subscription['mode'];
	playbackSpeed: number;
	skipIntroSeconds: number;
	skipOutroSeconds: number;
	completionPercent: number;
	includeTrailers: boolean;
	includeBonus: boolean;
	postCatchUpMode: Subscription['postCatchUpMode'];
	accumulationRule: Subscription['accumulationRule'];
	accumulationValue: number;
}

export async function updateSubscriptionPreferences(
	subscription: Subscription,
	preferences: SubscriptionPreferences
): Promise<Subscription> {
	const updated = {
		...subscription,
		...preferences,
		updatedAt: new Date().toISOString()
	};
	await db.subscriptions.put(updated);
	const lifecycle = await reconcileSubscriptionLifecycle(updated.id);
	if (lifecycle.subscription) await syncQueueWithLifecycle(lifecycle.subscription);
	return lifecycle.subscription ?? updated;
}

export async function removeSubscription(
	subscription: Subscription,
	preserveHistory: boolean
): Promise<void> {
	const episodeIds = (await db.episodes
		.where('podcastId')
		.equals(subscription.podcastId)
		.primaryKeys()) as string[];

	await db.transaction('rw', db.subscriptions, db.episodeStates, db.queueItems, async () => {
		await db.subscriptions.delete(subscription.id);
		if (episodeIds.length > 0) {
			await db.queueItems.where('episodeId').anyOf(episodeIds).delete();
			if (!preserveHistory) {
				await db.episodeStates.where('episodeId').anyOf(episodeIds).delete();
			}
		}
	});
}
