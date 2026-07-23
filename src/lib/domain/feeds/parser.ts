import type { Episode, Podcast } from '$lib/types/domain';
import { parseDuration } from './duration';
import { episodeIdentity, podcastIdForFeed, stableHash } from './identity';
import { sanitizeDescription } from './sanitize';

export interface ParsedFeed {
	podcast: Podcast;
	episodes: Episode[];
	warnings: string[];
}

function text(parent: Element, ...names: string[]): string | undefined {
	for (const name of names) {
		const value = parent.getElementsByTagName(name)[0]?.textContent?.trim();
		if (value) return value;
	}
	return undefined;
}

function directText(parent: Element, name: string): string | undefined {
	for (const child of [...parent.children]) {
		if (child.tagName.toLowerCase() === name.toLowerCase()) {
			return child.textContent?.trim() || undefined;
		}
	}
	return undefined;
}

function attribute(parent: Element, tagName: string, attributeName: string): string | undefined {
	return parent.getElementsByTagName(tagName)[0]?.getAttribute(attributeName)?.trim() || undefined;
}

function validDate(value?: string): string | undefined {
	if (!value) return undefined;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function integer(value?: string): number | undefined {
	if (!value) return undefined;
	const result = Number.parseInt(value, 10);
	return Number.isFinite(result) ? result : undefined;
}

function explicitValue(value?: string): boolean | undefined {
	if (!value) return undefined;
	if (['yes', 'true', 'explicit'].includes(value.toLowerCase())) return true;
	if (['no', 'false', 'clean'].includes(value.toLowerCase())) return false;
	return undefined;
}

export function parseFeed(
	xml: string,
	feedUrl: string,
	resolvedFeedUrl = feedUrl,
	now = new Date().toISOString()
): ParsedFeed {
	const document = new DOMParser().parseFromString(xml, 'application/xml');
	const parserError = document.querySelector('parsererror');
	if (parserError) throw new Error('This URL did not return valid XML.');

	const channel = document.querySelector('channel');
	if (!channel) throw new Error('This XML is not an RSS podcast feed.');

	const title = directText(channel, 'title');
	if (!title) throw new Error('The podcast feed is missing a title.');

	// The user-entered/canonical feed URL anchors identity. Redirect targets may change over time.
	const podcastId = podcastIdForFeed(feedUrl);
	const rawDescription =
		directText(channel, 'description') ?? directText(channel, 'itunes:summary') ?? '';
	const artworkUrl =
		attribute(channel, 'itunes:image', 'href') ??
		channel.querySelector('image > url')?.textContent?.trim() ??
		undefined;

	const podcast: Podcast = {
		id: podcastId,
		feedUrl,
		resolvedFeedUrl,
		title,
		author:
			directText(channel, 'itunes:author') ??
			directText(channel, 'managingEditor') ??
			'Unknown author',
		description: sanitizeDescription(rawDescription, resolvedFeedUrl),
		artworkUrl,
		websiteUrl: directText(channel, 'link'),
		language: directText(channel, 'language'),
		explicit: explicitValue(directText(channel, 'itunes:explicit')),
		lastRefreshedAt: now,
		createdAt: now,
		updatedAt: now
	};

	const warnings: string[] = [];
	const episodes: Episode[] = [];
	const seenIdentities = new Set<string>();

	for (const [index, item] of [...channel.getElementsByTagName('item')].entries()) {
		const episodeTitle = directText(item, 'title') ?? `Untitled episode ${index + 1}`;
		const enclosureUrl = item.querySelector('enclosure')?.getAttribute('url')?.trim();
		if (!enclosureUrl) {
			warnings.push(`Skipped “${episodeTitle}” because it has no audio enclosure.`);
			continue;
		}

		const publishedAt = validDate(directText(item, 'pubDate'));
		if (!publishedAt) {
			warnings.push(`Skipped “${episodeTitle}” because it has no valid publication date.`);
			continue;
		}

		const guid = directText(item, 'guid');
		const identityKey = episodeIdentity({
			guid,
			enclosureUrl,
			title: episodeTitle,
			publishedAt
		});
		if (seenIdentities.has(identityKey)) {
			warnings.push(`Skipped duplicate episode “${episodeTitle}”.`);
			continue;
		}
		let normalizedEnclosureUrl: string;
		try {
			normalizedEnclosureUrl = new URL(enclosureUrl, resolvedFeedUrl).toString();
		} catch {
			warnings.push(`Skipped “${episodeTitle}” because its audio URL is invalid.`);
			continue;
		}
		seenIdentities.add(identityKey);
		const rawEpisodeDescription =
			directText(item, 'content:encoded') ??
			directText(item, 'description') ??
			directText(item, 'itunes:summary') ??
			'';
		const episodeTypeValue = directText(item, 'itunes:episodeType')?.toLowerCase();
		const episodeType =
			episodeTypeValue === 'trailer' || episodeTypeValue === 'bonus' ? episodeTypeValue : 'full';

		episodes.push({
			id: `${podcastId}_${stableHash(identityKey)}`,
			podcastId,
			identityKey,
			guid,
			title: episodeTitle,
			descriptionHtml: sanitizeDescription(rawEpisodeDescription, resolvedFeedUrl),
			publishedAt,
			durationSeconds: parseDuration(directText(item, 'itunes:duration')),
			enclosureUrl: normalizedEnclosureUrl,
			enclosureType: item.querySelector('enclosure')?.getAttribute('type') ?? undefined,
			episodeType,
			seasonNumber: integer(directText(item, 'itunes:season')),
			episodeNumber: integer(directText(item, 'itunes:episode')),
			artworkUrl: attribute(item, 'itunes:image', 'href') ?? artworkUrl,
			createdAt: now,
			updatedAt: now
		});
	}

	episodes.sort(
		(a, b) =>
			new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime() ||
			a.identityKey.localeCompare(b.identityKey)
	);

	if (episodes.length === 0) throw new Error('No playable episodes were found in this feed.');
	return { podcast, episodes, warnings };
}
