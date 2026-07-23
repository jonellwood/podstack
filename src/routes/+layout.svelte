<script lang="ts">
	import '../styles/app.css';
	import { page } from '$app/state';
	import AppIcon from '$lib/components/AppIcon.svelte';
	import ConnectivityNotice from '$lib/components/ConnectivityNotice.svelte';
	import NowPlayingBar from '$lib/components/NowPlayingBar.svelte';

	let { children } = $props();

	const navItems = [
		{ href: '/library', label: 'Library', icon: 'library' as const },
		{ href: '/queue', label: 'Queue', icon: 'queue' as const },
		{ href: '/settings', label: 'Settings', icon: 'settings' as const }
	];
</script>

<svelte:head>
	<title>Podstack — Listen from the beginning</title>
</svelte:head>

<div class="app-shell">
	<ConnectivityNotice />
	<header class="topbar">
		<a class="brand" href="/library" aria-label="Podstack home">
			<span class="brand-mark"><img src="/podstack-cassette-mark.png" alt="" /></span>
			<span>Podstack</span>
		</a>
		<nav aria-label="Primary navigation">
			{#each navItems as item}
				<a href={item.href} class:active={page.url.pathname.startsWith(item.href)}>
					<AppIcon name={item.icon} />
					<span>{item.label}</span>
				</a>
			{/each}
		</nav>
	</header>

	<main>{@render children()}</main>

	<NowPlayingBar />

	<nav class="mobile-nav" aria-label="Mobile navigation">
		{#each navItems as item}
			<a href={item.href} class:active={page.url.pathname.startsWith(item.href)}>
				<AppIcon name={item.icon} />
				<span>{item.label}</span>
			</a>
		{/each}
	</nav>
</div>
