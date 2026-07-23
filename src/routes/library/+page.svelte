<script lang="ts">
	import { onMount } from 'svelte';
	import AppIcon from '$lib/components/AppIcon.svelte';
	import ShowCard from '$lib/components/ShowCard.svelte';
	import { db } from '$lib/db/dexie';
	import { libraryPreview } from '$lib/domain/library/demo-library';
	import type { Podcast, Subscription } from '$lib/types/domain';

	interface StoredShow {
		subscription: Subscription;
		podcast: Podcast;
		remaining: number;
	}

	let storedShows = $state<StoredShow[]>([]);

	onMount(() => {
		let active = true;
		async function loadLibrary() {
			const subscriptions = await db.subscriptions.toArray();
			const results = await Promise.all(
				subscriptions.map(async (subscription) => {
					const podcast = await db.podcasts.get(subscription.podcastId);
					if (!podcast) return undefined;
					const episodes = await db.episodes
						.where('podcastId')
						.equals(subscription.podcastId)
						.toArray();
					const remaining = episodes.filter(
						(episode) =>
							!subscription.startPublishedAt || episode.publishedAt >= subscription.startPublishedAt
					).length;
					return { subscription, podcast, remaining };
				})
			);
			if (active) storedShows = results.filter((result) => result !== undefined);
		}
		void loadLibrary();
		return () => {
			active = false;
		};
	});
</script>

<svelte:head>
	<title>Library · Podstack</title>
</svelte:head>

<div class="page-heading">
	<div>
		<p class="kicker">Thursday, July 23</p>
		<h1>Stack of the day</h1>
		<p class="lede">Five shows in rotation. Pull one off the top.</p>
	</div>
	<a class="primary-button" href="/add">
		<AppIcon name="plus" size={19} />
		Toss another on the stack
	</a>
</div>

{#if storedShows.length > 0}
	<section class="real-library" aria-labelledby="subscribed-title">
		<div class="section-heading">
			<div>
				<p class="eyebrow">On this device</p>
				<h2 id="subscribed-title">Your subscriptions</h2>
			</div>
		</div>
		<div class="subscription-grid">
			{#each storedShows as item}
				<a class="subscription-card" href={`/show/${item.subscription.id}`}>
					{#if item.podcast.artworkUrl}
						<img src={item.podcast.artworkUrl} alt="" />
					{:else}
						<div class="feed-placeholder" aria-hidden="true">
							<span class="reel"></span><span class="reel"></span>
						</div>
					{/if}
					<div>
						<p class="eyebrow">{item.subscription.mode}</p>
						<h3>{item.podcast.title}</h3>
						<p>{item.podcast.author}</p>
						<span>{item.remaining} episodes from your start point</span>
					</div>
				</a>
			{/each}
		</div>
	</section>
{/if}

<section class="continue-panel" aria-labelledby="continue-title">
	<div class="section-heading">
		<div>
			<p class="eyebrow">Up next</p>
			<h2 id="continue-title">Continue listening</h2>
		</div>
		<span class="rule-note">Oldest eligible episode</span>
	</div>
	<div class="hero-episode">
		<div class="hero-art cassette" aria-hidden="true">
			<span class="reel"></span><span class="reel"></span>
		</div>
		<div class="hero-copy">
			<span class="status-pill">Episode 6 of 14</span>
			<h3>The long way through</h3>
			<p>Field Notes · Season 2</p>
			<div class="hero-progress"><span></span></div>
			<p class="time-row"><span>31:08 listened</span><span>18:54 left</span></p>
		</div>
		<button class="hero-play" aria-label="Continue The long way through">
			<AppIcon name="play" size={30} />
		</button>
	</div>
</section>

<section aria-labelledby="active-title">
	<div class="section-heading">
		<div>
			<p class="eyebrow">In progress</p>
			<h2 id="active-title">Active binges</h2>
		</div>
		<a href="/queue">View queue</a>
	</div>
	<div class="card-grid">
		{#each libraryPreview as show}
			<ShowCard {show} />
		{/each}
	</div>
</section>

<section class="empty-section" aria-labelledby="accumulating-title">
	<div>
		<p class="eyebrow">Resting</p>
		<h2 id="accumulating-title">Accumulating</h2>
	</div>
	<p>Shows you pause will wait here while new episodes build into your next binge.</p>
</section>

<p class="demo-note">Preview content for the Milestone 0 application shell.</p>
