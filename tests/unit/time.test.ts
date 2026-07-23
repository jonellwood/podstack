import { describe, expect, it } from 'vitest';
import { formatDuration } from '../../src/lib/utils/time';

describe('formatDuration', () => {
	it('formats minute-only durations', () => {
		expect(formatDuration(47 * 60 + 28)).toBe('47m');
	});

	it('formats hours and minutes', () => {
		expect(formatDuration(2 * 3600 + 5 * 60)).toBe('2h 5m');
	});

	it('never exposes a negative duration', () => {
		expect(formatDuration(-20)).toBe('0m');
	});
});
