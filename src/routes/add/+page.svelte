<script lang="ts">
	import { goto } from '$app/navigation';
	import AppIcon from '$lib/components/AppIcon.svelte';
	import type { ParsedFeed } from '$lib/domain/feeds/parser';
	import { loadFeed } from '$lib/services/feed.service';
	import { saveSubscription } from '$lib/services/library.service';
	import { formatDuration } from '$lib/utils/time';

	let feedUrl = $state('');
	let feed = $state<ParsedFeed | undefined>();
	let selectedEpisodeId = $state('');
	let loading = $state(false);
	let saving = $state(false);
	let errorMessage = $state('');

	async function previewFeed(event: SubmitEvent) {
		event.preventDefault();
		loading = true;
		errorMessage = '';
		feed = undefined;
		try {
			feed = await loadFeed(feedUrl);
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
		<p class="lede">Paste the publisher’s RSS feed. You’ll preview it before anything is saved.</p>
	</div>
</div>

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
	<p>Nothing is uploaded to an account. The subscription stays in this browser.</p>
</form>

{#if errorMessage}
	<div class="error-banner" role="alert">{errorMessage}</div>
{/if}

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
