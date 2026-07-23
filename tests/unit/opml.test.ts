import { describe, expect, it } from 'vitest';
import { createOpml, parseOpml } from '../../src/lib/domain/feeds/opml';

describe('OPML portability', () => {
	it('parses nested outlines, ignores invalid URLs, and removes duplicates', () => {
		const xml = `<?xml version="1.0"?>
			<opml version="2.0"><body><outline text="Podcasts">
				<outline text="Show &amp; Tell" xmlUrl="https://example.com/feed.xml" htmlUrl="https://example.com"/>
				<outline text="Duplicate" xmlUrl="https://example.com/feed.xml"/>
				<outline text="Invalid" xmlUrl="javascript:alert(1)"/>
			</outline></body></opml>`;
		expect(parseOpml(xml)).toEqual([
			{
				title: 'Show & Tell',
				feedUrl: 'https://example.com/feed.xml',
				websiteUrl: 'https://example.com'
			}
		]);
	});

	it('exports valid escaped OPML in title order', () => {
		const output = createOpml(
			[
				{ title: 'Zebra', feedUrl: 'https://example.com/z.xml' },
				{ title: 'Ampersand & Audio', feedUrl: 'https://example.com/a.xml' }
			],
			new Date('2026-01-01T00:00:00Z')
		);
		expect(output).toContain('Ampersand &amp; Audio');
		expect(output.indexOf('Ampersand')).toBeLessThan(output.indexOf('Zebra'));
		expect(parseOpml(output)).toHaveLength(2);
	});

	it('rejects non-OPML documents', () => {
		expect(() => parseOpml('<rss/>')).toThrow('valid OPML');
	});
});
