<script lang="ts">
	import AppIcon from './AppIcon.svelte';

	let playing = $state(false);
	let progress = $state(62);
</script>

<aside class="player" aria-label="Now playing">
	<div class="episode-art cassette" aria-hidden="true">
		<span class="reel"></span><span class="reel"></span>
	</div>
	<div class="track">
		<p class="eyebrow">Now spinning</p>
		<p class="episode-name">The long way through</p>
		<p class="show-name">Field Notes</p>
	</div>
	<div class="controls">
		<button class="icon-button quiet" aria-label="Skip back 15 seconds">
			<AppIcon name="back" size={24} />
		</button>
		<button
			class="icon-button play"
			aria-label={playing ? 'Pause' : 'Play'}
			onclick={() => (playing = !playing)}
		>
			<AppIcon name={playing ? 'pause' : 'play'} size={27} />
		</button>
		<button class="icon-button quiet" aria-label="Skip forward 30 seconds">
			<AppIcon name="forward" size={24} />
		</button>
	</div>
	<div class="timeline">
		<span>31:08</span>
		<label>
			<span class="sr-only">Episode progress</span>
			<input type="range" min="0" max="100" bind:value={progress} />
		</label>
		<span>−18:54</span>
	</div>
</aside>
