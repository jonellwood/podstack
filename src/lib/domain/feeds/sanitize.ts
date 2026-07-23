const allowedTags = new Set([
	'A',
	'B',
	'BLOCKQUOTE',
	'BR',
	'CODE',
	'EM',
	'I',
	'LI',
	'OL',
	'P',
	'PRE',
	'STRONG',
	'UL'
]);

export function sanitizeDescription(html: string, baseUrl: string): string {
	const document = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');

	for (const element of [...document.body.querySelectorAll('*')]) {
		if (!allowedTags.has(element.tagName)) {
			element.replaceWith(...element.childNodes);
			continue;
		}

		for (const attribute of [...element.attributes]) {
			if (element.tagName !== 'A' || !['href', 'title'].includes(attribute.name)) {
				element.removeAttribute(attribute.name);
			}
		}

		if (element instanceof HTMLAnchorElement) {
			try {
				const href = new URL(element.getAttribute('href') || '', baseUrl);
				if (!['http:', 'https:'].includes(href.protocol)) {
					element.removeAttribute('href');
				} else {
					element.href = href.toString();
					element.rel = 'noopener noreferrer';
					element.target = '_blank';
				}
			} catch {
				element.removeAttribute('href');
			}
		}
	}

	return document.body.innerHTML;
}
