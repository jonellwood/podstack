<script lang="ts">
	import AppIcon from './AppIcon.svelte';
	import type { LibraryPreview } from '$lib/domain/library/demo-library';

	let { show }: { show: LibraryPreview } = $props();
</script>

<article class="show-card">
	<div class="artwork" style:--art-color={show.accent}>
		<div class="mini-cassette" aria-hidden="true">
			<span class="reel"></span><span class="reel"></span>
		</div>
		<span>{show.initials}</span>
	</div>
	<div class="card-content">
		<p class="eyebrow">{show.status}</p>
		<h3>{show.title}</h3>
		<p class="author">{show.author}</p>
		<p class="next">{show.episodeTitle}</p>
		{#if show.progress > 0}
			<div class="tape-ticks" aria-hidden="true">
				{#each Array(14) as _, index}
					<i class:filled={index / 14 < show.progress}></i>
				{/each}
			</div>
			<span class="sr-only">{Math.round(show.progress * 100)}% complete</span>
		{/if}
		<div class="card-footer">
			<span>{show.remainingLabel}</span>
			<button class="round-action" aria-label={`Play ${show.title}`}>
				<AppIcon name="play" size={21} />
			</button>
		</div>
	</div>
</article>
