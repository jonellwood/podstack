import { normalizeFeedUrl } from './identity';

export interface OpmlSubscription {
	title: string;
	feedUrl: string;
	websiteUrl?: string;
}

function escapeXml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&apos;');
}

export function parseOpml(xml: string): OpmlSubscription[] {
	const document = new DOMParser().parseFromString(xml, 'application/xml');
	if (document.querySelector('parsererror') || document.documentElement.tagName !== 'opml') {
		throw new Error('This file is not valid OPML.');
	}

	const subscriptions = new Map<string, OpmlSubscription>();
	for (const outline of document.querySelectorAll('outline[xmlUrl], outline[xmlurl]')) {
		const rawUrl = outline.getAttribute('xmlUrl') ?? outline.getAttribute('xmlurl');
		if (!rawUrl) continue;
		try {
			const feedUrl = normalizeFeedUrl(rawUrl);
			const key = feedUrl.toLowerCase();
			if (subscriptions.has(key)) continue;
			subscriptions.set(key, {
				title: outline.getAttribute('title') ?? outline.getAttribute('text') ?? feedUrl,
				feedUrl,
				websiteUrl: outline.getAttribute('htmlUrl') ?? outline.getAttribute('htmlurl') ?? undefined
			});
		} catch {
			// A malformed outline does not invalidate otherwise usable OPML.
		}
	}
	return [...subscriptions.values()];
}

export function createOpml(subscriptions: OpmlSubscription[], createdAt = new Date()): string {
	const outlines = subscriptions
		.toSorted((a, b) => a.title.localeCompare(b.title))
		.map((subscription) => {
			const website = subscription.websiteUrl
				? ` htmlUrl="${escapeXml(subscription.websiteUrl)}"`
				: '';
			return `      <outline type="rss" text="${escapeXml(subscription.title)}" title="${escapeXml(subscription.title)}" xmlUrl="${escapeXml(normalizeFeedUrl(subscription.feedUrl))}"${website}/>`;
		})
		.join('\n');

	return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head>
    <title>Podstack subscriptions</title>
    <dateCreated>${createdAt.toUTCString()}</dateCreated>
  </head>
  <body>
${outlines}
  </body>
</opml>
`;
}
