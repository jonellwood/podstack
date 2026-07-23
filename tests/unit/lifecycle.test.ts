import { describe, expect, it } from 'vitest';
import { evaluateLifecycle, type LifecycleInput } from '../../src/lib/domain/library/lifecycle';

const base: LifecycleInput = {
	status: 'active',
	postCatchUpMode: 'ask',
	accumulationRule: 'manual',
	accumulationValue: 3,
	eligiblePublishedAt: ['2026-01-01T00:00:00.000Z'],
	now: '2026-01-10T00:00:00.000Z'
};

describe('subscription lifecycle', () => {
	it('enters caught-up when no eligible episodes remain', () => {
		expect(evaluateLifecycle({ ...base, eligiblePublishedAt: [] })).toMatchObject({
			status: 'caught-up',
			caughtUp: true,
			reason: 'caught-up'
		});
	});

	it('enters accumulation automatically under that post-catch-up policy', () => {
		expect(
			evaluateLifecycle({
				...base,
				postCatchUpMode: 'accumulate',
				eligiblePublishedAt: []
			}).status
		).toBe('accumulating');
	});

	it('releases accumulation when the episode count threshold is met', () => {
		const decision = evaluateLifecycle({
			...base,
			status: 'accumulating',
			accumulationRule: 'count',
			accumulationValue: 2,
			eligiblePublishedAt: ['2026-01-08T00:00:00.000Z', '2026-01-09T00:00:00.000Z']
		});
		expect(decision).toMatchObject({ status: 'active', released: true, reason: 'count-reached' });
	});

	it('releases accumulation when the oldest item reaches the age threshold', () => {
		expect(
			evaluateLifecycle({
				...base,
				status: 'accumulating',
				accumulationRule: 'days',
				accumulationValue: 7
			}).reason
		).toBe('age-reached');
	});

	it('never releases manual accumulation automatically', () => {
		expect(
			evaluateLifecycle({
				...base,
				status: 'accumulating',
				eligiblePublishedAt: ['2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z']
			}).status
		).toBe('accumulating');
	});
});
