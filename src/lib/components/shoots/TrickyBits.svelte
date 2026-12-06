<script lang="ts">
	// "Tricky bits": the shoot's situations (low light, candlelight, candids, food, stage,
	// outdoors) as chips that link to that section of the field card (`#<key>`, docs/SHOOT-DAY-PLAN.md
	// part 5). Used on the shoot sheet and the shoot-day card. Words always beside the chip colour;
	// neutral, never a warning.
	import { StatusChip } from '#lib/components/ui/index.js';
	import { fieldCardPath, type FieldCardJob } from '#lib/field-cards.js';
	import { situationLabel, type SituationKey } from '#lib/shot-list.js';

	let {
		situations,
		shoot,
		job
	}: {
		situations: readonly SituationKey[];
		/** The shoot's id: the card is opened for it, so its ticks are kept. */
		shoot: string;
		/** Which field card the links open. */
		job: FieldCardJob;
	} = $props();
</script>

{#if situations.length}
	<ul class="tricky" aria-label="Tricky bits">
		{#each situations as k (k)}
			<li>
				<a
					href="{fieldCardPath(job)}?shoot={encodeURIComponent(shoot)}#{k}"
					aria-label="{situationLabel(k)}: how to shoot it, on the {job} field card"
				>
					<StatusChip label={situationLabel(k)} icon="info" />
				</a>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.tricky {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	a {
		display: inline-flex;
		text-decoration: none;
		border-radius: var(--r-pill);
	}
	a:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
</style>
