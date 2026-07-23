import { describe, expect, it } from 'vitest';
import { shouldComplete } from '../../src/lib/domain/playback/completion';

const policy = { completionPercent: 0.9, remainingSeconds: 30 };

describe('playback completion', () => {
	it('completes at the configured percentage', () => {
		expect(shouldComplete(900, 1000, policy)).toBe(true);
		expect(shouldComplete(899, 1000, policy)).toBe(false);
	});

	it('completes when little time remains', () => {
		expect(shouldComplete(575, 600, policy)).toBe(true);
	});

	it('rejects missing and invalid durations', () => {
		expect(shouldComplete(10, 0, policy)).toBe(false);
		expect(shouldComplete(10, Number.NaN, policy)).toBe(false);
	});
});
