<script lang="ts">
	import { onMount } from 'svelte';

	let online = $state(true);
	let recovered = $state(false);
	let recoveryTimer: ReturnType<typeof setTimeout> | undefined;

	onMount(() => {
		online = navigator.onLine;
		const wentOffline = () => {
			online = false;
			recovered = false;
		};
		const cameOnline = () => {
			online = true;
			recovered = true;
			clearTimeout(recoveryTimer);
			recoveryTimer = setTimeout(() => (recovered = false), 3500);
		};
		window.addEventListener('offline', wentOffline);
		window.addEventListener('online', cameOnline);
		return () => {
			clearTimeout(recoveryTimer);
			window.removeEventListener('offline', wentOffline);
			window.removeEventListener('online', cameOnline);
		};
	});
</script>

{#if !online}
	<div class="connectivity-notice offline" role="status">
		<strong>Off track.</strong> Working from the tapes saved on this device.
	</div>
{:else if recovered}
	<div class="connectivity-notice recovered" role="status">
		<strong>Back on track.</strong> Feed refresh is available again.
	</div>
{/if}
