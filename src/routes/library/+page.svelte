<script lang="ts">
	import { onMount } from 'svelte';
	import AppIcon from '$lib/components/AppIcon.svelte';
	import ShowCard from '$lib/components/ShowCard.svelte';
	import { db } from '$lib/db/dexie';
	import { isEpisodeEligible } from '$lib/domain/library/episode-browser';
	import { libraryPreview } from '$lib/domain/library/demo-library';
	import { audioService } from '$lib/services/audio.service';
	import { applyCaughtUpChoice } from '$lib/services/lifecycle.service';
	import { refillSubscriptionQueue } from '$lib/services/queue.service';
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
	let lifecycleMessage = $state('');
	let activeShows = $derived(storedShows.filter((item) => item.subscription.status === 'active'));
	let accumulatingShows = $derived(
		storedShows.filter((item) => item.subscription.status === 'accumulating')
	);
	let caughtUpShows = $derived(
		storedShows.filter((item) => item.subscription.status === 'caught-up')
	);
	let archivedShows = $derived(
		storedShows.filter((item) => item.subscription.status === 'archived')
	);
	let continueItem = $derived(
		activeShows.find((item) => item.nextState?.progressSeconds) ??
			activeShows.find((item) => item.nextEpisode)
	);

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
		storedShows = results.filter((result) => result !== undefined);
	}

	async function resumeShow(item: StoredShow) {
		const subscription = await applyCaughtUpChoice(item.subscription.id, 'resume');
		if (!subscription) return;
		await refillSubscriptionQueue(subscription.id, subscription.mode === 'current' ? 1 : 5);
		lifecycleMessage = `${item.podcast.title} is back on track.`;
		await loadLibrary();
	}

	onMount(() => {
		void loadLibrary();
	});
</script>

{#snippet subscriptionSection(
	title: string,
	eyebrow: string,
	items: StoredShow[],
	description: string,
	resumable = false
)}
	{#if items.length > 0}
		<section class="real-library lifecycle-section" aria-label={title}>
			<div class="section-heading">
				<div>
					<p class="eyebrow">{eyebrow}</p>
					<h2>{title}</h2>
				</div>
				<span>{description}</span>
			</div>
			<div class="subscription-grid">
				{#each items as item}
					<article class="subscription-card">
						<a class="subscription-card-link" href={`/show/${item.subscription.id}`}>
							{#if item.podcast.artworkUrl}
								<img src={item.podcast.artworkUrl} alt="" />
							{:else}
								<div class="feed-placeholder" aria-hidden="true">
									<span class="reel"></span><span class="reel"></span>
								</div>
							{/if}
							<div>
								<p class="eyebrow">{item.subscription.mode} · {item.subscription.status}</p>
								<h3>{item.podcast.title}</h3>
								<p>{item.podcast.author}</p>
								<span>{item.remaining} eligible episode{item.remaining === 1 ? '' : 's'}</span>
							</div>
						</a>
						{#if resumable}
							<button class="resume-binge" onclick={() => resumeShow(item)}>Resume binge</button>
						{/if}
					</article>
				{/each}
			</div>
		</section>
	{/if}
{/snippet}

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

{#if lifecycleMessage}<p class="lifecycle-message" aria-live="polite">{lifecycleMessage}</p>{/if}
{@render subscriptionSection('Active binges', 'On the deck', activeShows, 'Queued and spinning')}
{@render subscriptionSection(
	'Accumulating',
	'Resting',
	accumulatingShows,
	'Building your next binge',
	true
)}
{@render subscriptionSection('Caught up', 'End of side A', caughtUpShows, 'Waiting for a decision')}
{@render subscriptionSection('Archived', 'On the shelf', archivedShows, 'Kept with your history')}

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

{#if storedShows.length === 0}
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
{/if}
