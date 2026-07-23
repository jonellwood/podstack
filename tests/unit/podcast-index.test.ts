import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { normalizePodcastIndexFeeds } from '$lib/domain/discovery/podcast-index';
import { createPodcastIndexAuthorization } from '$lib/server/podcast-index';

describe('Podcast Index integration', () => {
	it('normalizes safe, live feeds and exposes their canonical subscription URL', () => {
		const results = normalizePodcastIndexFeeds({
			feeds: [
				{
					id: 42,
					title: '  The Tape Show ',
					author: 'Cassette Labs',
					url: 'https://feeds.example.com/tape.xml',
					image: 'https://images.example.com/tape.jpg',
					link: 'https://example.com/tape',
					episodeCount: 12,
					explicit: 1
				},
				{ id: 43, title: 'Dead Air', url: 'https://example.com/dead.xml', dead: 1 },
				{ id: 44, title: 'Unsafe', url: 'javascript:alert(1)' }
			]
		});

		expect(results).toEqual([
			{
				id: 42,
				title: 'The Tape Show',
				author: 'Cassette Labs',
				description: '',
				feedUrl: 'https://feeds.example.com/tape.xml',
				websiteUrl: 'https://example.com/tape',
				artworkUrl: 'https://images.example.com/tape.jpg',
				language: undefined,
				episodeCount: 12,
				explicit: true
			}
		]);
	});

	it('creates the documented SHA-1 authorization token', () => {
		const expected = createHash('sha1').update('keysecret123456').digest('hex');
		expect(createPodcastIndexAuthorization('key', 'secret', '123456')).toBe(expected);
	});
});
