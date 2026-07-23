<script lang="ts">
	import { onMount } from 'svelte';
	import { audioService } from '$lib/services/audio.service';
	import { playerState } from '$lib/stores/player.store';
	import AppIcon from './AppIcon.svelte';
	import ExpandedPlayer from './ExpandedPlayer.svelte';

	let audioElement: HTMLAudioElement;
	let expanded = $state(false);

	onMount(() => audioService.attach(audioElement));

	function formatTime(seconds: number): string {
		if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
		const minutes = Math.floor(seconds / 60);
		const remainder = Math.floor(seconds % 60);
		return `${minutes}:${remainder.toString().padStart(2, '0')}`;
	}
</script>

<audio bind:this={audioElement}></audio>

{#if $playerState.episode && $playerState.podcast}
	<aside class="player" aria-label="Now playing">
		<button class="mini-track" onclick={() => (expanded = true)} aria-label="Open expanded player">
			<div class:spinning={$playerState.playing} class="episode-art cassette" aria-hidden="true">
				<span class="reel"></span><span class="reel"></span>
			</div>
			<div class="track">
				<p class="eyebrow">Now spinning</p>
				<p class="episode-name">{$playerState.episode.title}</p>
				<p class="show-name">{$playerState.podcast.title}</p>
			</div>
		</button>
		<div class="controls">
			<button
				class="icon-button quiet"
				aria-label="Skip back 15 seconds"
				onclick={() => audioService.seekBy(-15)}
			>
				<AppIcon name="back" size={24} />
			</button>
			<button
				class="icon-button play"
				aria-label={$playerState.playing ? 'Pause' : 'Play'}
				onclick={() => audioService.toggle()}
			>
				<AppIcon name={$playerState.playing ? 'pause' : 'play'} size={27} />
			</button>
			<button
				class="icon-button quiet"
				aria-label="Skip forward 30 seconds"
				onclick={() => audioService.seekBy(30)}
			>
				<AppIcon name="forward" size={24} />
			</button>
		</div>
		<div class="timeline">
			<span>{formatTime($playerState.currentTime)}</span>
			<label>
				<span class="sr-only">Episode progress</span>
				<input
					type="range"
					min="0"
					max={Math.max(1, $playerState.duration)}
					value={$playerState.currentTime}
					oninput={(event) => audioService.seekTo(Number(event.currentTarget.value))}
				/>
			</label>
			<span>−{formatTime(Math.max(0, $playerState.duration - $playerState.currentTime))}</span>
		</div>
		{#if $playerState.error}
			<p class="player-error">
				{$playerState.error}
				<button onclick={() => audioService.retry()}>Retry</button>
			</p>
		{/if}
	</aside>
{/if}

{#if expanded}
	<ExpandedPlayer onclose={() => (expanded = false)} />
{/if}
