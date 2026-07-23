<script lang="ts">
	let {
		name,
		size = 22
	}: {
		name:
			'library' | 'queue' | 'settings' | 'play' | 'pause' | 'back' | 'forward' | 'plus' | 'search';
		size?: number;
	} = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.8"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if name === 'library'}
		<path d="M4 5.5h5v14H4zM10.5 5.5h4v14h-4zM16 7l3.2-.8L22 18.8l-3.2.7z" />
	{:else if name === 'queue'}
		<path d="M5 6h14M5 12h10M5 18h7" />
		<path d="m17 15 4 3-4 3z" />
	{:else if name === 'settings'}
		<circle cx="12" cy="12" r="3" />
		<path
			d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"
		/>
	{:else if name === 'play'}
		<path fill="currentColor" stroke="none" d="m9 6 9 6-9 6z" />
	{:else if name === 'pause'}
		<path d="M9 7v10M15 7v10" />
	{:else if name === 'back'}
		<path d="M5 8v5h5M6.5 13A6 6 0 1 0 8 7.5" />
		<text x="10" y="15.3" font-size="7" stroke="none" fill="currentColor">15</text>
	{:else if name === 'forward'}
		<path d="M19 8v5h-5M17.5 13A6 6 0 1 1 16 7.5" />
		<text x="6.7" y="15.3" font-size="7" stroke="none" fill="currentColor">30</text>
	{:else if name === 'search'}
		<circle cx="10.5" cy="10.5" r="5.5" />
		<path d="m15 15 4.5 4.5" />
	{:else}
		<path d="M12 5v14M5 12h14" />
	{/if}
</svg>
