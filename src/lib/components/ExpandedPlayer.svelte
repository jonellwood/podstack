<script lang="ts">
	import { onMount } from 'svelte';
	import { audioService } from '$lib/services/audio.service';
	import { playerState } from '$lib/stores/player.store';
	import AppIcon from './AppIcon.svelte';

	let { onclose }: { onclose: () => void } = $props();
	let dialog: HTMLDivElement;
	const speeds = [0.75, 1, 1.25, 1.5, 1.75, 2];
	const sleepMinutes = [undefined, 15, 30, 45, 60] as const;

	function formatTime(seconds: number): string {
		if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
		const minutes = Math.floor(seconds / 60);
		const remainder = Math.floor(seconds % 60);
		return `${minutes}:${remainder.toString().padStart(2, '0')}`;
	}

	function cycleSpeed() {
		const index = speeds.findIndex((speed) => speed === $playerState.playbackRate);
		audioService.setPlaybackRate(speeds[(index + 1) % speeds.length]);
	}

	function cycleSleep() {
		const remaining = $playerState.sleepEndsAt
			? Math.max(1, Math.ceil(($playerState.sleepEndsAt - Date.now()) / 60_000))
			: undefined;
		const matchedIndex = sleepMinutes.findIndex((minutes) => minutes === remaining);
		const currentIndex = remaining === undefined ? 0 : Math.max(1, matchedIndex);
		audioService.setSleepTimer(sleepMinutes[(currentIndex + 1) % sleepMinutes.length]);
	}

	onMount(() => dialog.focus());
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && onclose()} />

<div class="expanded-player-backdrop" role="presentation">
	<div
		class="expanded-player"
		role="dialog"
		aria-modal="true"
		aria-label="Now spinning"
		tabindex="-1"
		bind:this={dialog}
	>
		<header>
			<button class="collapse-player" onclick={onclose} aria-label="Collapse player">⌄</button>
			<p>Now spinning</p>
			<span></span>
		</header>

		<div class="cassette-deck" class:spinning={$playerState.playing} aria-hidden="true">
			<div class="deck-tape"></div>
			<span class="reel"><i></i></span>
			<span class="reel"><i></i></span>
			<small>Side A</small>
		</div>

		<div class="expanded-meta">
			<span class="status-pill">{$playerState.episode?.episodeType ?? 'full'} episode</span>
			<h2>{$playerState.episode?.title}</h2>
			<p>{$playerState.podcast?.title} · {$playerState.podcast?.author}</p>
		</div>

		<div class="expanded-progress">
			<input
				aria-label="Episode progress"
				type="range"
				min="0"
				max={Math.max(1, $playerState.duration)}
				value={$playerState.currentTime}
				oninput={(event) => audioService.seekTo(Number(event.currentTarget.value))}
			/>
			<div>
				<span>{formatTime($playerState.currentTime)}</span>
				<span>−{formatTime(Math.max(0, $playerState.duration - $playerState.currentTime))}</span>
			</div>
		</div>

		<div class="expanded-controls">
			<button aria-label="Skip back 15 seconds" onclick={() => audioService.seekBy(-15)}>
				<AppIcon name="back" size={28} />
			</button>
			<button
				class="main-play"
				aria-label={$playerState.playing ? 'Pause' : 'Play'}
				onclick={() => audioService.toggle()}
			>
				<AppIcon name={$playerState.playing ? 'pause' : 'play'} size={34} />
			</button>
			<button aria-label="Skip forward 30 seconds" onclick={() => audioService.seekBy(30)}>
				<AppIcon name="forward" size={28} />
			</button>
		</div>
		<div class="track-controls">
			<button onclick={() => audioService.playPrevious()}>Previous episode</button>
			<button onclick={() => audioService.playNext()}>Next episode</button>
		</div>

		<div class="player-options">
			<button onclick={cycleSpeed}>
				<strong>{$playerState.playbackRate}×</strong><span>speed</span>
			</button>
			<button onclick={cycleSleep}>
				<strong>
					{$playerState.sleepEndsAt
						? `${Math.max(1, Math.ceil(($playerState.sleepEndsAt - Date.now()) / 60_000))}m`
						: 'Off'}
				</strong>
				<span>sleep</span>
			</button>
			<button disabled title="Offline episode downloads are experimental">
				<strong>Later</strong><span>offline</span>
			</button>
		</div>

		{#if $playerState.caughtUp}
			<section class="caught-up-card" aria-labelledby="caught-up-title">
				<p class="eyebrow">End of side A</p>
				<h3 id="caught-up-title">You’re caught up.</h3>
				<p>What should happen when this show releases more episodes?</p>
				<div>
					<button onclick={() => audioService.chooseCaughtUp('continue')}>Keep current</button>
					<button onclick={() => audioService.chooseCaughtUp('accumulate')}>Let them build</button>
					<button onclick={() => audioService.chooseCaughtUp('archive')}>Archive</button>
				</div>
			</section>
		{/if}

		<button class="transcript-toggle" disabled>
			<span>Transcript unavailable for this episode</span><span>—</span>
		</button>
	</div>
</div>
