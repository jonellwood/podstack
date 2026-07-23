<script lang="ts">
	import { goto } from '$app/navigation';
	import AppIcon from '$lib/components/AppIcon.svelte';
	import type { PodcastSearchResult } from '$lib/domain/discovery/podcast-index';
	import type { ParsedFeed } from '$lib/domain/feeds/parser';
	import { searchPodcasts } from '$lib/services/discovery.service';
	import { loadFeed } from '$lib/services/feed.service';
	import { saveSubscription } from '$lib/services/library.service';
	import { formatDuration } from '$lib/utils/time';

	let feedUrl = $state('');
	let searchQuery = $state('');
	let searchResults = $state<PodcastSearchResult[]>([]);
	let feed = $state<ParsedFeed | undefined>();
	let selectedEpisodeId = $state('');
	let loading = $state(false);
	let saving = $state(false);
	let errorMessage = $state('');
	let searching = $state(false);
	let hasSearched = $state(false);

	async function search(event: SubmitEvent) {
		event.preventDefault();
		searching = true;
		hasSearched = true;
		errorMessage = '';
		feed = undefined;
		try {
			searchResults = await searchPodcasts(searchQuery);
		} catch (error) {
			searchResults = [];
			errorMessage = error instanceof Error ? error.message : 'Podcast search failed.';
		} finally {
			searching = false;
		}
	}

	async function previewFeed(event: SubmitEvent) {
		event.preventDefault();
		await loadPreview(feedUrl);
	}

	async function chooseResult(result: PodcastSearchResult) {
		feedUrl = result.feedUrl;
		await loadPreview(result.feedUrl);
	}

	async function loadPreview(url: string) {
		loading = true;
		errorMessage = '';
		feed = undefined;
		try {
			feed = await loadFeed(url);
			selectedEpisodeId = feed.episodes[0]?.id ?? '';
		} catch (error) {
			errorMessage = error instanceof Error ? error.message : 'The feed could not be loaded.';
		} finally {
			loading = false;
		}
	}

	async function subscribe() {
		if (!feed || !selectedEpisodeId) return;
		saving = true;
		errorMessage = '';
		try {
			const subscription = await saveSubscription(feed, selectedEpisodeId);
			await goto(`/show/${subscription.id}`);
		} catch (error) {
			errorMessage =
				error instanceof Error ? error.message : 'The subscription could not be saved.';
		} finally {
			saving = false;
		}
	}
</script>

<svelte:head><title>Add a show · Podstack</title></svelte:head>

<div class="page-heading compact">
	<div>
		<p class="kicker">New tape</p>
		<h1>Add a show</h1>
		<p class="lede">Search the open podcast index, preview the feed, then choose where to begin.</p>
	</div>
</div>

<form class="discovery-form" onsubmit={search}>
	<label for="podcast-search">Find a podcast</label>
	<div>
		<input
			id="podcast-search"
			type="search"
			bind:value={searchQuery}
			placeholder="Search by show, creator, or publisher"
			minlength="2"
			maxlength="100"
			required
			autocomplete="off"
		/>
		<button class="cassette-button" disabled={searching}>
			<AppIcon name="search" size={17} />
			{searching ? 'Searching the crates…' : 'Search'}
		</button>
	</div>
	<p>Discovery by Podcast Index. Your subscription still stays on this device.</p>
</form>

{#if errorMessage}
	<div class="error-banner" role="alert">{errorMessage}</div>
{/if}

{#if searchResults.length > 0}
	<section class="search-results" aria-labelledby="search-results-title">
		<div class="section-heading">
			<div>
				<p class="eyebrow">Fresh from the index</p>
				<h2 id="search-results-title">Search results</h2>
			</div>
			<span>{searchResults.length} tapes found</span>
		</div>
		<div class="search-result-grid">
			{#each searchResults as result}
				<article class="search-result">
					{#if result.artworkUrl}
						<img src={result.artworkUrl} alt="" loading="lazy" />
					{:else}
						<div class="feed-placeholder" aria-hidden="true">
							<span class="reel"></span><span class="reel"></span>
						</div>
					{/if}
					<div class="search-result-copy">
						<p class="eyebrow">
							{result.language ?? 'podcast'}
							{result.explicit ? ' · explicit' : ''}
						</p>
						<h3>{result.title}</h3>
						<p class="search-author">{result.author}</p>
						{#if result.description}<p>{result.description}</p>{/if}
						<div>
							{#if result.episodeCount !== undefined}
								<span>{result.episodeCount} episodes</span>
							{/if}
							<button onclick={() => chooseResult(result)} disabled={loading}>
								{loading && feedUrl === result.feedUrl ? 'Loading tape…' : 'Preview this tape'}
							</button>
						</div>
					</div>
				</article>
			{/each}
		</div>
	</section>
{:else if hasSearched && !searching && !errorMessage}
	<p class="search-empty">No tapes matched that search. Try a title, creator, or RSS URL.</p>
{/if}

<details class="rss-entry">
	<summary>I already have an RSS feed</summary>
	<form class="feed-form" onsubmit={previewFeed}>
		<label for="feed-url">Podcast RSS URL</label>
		<div>
			<input
				id="feed-url"
				type="url"
				bind:value={feedUrl}
				placeholder="https://example.com/podcast/feed.xml"
				required
				autocomplete="url"
			/>
			<button class="cassette-button" disabled={loading}>
				{loading ? 'Loading tape…' : 'Preview feed'}
			</button>
		</div>
		<p>The direct route remains available for private or unlisted shows.</p>
	</form>
</details>

{#if feed}
	<section class="feed-preview" aria-labelledby="preview-title">
		<header>
			{#if feed.podcast.artworkUrl}
				<img src={feed.podcast.artworkUrl} alt="" />
			{:else}
				<div class="feed-placeholder" aria-hidden="true">
					<span class="reel"></span><span class="reel"></span>
				</div>
			{/if}
			<div>
				<p class="eyebrow">Feed preview</p>
				<h2 id="preview-title">{feed.podcast.title}</h2>
				<p>{feed.podcast.author} · {feed.episodes.length} playable episodes</p>
			</div>
		</header>

		<div class="start-choice">
			<label for="start-episode">Start the binge here</label>
			<select id="start-episode" bind:value={selectedEpisodeId}>
				{#each feed.episodes as episode}
					<option value={episode.id}>
						{new Date(episode.publishedAt).toLocaleDateString()} — {episode.title}
					</option>
				{/each}
			</select>
			<p>Episodes will play from this point forward, oldest to newest.</p>
		</div>

		<ol class="preview-episodes">
			{#each feed.episodes.slice(0, 8) as episode}
				<li class:selected={episode.id === selectedEpisodeId}>
					<div>
						<span>{new Date(episode.publishedAt).toLocaleDateString()}</span>
						<h3>{episode.title}</h3>
					</div>
					<span>{episode.durationSeconds ? formatDuration(episode.durationSeconds) : '—'}</span>
				</li>
			{/each}
		</ol>

		{#if feed.episodes.length > 8}
			<p class="more-episodes">+ {feed.episodes.length - 8} more episodes in this feed</p>
		{/if}
		{#if feed.warnings.length > 0}
			<p class="feed-warning">{feed.warnings.length} malformed feed item(s) were safely skipped.</p>
		{/if}

		<button class="subscribe-button" onclick={subscribe} disabled={saving}>
			<AppIcon name="plus" size={18} />
			{saving ? 'Saving…' : 'Add to my stack'}
		</button>
	</section>
{/if}
