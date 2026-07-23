<script lang="ts">
	import { onMount } from 'svelte';
	import { audioService } from '$lib/services/audio.service';
	import {
		clearCompletedQueueItems,
		hydrateQueue,
		moveQueueItem,
		refillAllSubscriptions,
		removeQueueItem,
		type HydratedQueueItem
	} from '$lib/services/queue.service';
	import { playerState } from '$lib/stores/player.store';
	import { formatDuration } from '$lib/utils/time';

	let queue = $state<HydratedQueueItem[]>([]);
	let loading = $state(true);
	let message = $state('');
	let nowItem = $derived(queue.find((entry) => entry.episode.id === $playerState.episode?.id));
	let upcoming = $derived(queue.filter((entry) => entry !== nowItem));
	let bingeItems = $derived(upcoming.filter((entry) => entry.item.lane === 'binge'));
	let currentItems = $derived(upcoming.filter((entry) => entry.item.lane === 'current'));
	let manualItems = $derived(upcoming.filter((entry) => entry.item.lane === 'manual'));

	const sourceLabels = {
		'binge-refill': 'Oldest eligible · binge refill',
		'current-policy': 'Newest eligible · current-show policy',
		manual: 'Added explicitly by you'
	};

	async function refreshQueue() {
		await refillAllSubscriptions();
		queue = await hydrateQueue();
		loading = false;
	}

	onMount(() => {
		void refreshQueue();
	});

	async function move(itemId: string, direction: -1 | 1) {
		await moveQueueItem(itemId, direction);
		queue = await hydrateQueue();
	}

	async function remove(itemId: string) {
		await removeQueueItem(itemId);
		queue = await hydrateQueue();
	}

	async function clearCompleted() {
		const count = await clearCompletedQueueItems();
		queue = await hydrateQueue();
		message = count ? `Cleared ${count} completed item(s).` : 'No completed items to clear.';
	}
</script>

<svelte:head><title>Queue · Podstack</title></svelte:head>

<div class="page-heading compact">
	<div>
		<p class="kicker">Your listening order</p>
		<h1>Queue</h1>
		<p class="lede">Every automatic choice has a reason. Reorder it and the queue stays yours.</p>
	</div>
	<button class="secondary-button" onclick={clearCompleted}>Clear completed</button>
</div>

{#if message}<p class="queue-message" aria-live="polite">{message}</p>{/if}

{#if loading}
	<p class="route-status">Loading the tape rack…</p>
{:else}
	{#if nowItem}
		<section class="now-queue-item" aria-labelledby="queue-now-title">
			<div>
				<p class="eyebrow">Now spinning</p>
				<h2 id="queue-now-title">{nowItem.episode.title}</h2>
				<p>{nowItem.podcast?.title}</p>
			</div>
			<button onclick={() => audioService.toggle()}>
				{$playerState.playing ? 'Pause' : 'Resume'}
			</button>
		</section>
	{/if}

	{@render QueueLane(
		'Binge next',
		'Oldest first',
		bingeItems,
		'Active binge episodes will refill here automatically.',
		sourceLabels,
		move,
		remove
	)}

	{@render QueueLane(
		'Current / daily',
		'Fresh lane',
		currentItems,
		'New episodes from current shows appear here without interrupting playback.',
		sourceLabels,
		move,
		remove
	)}

	{@render QueueLane(
		'Manual',
		'Your picks',
		manualItems,
		'Episodes you play or add explicitly are shown here.',
		sourceLabels,
		move,
		remove
	)}
{/if}

{#snippet QueueLane(
	title: string,
	eyebrow: string,
	items: HydratedQueueItem[],
	empty: string,
	sourceLabels: Record<string, string>,
	onmove: (itemId: string, direction: -1 | 1) => Promise<void>,
	onremove: (itemId: string) => Promise<void>
)}
	<section class="queue-panel live-queue" aria-label={title}>
		<div class="section-heading">
			<div>
				<p class="eyebrow">{eyebrow}</p>
				<h2>{title}</h2>
			</div>
			<span>{items.length} episode{items.length === 1 ? '' : 's'}</span>
		</div>
		{#if items.length > 0}
			<ol class="queue-list">
				{#each items as entry, index}
					<li>
						<span class="queue-number">{index + 1}</span>
						<div>
							<h3>{entry.episode.title}</h3>
							<p>{entry.podcast?.title ?? 'Unknown show'}</p>
							<span class="source-reason">{sourceLabels[entry.item.source]}</span>
						</div>
						<span class="duration">
							{entry.episode.durationSeconds ? formatDuration(entry.episode.durationSeconds) : '—'}
						</span>
						<div class="queue-actions">
							<button
								aria-label={`Play ${entry.episode.title}`}
								onclick={() => audioService.loadEpisode(entry.episode.id)}>Play</button
							>
							<button
								aria-label={`Move ${entry.episode.title} earlier`}
								disabled={index === 0}
								onclick={() => onmove(entry.item.id, -1)}>↑</button
							>
							<button
								aria-label={`Move ${entry.episode.title} later`}
								disabled={index === items.length - 1}
								onclick={() => onmove(entry.item.id, 1)}>↓</button
							>
							<button
								aria-label={`Remove ${entry.episode.title} from queue`}
								onclick={() => onremove(entry.item.id)}>×</button
							>
						</div>
					</li>
				{/each}
			</ol>
		{:else}
			<p class="queue-empty">{empty}</p>
		{/if}
	</section>
{/snippet}
