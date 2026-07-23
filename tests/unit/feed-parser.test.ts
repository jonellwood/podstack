import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDuration } from '../../src/lib/domain/feeds/duration';
import { episodeIdentity } from '../../src/lib/domain/feeds/identity';
import { parseFeed } from '../../src/lib/domain/feeds/parser';

const fixturePath = resolve(process.cwd(), 'tests/fixtures/feeds/valid.xml');
const fixture = readFileSync(fixturePath, 'utf8');
const edgeFixture = readFileSync(
	resolve(process.cwd(), 'tests/fixtures/feeds/edge-cases.xml'),
	'utf8'
);

describe('feed parsing', () => {
	it('normalizes a feed and sorts episodes oldest first', () => {
		const result = parseFeed(fixture, 'https://example.com/feed.xml');
		expect(result.podcast.title).toBe('Fixture Radio');
		expect(result.episodes.map((episode) => episode.title)).toEqual([
			'First Episode',
			'Second Episode'
		]);
		expect(result.episodes[1].durationSeconds).toBe(3723);
	});

	it('sanitizes descriptions and resolves relative links', () => {
		const result = parseFeed(fixture, 'https://example.com/feed.xml');
		expect(result.episodes[0].descriptionHtml).toContain('https://example.com/notes');
		expect(result.episodes[1].descriptionHtml).not.toContain('<script');
	});

	it('rejects malformed XML', () => {
		expect(() => parseFeed('<rss><channel>', 'https://example.com/feed.xml')).toThrow('valid XML');
	});

	it('keeps usable episodes while warning about malformed and duplicate items', () => {
		const result = parseFeed(edgeFixture, 'https://example.com/edge.xml');
		expect(result.episodes.map((episode) => episode.title)).toEqual(['Playable']);
		expect(result.warnings).toHaveLength(3);
		expect(result.warnings.join(' ')).toContain('duplicate');
	});
});

describe('feed utilities', () => {
	it('parses common podcast duration forms', () => {
		expect(parseDuration('75')).toBe(75);
		expect(parseDuration('12:30')).toBe(750);
		expect(parseDuration('1:02:03')).toBe(3723);
		expect(parseDuration('1:72')).toBeUndefined();
	});

	it('prefers a stable GUID and falls back when absent', () => {
		const input = {
			enclosureUrl: 'https://example.com/audio.mp3',
			title: 'An episode',
			publishedAt: '2025-01-01T00:00:00.000Z'
		};
		expect(episodeIdentity({ ...input, guid: 'episode-4' })).toBe('guid:episode-4');
		expect(episodeIdentity(input)).toMatch(/^fallback:/);
	});
});
