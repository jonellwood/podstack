import { error, isHttpError } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const prerender = false;

function assertPublicHttpUrl(value: string): URL {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		error(400, 'A valid feed URL is required.');
	}

	if (!['http:', 'https:'].includes(url.protocol)) error(400, 'Unsupported URL protocol.');
	const hostname = url.hostname.toLowerCase();
	if (
		hostname === 'localhost' ||
		hostname.endsWith('.local') ||
		hostname === '0.0.0.0' ||
		hostname === '::1' ||
		/^127\./.test(hostname) ||
		/^10\./.test(hostname) ||
		/^192\.168\./.test(hostname) ||
		/^169\.254\./.test(hostname) ||
		/^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
	) {
		error(400, 'Private network feed URLs are not supported.');
	}
	return url;
}

export const GET: RequestHandler = async ({ url, fetch, setHeaders }) => {
	const feedUrl = assertPublicHttpUrl(url.searchParams.get('url') ?? '');
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 12_000);

	try {
		const response = await fetch(feedUrl, {
			signal: controller.signal,
			headers: {
				Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.1',
				'User-Agent': 'Podstack/0.1 feed reader'
			}
		});
		if (!response.ok) error(502, `Publisher returned status ${response.status}.`);
		assertPublicHttpUrl(response.url);

		const body = await response.text();
		if (body.length > 10_000_000) error(413, 'Feed exceeds the 10 MB import limit.');

		setHeaders({
			'cache-control': 'public, max-age=300',
			'x-podstack-final-url': response.url
		});
		return new Response(body, {
			headers: { 'content-type': response.headers.get('content-type') ?? 'application/xml' }
		});
	} catch (cause) {
		if (isHttpError(cause)) throw cause;
		error(
			502,
			cause instanceof Error && cause.name === 'AbortError'
				? 'Feed request timed out.'
				: 'Feed request failed.'
		);
	} finally {
		clearTimeout(timeout);
	}
};
