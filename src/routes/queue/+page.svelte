<script lang="ts">
	const queue = [
		{ title: 'The long way through', show: 'Field Notes', reason: 'Playing now', duration: '50m' },
		{
			title: 'A map drawn in rain',
			show: 'Field Notes',
			reason: 'Oldest unplayed · binge rule',
			duration: '43m'
		},
		{
			title: 'A city made of switches',
			show: 'The Signal Path',
			reason: 'Oldest unplayed · binge rule',
			duration: '58m'
		}
	];
</script>

<svelte:head><title>Queue · Podstack</title></svelte:head>

<div class="page-heading compact">
	<div>
		<p class="kicker">Your listening order</p>
		<h1>Queue</h1>
		<p class="lede">Every automatic choice has a reason. Drag to make the order yours.</p>
	</div>
	<button class="secondary-button">Clear completed</button>
</div>

<section class="queue-panel" aria-labelledby="binge-next">
	<div class="section-heading">
		<div>
			<p class="eyebrow">Lane 1</p>
			<h2 id="binge-next">Binge next</h2>
		</div>
		<span>{queue.length} episodes</span>
	</div>
	<ol class="queue-list">
		{#each queue as item, index}
			<li>
				<span class="drag-handle" aria-hidden="true">⠿</span>
				<span class="queue-number">{index === 0 ? 'Now' : index + 1}</span>
				<div>
					<h3>{item.title}</h3>
					<p>{item.show}</p>
					<span class="source-reason">{item.reason}</span>
				</div>
				<span class="duration">{item.duration}</span>
				<button class="menu-button" aria-label={`More options for ${item.title}`}>•••</button>
			</li>
		{/each}
	</ol>
</section>

<section class="empty-section">
	<div>
		<p class="eyebrow">Lane 2</p>
		<h2>Current / daily</h2>
	</div>
	<p>Fresh episodes from current shows appear here without interrupting what is playing.</p>
</section>
