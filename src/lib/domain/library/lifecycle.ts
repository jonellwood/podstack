import type { AccumulationRule, PostCatchUpMode, SubscriptionStatus } from '$lib/types/domain';

export interface LifecycleInput {
	status: SubscriptionStatus;
	postCatchUpMode: PostCatchUpMode;
	accumulationRule: AccumulationRule;
	accumulationValue: number;
	eligiblePublishedAt: string[];
	now: string;
}

export interface LifecycleDecision {
	status: SubscriptionStatus;
	caughtUp: boolean;
	released: boolean;
	reason:
		'episodes-available' | 'caught-up' | 'waiting' | 'count-reached' | 'age-reached' | 'archived';
}

export function evaluateLifecycle(input: LifecycleInput): LifecycleDecision {
	if (input.status === 'archived') {
		return { status: 'archived', caughtUp: false, released: false, reason: 'archived' };
	}

	const eligibleCount = input.eligiblePublishedAt.length;
	if (input.status === 'accumulating') {
		const threshold = Math.max(1, input.accumulationValue);
		const countReached = input.accumulationRule === 'count' && eligibleCount >= threshold;
		const oldestTimestamp = Math.min(
			...input.eligiblePublishedAt.map((value) => new Date(value).getTime())
		);
		const ageDays =
			eligibleCount > 0 ? (new Date(input.now).getTime() - oldestTimestamp) / 86_400_000 : 0;
		const ageReached = input.accumulationRule === 'days' && ageDays >= threshold;
		if (countReached || ageReached) {
			return {
				status: 'active',
				caughtUp: false,
				released: true,
				reason: countReached ? 'count-reached' : 'age-reached'
			};
		}
		return {
			status: 'accumulating',
			caughtUp: eligibleCount === 0,
			released: false,
			reason: 'waiting'
		};
	}

	if (eligibleCount === 0) {
		return {
			status: input.postCatchUpMode === 'accumulate' ? 'accumulating' : 'caught-up',
			caughtUp: true,
			released: false,
			reason: 'caught-up'
		};
	}

	if (input.status === 'caught-up') {
		if (input.postCatchUpMode === 'continue') {
			return { status: 'active', caughtUp: false, released: true, reason: 'episodes-available' };
		}
		if (input.postCatchUpMode === 'accumulate') {
			return { status: 'accumulating', caughtUp: false, released: false, reason: 'waiting' };
		}
		return { status: 'caught-up', caughtUp: false, released: false, reason: 'waiting' };
	}

	return { status: 'active', caughtUp: false, released: false, reason: 'episodes-available' };
}
