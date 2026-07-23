<script lang="ts">
	import { onMount } from 'svelte';
	import AppIcon from '$lib/components/AppIcon.svelte';
	import ShowCard from '$lib/components/ShowCard.svelte';
	import { db } from '$lib/db/dexie';
	import { isEpisodeEligible } from '$lib/domain/library/episode-browser';
	import { libraryPreview } from '$lib/domain/library/demo-library';
	import { audioService } from '$lib/services/audio.service';
	import type { Episode, EpisodeState, Podcast, Subscription } from '$lib/types/domain';
	import { formatDuration } from '$lib/utils/time';

	interface StoredShow {
		subscription: Subscription;
		podcast: Podcast;
		remaining: number;
		remainingSeconds: number;
		nextEpisode?: Episode;
		nextState?: EpisodeState;
	}

	let storedShows = $state<StoredShow[]>([]);
	let continueItem = $derived(
		storedShows.find((item) => item.nextState?.progressSeconds) ??
			storedShows.find((item) => item.nextEpisode)
	);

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
					const states = await db.episodeStates.bulkGet(episodes.map((episode) => episode.id));
					const stateMap = new Map(
						states.filter((state) => state !== undefined).map((state) => [state.episodeId, state])
					);
					const eligible = episodes
						.filter((episode) => isEpisodeEligible(episode, subscription, stateMap.get(episode.id)))
						.toSorted(
							(a, b) => new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime()
						);
					const inProgress = episodes.find((episode) => {
						const state = stateMap.get(episode.id);
						return state && state.progressSeconds > 0 && !state.played;
					});
					const nextEpisode = inProgress ?? eligible[0];
					return {
						subscription,
						podcast,
						remaining: eligible.length,
						remainingSeconds: eligible.reduce(
							(total, episode) => total + (episode.durationSeconds ?? 0),
							0
						),
						nextEpisode,
						nextState: nextEpisode ? stateMap.get(nextEpisode.id) : undefined
					};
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
	{#if continueItem?.nextEpisode}
		<div class="hero-episode">
			<div class="hero-art cassette" aria-hidden="true">
				<span class="reel"></span><span class="reel"></span>
			</div>
			<div class="hero-copy">
				<span class="status-pill">{continueItem.remaining} eligible episodes</span>
				<h3>{continueItem.nextEpisode.title}</h3>
				<p>{continueItem.podcast.title} · {continueItem.podcast.author}</p>
				<div class="hero-progress">
					<span
						style:width={`${Math.min(
							100,
							((continueItem.nextState?.progressSeconds ?? 0) /
								(continueItem.nextEpisode.durationSeconds || 1)) *
								100
						)}%`}
					></span>
				</div>
				<p class="time-row">
					<span>{formatDuration(continueItem.nextState?.progressSeconds ?? 0)} listened</span>
					<span>{formatDuration(continueItem.remainingSeconds)} left in this binge</span>
				</p>
			</div>
			<button
				class="hero-play"
				aria-label={`Play ${continueItem.nextEpisode.title}`}
				onclick={() => audioService.loadEpisode(continueItem!.nextEpisode!.id)}
			>
				<AppIcon name="play" size={30} />
			</button>
		</div>
	{:else}
		<div class="hero-episode preview-hero">
			<div class="hero-art cassette" aria-hidden="true">
				<span class="reel"></span><span class="reel"></span>
			</div>
			<div class="hero-copy">
				<span class="status-pill">Empty deck</span>
				<h3>Add a show to start listening</h3>
				<p>Your oldest eligible episode will appear here.</p>
			</div>
			<a class="hero-play" href="/add" aria-label="Add a show">
				<AppIcon name="plus" size={30} />
			</a>
		</div>
	{/if}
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
