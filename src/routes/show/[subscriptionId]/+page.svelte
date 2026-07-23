<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { db } from '$lib/db/dexie';
	import {
		filterEpisodes,
		isEpisodeEligible,
		type EpisodeSort,
		type PlayedFilter
	} from '$lib/domain/library/episode-browser';
	import { audioService } from '$lib/services/audio.service';
	import { loadFeed } from '$lib/services/feed.service';
	import {
		refreshStoredFeed,
		removeSubscription,
		setEpisodesPlayed,
		updateStartBoundary,
		updateSubscriptionPreferences
	} from '$lib/services/library.service';
	import type { Episode, EpisodeState, Podcast, Subscription } from '$lib/types/domain';
	import { formatDuration } from '$lib/utils/time';

	let subscription = $state<Subscription | undefined>();
	let podcast = $state<Podcast | undefined>();
	let episodes = $state<Episode[]>([]);
	let episodeStates = $state(new Map<string, EpisodeState>());
	let loading = $state(true);
	let refreshing = $state(false);
	let mutating = $state(false);
	let savingSettings = $state(false);
	let message = $state('');
	let query = $state('');
	let playedFilter = $state<PlayedFilter>('all');
	let sort = $state<EpisodeSort>('oldest');
	let preferenceMode = $state<Subscription['mode']>('binge');
	let preferenceSpeed = $state(1);
	let preferenceIntro = $state(0);
	let preferenceOutro = $state(0);
	let preferenceCompletion = $state(0.9);
	let preferenceTrailers = $state(false);
	let preferenceBonus = $state(true);
	let preferencePostCatchUp = $state<Subscription['postCatchUpMode']>('ask');
	let preferenceAccumulationRule = $state<Subscription['accumulationRule']>('manual');
	let preferenceAccumulationValue = $state(3);
	let confirmUnsubscribe = $state(false);
	let preserveHistory = $state(true);
	let visibleEpisodes = $derived(
		filterEpisodes(episodes, episodeStates, { query, played: playedFilter, sort })
	);
	let eligibleCount = $derived(
		subscription
			? episodes.filter((episode) =>
					isEpisodeEligible(episode, subscription!, episodeStates.get(episode.id))
				).length
			: 0
	);

	async function loadStoredShow() {
		const subscriptionId = page.params.subscriptionId;
		if (!subscriptionId) {
			loading = false;
			return;
		}
		subscription = await db.subscriptions.get(subscriptionId);
		if (!subscription) {
			loading = false;
			return;
		}
		podcast = await db.podcasts.get(subscription.podcastId);
		episodes = await db.episodes
			.where('podcastId')
			.equals(subscription.podcastId)
			.sortBy('publishedAt');
		const states = await db.episodeStates.bulkGet(episodes.map((episode) => episode.id));
		episodeStates = new Map(
			states.filter((state) => state !== undefined).map((state) => [state.episodeId, state])
		);
		preferenceMode = subscription.mode;
		preferenceSpeed = subscription.playbackSpeed;
		preferenceIntro = subscription.skipIntroSeconds;
		preferenceOutro = subscription.skipOutroSeconds;
		preferenceCompletion = subscription.completionPercent;
		preferenceTrailers = subscription.includeTrailers;
		preferenceBonus = subscription.includeBonus;
		preferencePostCatchUp = subscription.postCatchUpMode;
		preferenceAccumulationRule = subscription.accumulationRule;
		preferenceAccumulationValue = subscription.accumulationValue;
		loading = false;
	}

	onMount(() => {
		void loadStoredShow();
	});

	async function refresh() {
		if (!podcast) return;
		refreshing = true;
		message = '';
		try {
			const feed = await loadFeed(podcast.feedUrl);
			await refreshStoredFeed(feed);
			await loadStoredShow();
			message = `Up to date · ${feed.episodes.length} episodes checked`;
		} catch (error) {
			message = error instanceof Error ? error.message : 'Refresh failed.';
		} finally {
			refreshing = false;
		}
	}

	async function markVisible(played: boolean) {
		if (visibleEpisodes.length === 0) return;
		const affectedEpisodes = [...visibleEpisodes];
		mutating = true;
		try {
			await setEpisodesPlayed(affectedEpisodes, played);
			await loadStoredShow();
			message = `${affectedEpisodes.length} visible episode(s) marked ${played ? 'played' : 'unplayed'}.`;
		} finally {
			mutating = false;
		}
	}

	async function markOne(episode: Episode, played: boolean) {
		mutating = true;
		try {
			await setEpisodesPlayed([episode], played);
			await loadStoredShow();
		} finally {
			mutating = false;
		}
	}

	async function startHere(episode: Episode) {
		if (!subscription) return;
		subscription = await updateStartBoundary(subscription, episode);
		message = `Binge now starts at “${episode.title}”.`;
	}

	async function savePreferences() {
		if (!subscription) return;
		savingSettings = true;
		subscription = await updateSubscriptionPreferences(subscription, {
			mode: preferenceMode,
			playbackSpeed: preferenceSpeed,
			skipIntroSeconds: preferenceIntro,
			skipOutroSeconds: preferenceOutro,
			completionPercent: preferenceCompletion,
			includeTrailers: preferenceTrailers,
			includeBonus: preferenceBonus,
			postCatchUpMode: preferencePostCatchUp,
			accumulationRule: preferenceAccumulationRule,
			accumulationValue: Math.max(1, preferenceAccumulationValue)
		});
		message = 'Show settings saved on this device.';
		savingSettings = false;
	}

	async function unsubscribe() {
		if (!subscription) return;
		mutating = true;
		await removeSubscription(subscription, preserveHistory);
		await goto('/library');
	}
</script>

<svelte:head><title>{podcast?.title ?? 'Show'} · Podstack</title></svelte:head>

{#if loading}
	<p class="route-status">Loading tape…</p>
{:else if !subscription || !podcast}
	<div class="not-found">
		<p class="kicker">Tape missing</p>
		<h1>Show not found</h1>
		<a href="/library">Return to your stack</a>
	</div>
{:else}
	<header class="show-header">
		{#if podcast.artworkUrl}
			<img src={podcast.artworkUrl} alt="" />
		{:else}
			<div class="feed-placeholder large" aria-hidden="true">
				<span class="reel"></span><span class="reel"></span>
			</div>
		{/if}
		<div>
			<p class="kicker">{subscription.mode} tape</p>
			<h1>{podcast.title}</h1>
			<p class="show-author">{podcast.author}</p>
			<div class="show-actions">
				<button class="cassette-button" onclick={refresh} disabled={refreshing}>
					{refreshing ? 'Refreshing…' : 'Refresh feed'}
				</button>
				<a href="/library">Back to library</a>
			</div>
			{#if message}<p class="refresh-message" aria-live="polite">{message}</p>{/if}
		</div>
	</header>

	<section class="show-settings" aria-labelledby="show-settings-title">
		<div>
			<p class="eyebrow">Tape setup</p>
			<h2 id="show-settings-title">Show settings</h2>
			<p>{eligibleCount} eligible unplayed episode(s) under these rules.</p>
		</div>
		<div class="preference-grid">
			<label>
				<span>Listening mode</span>
				<select bind:value={preferenceMode}>
					<option value="binge">Binge · oldest first</option>
					<option value="current">Current · newest lane</option>
				</select>
			</label>
			<label>
				<span>Playback speed</span>
				<select bind:value={preferenceSpeed}>
					<option value={0.75}>0.75×</option>
					<option value={1}>1×</option>
					<option value={1.25}>1.25×</option>
					<option value={1.5}>1.5×</option>
					<option value={1.75}>1.75×</option>
					<option value={2}>2×</option>
				</select>
			</label>
			<label>
				<span>Complete at</span>
				<select bind:value={preferenceCompletion}>
					<option value={0.8}>80%</option>
					<option value={0.9}>90%</option>
					<option value={0.95}>95%</option>
					<option value={1}>100%</option>
				</select>
			</label>
			<label>
				<span>Skip intro</span>
				<select bind:value={preferenceIntro}>
					<option value={0}>Off</option>
					<option value={15}>15 seconds</option>
					<option value={30}>30 seconds</option>
					<option value={60}>60 seconds</option>
					<option value={90}>90 seconds</option>
				</select>
			</label>
			<label>
				<span>Skip outro</span>
				<select bind:value={preferenceOutro}>
					<option value={0}>Off</option>
					<option value={15}>Last 15 seconds</option>
					<option value={30}>Last 30 seconds</option>
					<option value={60}>Last 60 seconds</option>
					<option value={90}>Last 90 seconds</option>
				</select>
			</label>
			<label>
				<span>When caught up</span>
				<select bind:value={preferencePostCatchUp}>
					<option value="ask">Ask me</option>
					<option value="continue">Keep current</option>
					<option value="accumulate">Let episodes build</option>
				</select>
			</label>
			<label>
				<span>Release accumulation</span>
				<select bind:value={preferenceAccumulationRule}>
					<option value="manual">When I say so</option>
					<option value="count">After an episode count</option>
					<option value="days">After the oldest waits</option>
				</select>
			</label>
			{#if preferenceAccumulationRule !== 'manual'}
				<label>
					<span>
						{preferenceAccumulationRule === 'count' ? 'Episode threshold' : 'Days to wait'}
					</span>
					<input type="number" min="1" max="99" bind:value={preferenceAccumulationValue} />
				</label>
			{/if}
			<label class="check-setting">
				<input type="checkbox" bind:checked={preferenceTrailers} />
				<span>Include trailers</span>
			</label>
			<label class="check-setting">
				<input type="checkbox" bind:checked={preferenceBonus} />
				<span>Include bonus episodes</span>
			</label>
			<button class="cassette-button" onclick={savePreferences} disabled={savingSettings}>
				{savingSettings ? 'Saving…' : 'Save settings'}
			</button>
		</div>
	</section>

	<section class="episode-browser" aria-labelledby="episodes-title">
		<div class="section-heading">
			<div>
				<p class="eyebrow">Browse the archive</p>
				<h2 id="episodes-title">Episodes</h2>
			</div>
			<span>{visibleEpisodes.length} of {episodes.length} shown</span>
		</div>
		<div class="episode-tools">
			<label class="episode-search">
				<span class="sr-only">Search episode titles</span>
				<input type="search" bind:value={query} placeholder="Search this show…" />
			</label>
			<label>
				<span class="sr-only">Played filter</span>
				<select bind:value={playedFilter}>
					<option value="all">All episodes</option>
					<option value="unplayed">Unplayed</option>
					<option value="played">Played</option>
				</select>
			</label>
			<label>
				<span class="sr-only">Episode order</span>
				<select bind:value={sort}>
					<option value="oldest">Oldest first</option>
					<option value="newest">Newest first</option>
				</select>
			</label>
			<div class="bulk-actions">
				<button
					onclick={() => markVisible(true)}
					disabled={mutating || visibleEpisodes.length === 0}
				>
					Mark shown played
				</button>
				<button
					onclick={() => markVisible(false)}
					disabled={mutating || visibleEpisodes.length === 0}
				>
					Mark shown unplayed
				</button>
			</div>
		</div>
		<ol>
			{#each visibleEpisodes as episode}
				<li
					class:start-boundary={episode.id === subscription.startEpisodeId}
					class:played={episodeStates.get(episode.id)?.played}
				>
					<div class="episode-date">
						<span>{new Date(episode.publishedAt).toLocaleDateString()}</span>
						{#if episode.id === subscription.startEpisodeId}<strong>Start here</strong>{/if}
						{#if episodeStates.get(episode.id)?.played}<em>Played</em>{/if}
					</div>
					<div>
						<h3>{episode.title}</h3>
						{#if episode.descriptionHtml}
							<div class="episode-description">
								{@html episode.descriptionHtml}
							</div>
						{/if}
					</div>
					<span class="episode-duration">
						{episode.durationSeconds ? formatDuration(episode.durationSeconds) : '—'}
					</span>
					<div class="episode-actions">
						<button class="play-episode" onclick={() => audioService.loadEpisode(episode.id)}>
							Play episode
						</button>
						<button onclick={() => startHere(episode)}>Start binge here</button>
						<button
							onclick={() => markOne(episode, !episodeStates.get(episode.id)?.played)}
							disabled={mutating}
						>
							{episodeStates.get(episode.id)?.played ? 'Mark unplayed' : 'Mark played'}
						</button>
					</div>
				</li>
			{/each}
		</ol>
		{#if visibleEpisodes.length === 0}
			<p class="no-results">No episodes match these controls.</p>
		{/if}
	</section>

	<section class="unsubscribe-panel" aria-labelledby="unsubscribe-title">
		<div>
			<p class="eyebrow">Take it off the stack</p>
			<h2 id="unsubscribe-title">Unsubscribe</h2>
			<p>
				Feed metadata can remain cached, but this show will leave your active library and queue.
			</p>
		</div>
		{#if !confirmUnsubscribe}
			<button class="secondary-button" onclick={() => (confirmUnsubscribe = true)}>
				Unsubscribe…
			</button>
		{:else}
			<div class="unsubscribe-confirm">
				<label>
					<input type="checkbox" bind:checked={preserveHistory} />
					<span>Preserve played status and listening progress</span>
				</label>
				<div>
					<button onclick={() => (confirmUnsubscribe = false)}>Cancel</button>
					<button class="danger-button" onclick={unsubscribe} disabled={mutating}>
						{mutating ? 'Removing…' : 'Confirm unsubscribe'}
					</button>
				</div>
			</div>
		{/if}
	</section>
{/if}
