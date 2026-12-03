<script lang="ts">
	// A job path's "start here" block (DESIGN.md "Trainers"): the job's trainer as the place to
	// start, above the steps, with its modes as rows. A mode with an address is a link to it;
	// Rotate in 3D lives inside the desk's Explore, so it is named, not linked twice. The Camera
	// path starts the stream trainer at its shots. The page shows this only to people who may
	// open the trainers.
	import { Badge, Card, ListRow } from '#lib/components/ui/index.js';
	import { page } from '$app/state';
	import { CHECKING_CHIP, pathStartHref, type Trainer } from '#lib/trainers.js';

	let { trainer, job }: { trainer: Trainer; job: string } = $props();

	const shots = $derived(trainer.id === 'stream' && job === 'camera');
</script>

<Card
	tour="path-trainer"
	title={trainer.start}
	sem={trainer.sem}
	pad="flush"
	link={{ href: pathStartHref(trainer, job), label: trainer.action }}
>
	<div class="intro">
		<p>
			The {trainer.title.toLowerCase()} trainer is the place to start. {trainer.line}
			{#if shots}Camera starts at Try it, choosing shots.{/if}
		</p>
		{#if !page.data.settings.checked[trainer.id]}<Badge tone="info">{CHECKING_CHIP}</Badge>{/if}
	</div>
	<ul class="ui-list">
		{#each trainer.modes as m (m.id)}
			{#if m.href}
				<ListRow
					title={m.label}
					meta={m.what}
					href={shots && m.id === 'try' ? pathStartHref(trainer, job) : m.href}
				/>
			{:else}
				<ListRow title={m.label} meta={m.what} />
			{/if}
		{/each}
	</ul>
</Card>

<style>
	.intro {
		display: grid;
		gap: var(--s-2);
		justify-items: start;
		padding: var(--s-3) var(--gutter) var(--s-1);
	}
	.intro p {
		margin: 0;
	}
</style>
