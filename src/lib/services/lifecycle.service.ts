import { db } from '$lib/db/dexie';
import { isEpisodeEligible } from '$lib/domain/library/episode-browser';
import { evaluateLifecycle, type LifecycleDecision } from '$lib/domain/library/lifecycle';
import type { PostCatchUpMode, Subscription } from '$lib/types/domain';

export async function reconcileSubscriptionLifecycle(
	subscriptionId: string,
	now = new Date().toISOString()
): Promise<{ subscription?: Subscription; decision?: LifecycleDecision }> {
	const subscription = await db.subscriptions.get(subscriptionId);
	if (!subscription) return {};
	const episodes = await db.episodes.where('podcastId').equals(subscription.podcastId).toArray();
	const states = await db.episodeStates.bulkGet(episodes.map((episode) => episode.id));
	const stateMap = new Map(
		states.filter((state) => state !== undefined).map((state) => [state.episodeId, state])
	);
	const eligible = episodes.filter((episode) =>
		isEpisodeEligible(episode, subscription, stateMap.get(episode.id))
	);
	const decision = evaluateLifecycle({
		status: subscription.status,
		postCatchUpMode: subscription.postCatchUpMode,
		accumulationRule: subscription.accumulationRule,
		accumulationValue: subscription.accumulationValue,
		eligiblePublishedAt: eligible.map((episode) => episode.publishedAt),
		now
	});
	const enteringCaughtUp = decision.caughtUp && !subscription.caughtUpAt;
	const enteringAccumulation =
		decision.status === 'accumulating' && subscription.status !== 'accumulating';
	const updated: Subscription = {
		...subscription,
		status: decision.status,
		caughtUpAt: enteringCaughtUp ? now : subscription.caughtUpAt,
		pausedAt: enteringAccumulation
			? now
			: decision.status === 'active'
				? undefined
				: subscription.pausedAt,
		updatedAt:
			decision.status !== subscription.status || enteringCaughtUp || enteringAccumulation
				? now
				: subscription.updatedAt
	};
	if (updated.updatedAt !== subscription.updatedAt) await db.subscriptions.put(updated);
	return { subscription: updated, decision };
}

export type CaughtUpChoice = 'continue' | 'accumulate' | 'archive' | 'resume';

export async function applyCaughtUpChoice(
	subscriptionId: string,
	choice: CaughtUpChoice
): Promise<Subscription | undefined> {
	const subscription = await db.subscriptions.get(subscriptionId);
	if (!subscription) return undefined;
	const now = new Date().toISOString();
	let status = subscription.status;
	let postCatchUpMode: PostCatchUpMode = subscription.postCatchUpMode;
	let pausedAt = subscription.pausedAt;

	if (choice === 'continue') {
		status = 'caught-up';
		postCatchUpMode = 'continue';
		pausedAt = undefined;
	} else if (choice === 'accumulate') {
		status = 'accumulating';
		postCatchUpMode = 'accumulate';
		pausedAt = now;
	} else if (choice === 'archive') {
		status = 'archived';
		pausedAt = now;
	} else {
		status = 'active';
		pausedAt = undefined;
	}

	const updated: Subscription = {
		...subscription,
		status,
		postCatchUpMode,
		pausedAt,
		updatedAt: now
	};
	await db.subscriptions.put(updated);
	return updated;
}
